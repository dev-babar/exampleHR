import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { fixtureCells } from '@/mocks/fixtures';
import { createWrapper } from '@/tests/queryWrapper';
import { queryKeys } from './keys';
import { useSubmitRequest, generateRequestId } from './useSubmitRequest';
import { useUIStore } from '@/lib/store/uiStore';
import type { BalanceCell } from '@/lib/hcm/types';

const baseCell: BalanceCell = fixtureCells.adaNYC;

const baseVars = (overrides: Partial<{ days: number; requestId: string }> = {}) => ({
  employeeId: baseCell.employeeId,
  locationId: baseCell.locationId,
  managerId: 'mgr-001',
  employeeName: 'Ada Lovelace',
  days: overrides.days ?? 2,
  requestId: overrides.requestId ?? generateRequestId(),
});

describe('useSubmitRequest — optimistic update lifecycle (TRD §9.3)', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('happy path: optimistic decrement → confirming → confirmed when fresh balance matches', async () => {
    server.use(
      handlers.balanceSubmitSuccess(baseCell.balance - 2),
      handlers.balanceSingleSuccess({
        ...baseCell,
        balance: baseCell.balance - 2,
      }),
    );

    const { client, Wrapper } = createWrapper();
    client.setQueryData(
      queryKeys.balance(baseCell.employeeId, baseCell.locationId),
      baseCell,
    );

    const { result } = renderHook(() => useSubmitRequest(), { wrapper: Wrapper });

    const vars = baseVars();
    await act(async () => {
      await result.current.mutateAsync(vars);
    });

    await waitFor(() => {
      const phase = useUIStore.getState().requestPhase[vars.requestId];
      expect(phase === 'confirmed' || phase === undefined).toBe(true);
    });

    const cell = client.getQueryData<BalanceCell>(
      queryKeys.balance(baseCell.employeeId, baseCell.locationId),
    );
    expect(cell?.balance).toBe(baseCell.balance - 2);

    const kinds = useUIStore.getState().notifications.map((n) => n.kind);
    expect(kinds).toContain('confirmed');
    expect(useUIStore.getState().inFlightIds.size).toBe(0);
  });

  it('409 INSUFFICIENT_BALANCE: rolls back to previous cell and pushes rolled-back notification', async () => {
    server.use(handlers.balanceSubmitConflict());

    const { client, Wrapper } = createWrapper();
    client.setQueryData(
      queryKeys.balance(baseCell.employeeId, baseCell.locationId),
      baseCell,
    );

    const { result } = renderHook(() => useSubmitRequest(), { wrapper: Wrapper });

    const vars = baseVars({ days: 99 });
    await act(async () => {
      await result.current.mutateAsync(vars).catch(() => undefined);
    });

    const cell = client.getQueryData<BalanceCell>(
      queryKeys.balance(baseCell.employeeId, baseCell.locationId),
    );
    expect(cell?.balance).toBe(baseCell.balance);

    const kinds = useUIStore.getState().notifications.map((n) => n.kind);
    expect(kinds).toContain('rolled-back');
  });

  it('422 INVALID_DIMENSION: rolls back and surfaces rolled-back notification', async () => {
    server.use(handlers.balanceSubmitInvalidDimension());

    const { client, Wrapper } = createWrapper();
    client.setQueryData(
      queryKeys.balance(baseCell.employeeId, baseCell.locationId),
      baseCell,
    );

    const { result } = renderHook(() => useSubmitRequest(), { wrapper: Wrapper });

    const vars = baseVars();
    await act(async () => {
      await result.current.mutateAsync(vars).catch(() => undefined);
    });

    const cell = client.getQueryData<BalanceCell>(
      queryKeys.balance(baseCell.employeeId, baseCell.locationId),
    );
    expect(cell?.balance).toBe(baseCell.balance);

    const notifications = useUIStore.getState().notifications;
    expect(notifications.some((n) => n.kind === 'rolled-back')).toBe(true);
  });

  it('silent failure: PUT returns 200 with unchanged balance → onSettled detects mismatch and soft-rolls back', async () => {
    server.use(
      handlers.balanceSubmitSilentFailure(baseCell),
      handlers.balanceSingleSuccess(baseCell),
    );

    const { client, Wrapper } = createWrapper();
    client.setQueryData(
      queryKeys.balance(baseCell.employeeId, baseCell.locationId),
      baseCell,
    );

    const { result } = renderHook(() => useSubmitRequest(), { wrapper: Wrapper });

    const vars = baseVars({ days: 2 });
    await act(async () => {
      await result.current.mutateAsync(vars);
    });

    await waitFor(() => {
      const ph = useUIStore.getState().requestPhase[vars.requestId];
      expect(ph === 'rolled-back' || ph === undefined).toBe(true);
    });

    const kinds = useUIStore.getState().notifications.map((n) => n.kind);
    expect(kinds).toContain('silent-rolled-back');

    const cell = client.getQueryData<BalanceCell>(
      queryKeys.balance(baseCell.employeeId, baseCell.locationId),
    );
    expect(cell?.balance).toBe(baseCell.balance);
  });
});
