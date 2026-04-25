import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createWrapper } from '@/tests/queryWrapper';
import { fixtureCells, fixtureCorpus } from '@/mocks/fixtures';
import { queryKeys } from './keys';
import { useReconcileBatch } from './useReconcileBatch';
import { useUIStore } from '@/lib/store/uiStore';
import type { BalanceCorpus } from '@/lib/hcm/types';

const employeeId = fixtureCorpus.employeeId;

const corpus = (overrides?: Partial<BalanceCorpus>): BalanceCorpus => ({
  ...fixtureCorpus,
  rows: [...fixtureCorpus.rows],
  ...overrides,
});

describe('useReconcileBatch — background reconciliation (TRD §5.3, §9.3)', () => {
  beforeEach(() => {
    useUIStore.setState({
      inFlightIds: new Set(),
      requestPhase: {},
      notifications: [],
      activeConflict: null,
      conflictQueue: [],
      confirmModal: null,
      lastSuccessfulPoll: null,
    });
  });

  it('no in-flight requests, balance changed externally → info notification, no conflict', () => {
    const { client, Wrapper } = createWrapper();
    const initial = corpus();
    client.setQueryData(queryKeys.balances(employeeId), initial);

    renderHook(() => useReconcileBatch(employeeId), { wrapper: Wrapper });

    const next = corpus({
      rows: initial.rows.map((r) =>
        r.locationId === fixtureCells.adaNYC.locationId
          ? { ...r, balance: r.balance + 5 }
          : r,
      ),
    });

    act(() => {
      client.setQueryData(queryKeys.balances(employeeId), next);
    });

    expect(useUIStore.getState().activeConflict).toBeNull();
    const notifications = useUIStore.getState().notifications;
    expect(notifications.some((n) => n.kind === 'info')).toBe(true);
  });

  it('with pending in-flight, external balance change → activeConflict raised', () => {
    const { client, Wrapper } = createWrapper();
    const initial = corpus();
    client.setQueryData(queryKeys.balances(employeeId), initial);

    useUIStore.getState().addInFlight('req-x', 'pending');

    renderHook(() => useReconcileBatch(employeeId), { wrapper: Wrapper });

    const next = corpus({
      rows: initial.rows.map((r) =>
        r.locationId === fixtureCells.adaNYC.locationId
          ? { ...r, balance: r.balance + 5 }
          : r,
      ),
    });

    act(() => {
      client.setQueryData(queryKeys.balances(employeeId), next);
    });

    const conflict = useUIStore.getState().activeConflict;
    expect(conflict).not.toBeNull();
    expect(conflict?.locationId).toBe(fixtureCells.adaNYC.locationId);
    expect(conflict?.inFlightRequestIds).toContain('req-x');
  });

  it('with confirming in-flight, external balance change → activeConflict raised', () => {
    const { client, Wrapper } = createWrapper();
    const initial = corpus();
    client.setQueryData(queryKeys.balances(employeeId), initial);

    useUIStore.getState().addInFlight('req-y', 'confirming');

    renderHook(() => useReconcileBatch(employeeId), { wrapper: Wrapper });

    const next = corpus({
      rows: initial.rows.map((r) =>
        r.locationId === fixtureCells.adaNYC.locationId
          ? { ...r, balance: r.balance - 3 }
          : r,
      ),
    });

    act(() => {
      client.setQueryData(queryKeys.balances(employeeId), next);
    });

    expect(useUIStore.getState().activeConflict).not.toBeNull();
  });

  it('queues additional in-flight conflicts so later diffs are not dropped', () => {
    const { client, Wrapper } = createWrapper();
    const initial = corpus();
    client.setQueryData(queryKeys.balances(employeeId), initial);

    useUIStore.getState().addInFlight('req-multi-1', 'pending');
    useUIStore.getState().addInFlight('req-multi-2', 'pending');

    renderHook(() => useReconcileBatch(employeeId), { wrapper: Wrapper });

    const next = corpus({
      rows: initial.rows.map((r) => ({ ...r, balance: r.balance + 4 })),
    });

    act(() => {
      client.setQueryData(queryKeys.balances(employeeId), next);
    });

    const state = useUIStore.getState();
    expect(state.activeConflict).not.toBeNull();
    expect(state.conflictQueue.length).toBeGreaterThanOrEqual(1);

    const seenLocations = new Set([
      state.activeConflict!.locationId,
      ...state.conflictQueue.map((c) => c.locationId),
    ]);
    expect(seenLocations.size).toBe(initial.rows.length);
  });

  it('no diffs → no conflict and no info notification', () => {
    const { client, Wrapper } = createWrapper();
    const initial = corpus();
    client.setQueryData(queryKeys.balances(employeeId), initial);

    renderHook(() => useReconcileBatch(employeeId), { wrapper: Wrapper });

    act(() => {
      client.setQueryData(queryKeys.balances(employeeId), corpus());
    });

    expect(useUIStore.getState().activeConflict).toBeNull();
    expect(useUIStore.getState().notifications).toHaveLength(0);
  });
});
