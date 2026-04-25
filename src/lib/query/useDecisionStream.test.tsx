import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createWrapper } from '@/tests/queryWrapper';
import { useDecisionStream } from './useDecisionStream';
import { useUIStore } from '@/lib/store/uiStore';
import { queryKeys } from './keys';
import type { TimeOffRequest } from '@/lib/hcm/types';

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

const baseRequest: TimeOffRequest = {
  requestId: 'req-decided-1',
  employeeId: 'emp-001',
  employeeName: 'Ada Lovelace',
  managerId: 'mgr-001',
  locationId: 'NYC',
  locationName: 'New York City',
  days: 2,
  status: 'pending',
  createdAt: '2026-04-25T09:30:00.000Z',
  balanceAtRequest: 12,
};

describe('useDecisionStream', () => {
  beforeEach(() => {
    FakeEventSource.instances = [];
    (window as unknown as { EventSource: typeof FakeEventSource }).EventSource =
      FakeEventSource;
  });

  afterEach(() => {
    delete (window as unknown as { EventSource?: unknown }).EventSource;
  });

  it('patches the cached request in place and pushes a confirmation toast on approve', () => {
    const { Wrapper, client } = createWrapper();
    const key = queryKeys.employeeRequests('emp-001');
    client.setQueryData(key, {
      employeeId: 'emp-001',
      requests: [baseRequest],
    });

    renderHook(() => useDecisionStream('emp-001'), { wrapper: Wrapper });

    const source = FakeEventSource.instances[0];
    expect(source).toBeDefined();

    act(() => {
      source.emit('request:decided', {
        ...baseRequest,
        status: 'approved',
        decidedAt: new Date().toISOString(),
      });
    });

    const cached = client.getQueryData<{ requests: TimeOffRequest[] }>(key);
    expect(cached?.requests[0]?.status).toBe('approved');

    const kinds = useUIStore.getState().notifications.map((n) => n.kind);
    expect(kinds).toContain('confirmed');
  });

  it('surfaces the manager note as an info toast when denied', () => {
    const { Wrapper, client } = createWrapper();
    const key = queryKeys.employeeRequests('emp-001');
    client.setQueryData(key, {
      employeeId: 'emp-001',
      requests: [baseRequest],
    });

    renderHook(() => useDecisionStream('emp-001'), { wrapper: Wrapper });
    const source = FakeEventSource.instances[0];

    act(() => {
      source.emit('request:decided', {
        ...baseRequest,
        status: 'denied',
        decisionNote: 'Need coverage.',
        decidedAt: new Date().toISOString(),
      });
    });

    const denied = useUIStore
      .getState()
      .notifications.find((n) => n.message.includes('denied'));
    expect(denied).toBeDefined();
    expect(denied!.message).toContain('Need coverage.');
  });

  it('ignores events for other employees', () => {
    const { Wrapper, client } = createWrapper();
    const key = queryKeys.employeeRequests('emp-001');
    client.setQueryData(key, {
      employeeId: 'emp-001',
      requests: [baseRequest],
    });

    renderHook(() => useDecisionStream('emp-001'), { wrapper: Wrapper });
    const source = FakeEventSource.instances[0];

    act(() => {
      source.emit('request:decided', {
        ...baseRequest,
        employeeId: 'emp-002',
        status: 'approved',
      });
    });

    const cached = client.getQueryData<{ requests: TimeOffRequest[] }>(key);
    expect(cached?.requests[0]?.status).toBe('pending');
    expect(useUIStore.getState().notifications).toHaveLength(0);
  });
});
