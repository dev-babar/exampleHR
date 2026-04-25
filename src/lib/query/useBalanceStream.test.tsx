import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createWrapper } from '@/tests/queryWrapper';
import { useBalanceStream } from './useBalanceStream';
import { queryKeys } from './keys';
import type { BalanceCell, BalanceCorpus } from '@/lib/hcm/types';

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  url: string;
  listeners = new Map<string, Set<(event: MessageEvent) => void>>();
  closed = false;

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, fn: (event: MessageEvent) => void) {
    let bucket = this.listeners.get(type);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(type, bucket);
    }
    bucket.add(fn);
  }
  removeEventListener(type: string, fn: (event: MessageEvent) => void) {
    this.listeners.get(type)?.delete(fn);
  }
  close() {
    this.closed = true;
  }
  emit(type: string, data: unknown) {
    const event = new MessageEvent(type, { data: JSON.stringify(data) });
    this.listeners.get(type)?.forEach((fn) => fn(event));
  }
}

const baseCell = (locationId: string, balance: number): BalanceCell => ({
  employeeId: 'emp-001',
  locationId,
  locationName: locationId,
  balance,
  updatedAt: new Date(0).toISOString(),
});

describe('useBalanceStream — real-time cache patching (TRD §6.4)', () => {
  beforeEach(() => {
    FakeEventSource.instances = [];
    (window as unknown as { EventSource: typeof FakeEventSource }).EventSource =
      FakeEventSource;
  });

  afterEach(() => {
    delete (window as unknown as { EventSource?: unknown }).EventSource;
  });

  it('patches an existing balance cell in the corpus when an event matches the employee', () => {
    const { Wrapper, client } = createWrapper();
    const corpusKey = queryKeys.balances('emp-001');
    const initialCorpus: BalanceCorpus = {
      employeeId: 'emp-001',
      rows: [baseCell('NYC', 12), baseCell('LON', 4)],
      fetchedAt: new Date(0).toISOString(),
    };
    client.setQueryData(corpusKey, initialCorpus);

    renderHook(() => useBalanceStream('emp-001'), { wrapper: Wrapper });

    const source = FakeEventSource.instances[0];
    expect(source).toBeDefined();

    act(() => {
      source.emit('balance:changed', {
        ...baseCell('NYC', 15),
        updatedAt: new Date().toISOString(),
      });
    });

    const single = client.getQueryData<BalanceCell>(
      queryKeys.balance('emp-001', 'NYC'),
    );
    expect(single?.balance).toBe(15);

    const corpus = client.getQueryData<BalanceCorpus>(corpusKey);
    expect(corpus?.rows.find((r) => r.locationId === 'NYC')?.balance).toBe(15);
    expect(corpus?.rows.find((r) => r.locationId === 'LON')?.balance).toBe(4);
  });

  it('ignores events for other employees and closes the stream on unmount', () => {
    const { Wrapper, client } = createWrapper();
    const corpusKey = queryKeys.balances('emp-001');
    client.setQueryData<BalanceCorpus>(corpusKey, {
      employeeId: 'emp-001',
      rows: [baseCell('NYC', 10)],
      fetchedAt: new Date(0).toISOString(),
    });

    const { unmount } = renderHook(() => useBalanceStream('emp-001'), {
      wrapper: Wrapper,
    });
    const source = FakeEventSource.instances[0];

    act(() => {
      source.emit('balance:changed', {
        employeeId: 'emp-002',
        locationId: 'NYC',
        locationName: 'NYC',
        balance: 99,
        updatedAt: new Date().toISOString(),
      });
    });
    expect(
      client.getQueryData<BalanceCorpus>(corpusKey)?.rows[0].balance,
    ).toBe(10);

    unmount();
    expect(source.closed).toBe(true);
  });

  it('invalidates the corpus when an event arrives for an unknown location', async () => {
    const { Wrapper, client } = createWrapper();
    const corpusKey = queryKeys.balances('emp-001');
    client.setQueryData<BalanceCorpus>(corpusKey, {
      employeeId: 'emp-001',
      rows: [baseCell('NYC', 10)],
      fetchedAt: new Date(0).toISOString(),
    });
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    renderHook(() => useBalanceStream('emp-001'), { wrapper: Wrapper });
    const source = FakeEventSource.instances[0];

    act(() => {
      source.emit('balance:changed', baseCell('SFO', 7));
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: corpusKey });
  });

  it('is a no-op when EventSource is unavailable', () => {
    delete (window as { EventSource?: unknown }).EventSource;
    const { Wrapper } = createWrapper();
    expect(() =>
      renderHook(() => useBalanceStream('emp-001'), { wrapper: Wrapper }),
    ).not.toThrow();
    expect(FakeEventSource.instances.length).toBe(0);
  });
});
