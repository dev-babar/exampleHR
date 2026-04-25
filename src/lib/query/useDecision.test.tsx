import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { fixtureCells, fixtureRequests } from '@/mocks/fixtures';
import { createWrapper } from '@/tests/queryWrapper';
import { useDecision } from './useDecision';
import { useUIStore } from '@/lib/store/uiStore';
import type { BalanceCell } from '@/lib/hcm/types';

const approvableRequest = fixtureRequests[0];

describe('useDecision — manager approval (TRD §7.2, §9.3)', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('approve happy path: refreshes the live cell, fires PUT, surfaces confirmed notification', async () => {
    // Reservation semantics: the cell was already debited at submit time, so
    // the live balance reflects the post-debit amount and should not block.
    const liveAfterDebit: BalanceCell = {
      ...fixtureCells.adaNYC,
      balance: fixtureCells.adaNYC.balance - approvableRequest.days,
    };

    server.use(
      handlers.balanceSingleSuccess(liveAfterDebit),
      handlers.decisionApproveSuccess(),
    );

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useDecision(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        request: approvableRequest,
        decision: 'approve',
        managerId: 'mgr-001',
      });
    });

    const kinds = useUIStore.getState().notifications.map((n) => n.kind);
    expect(kinds).toContain('confirmed');
    expect(useUIStore.getState().inFlightIds.has(approvableRequest.requestId)).toBe(
      false,
    );
  });

  it('approve when external drift pulled balance below 0: pre-check fails before PUT, error notification', async () => {
    // External drift (e.g. a parallel approval, or a buggy adjustment) pushed
    // the held cell underwater. Reservation is no longer honored — block.
    const underwater: BalanceCell = {
      ...fixtureCells.adaNYC,
      balance: -1,
    };
    let decisionCalled = false;

    server.use(
      handlers.balanceSingleSuccess(underwater),
      http.put('/api/hcm/requests/:id/decision', async () => {
        decisionCalled = true;
        await delay(10);
        return HttpResponse.json({}, { status: 200 });
      }),
    );

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useDecision(), { wrapper: Wrapper });

    await act(async () => {
      await result.current
        .mutateAsync({
          request: approvableRequest,
          decision: 'approve',
          managerId: 'mgr-001',
        })
        .catch(() => undefined);
    });

    expect(decisionCalled).toBe(false);
    const notifications = useUIStore.getState().notifications;
    expect(notifications.some((n) => n.kind === 'error')).toBe(true);
    expect(
      useUIStore.getState().inFlightIds.has(approvableRequest.requestId),
    ).toBe(false);
  });

  it('approve sends the observed balance as expectedBalance for OCC', async () => {
    const liveAfterDebit: BalanceCell = {
      ...fixtureCells.adaNYC,
      balance: fixtureCells.adaNYC.balance - approvableRequest.days,
    };
    const recorder: { body?: unknown } = {};

    server.use(
      handlers.balanceSingleSuccess(liveAfterDebit),
      handlers.decisionApproveCapture(recorder),
    );

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useDecision(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        request: approvableRequest,
        decision: 'approve',
        managerId: 'mgr-001',
      });
    });

    expect(recorder.body).toMatchObject({
      decision: 'approve',
      managerId: 'mgr-001',
      expectedBalance: liveAfterDebit.balance,
    });
  });

  it('BALANCE_CHANGED 409 surfaces a specific drift message and refetches the cell', async () => {
    const liveAfterDebit: BalanceCell = {
      ...fixtureCells.adaNYC,
      balance: fixtureCells.adaNYC.balance - approvableRequest.days,
    };
    server.use(
      handlers.balanceSingleSuccess(liveAfterDebit),
      handlers.decisionConflict(),
    );

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useDecision(), { wrapper: Wrapper });

    await act(async () => {
      await result.current
        .mutateAsync({
          request: approvableRequest,
          decision: 'approve',
          managerId: 'mgr-001',
        })
        .catch(() => undefined);
    });

    const errors = useUIStore
      .getState()
      .notifications.filter((n) => n.kind === 'error');
    expect(errors).toHaveLength(1);
    expect(errors[0]!.message).toMatch(/balance changed/i);
  });

  it('deny: skips pre-check and calls PUT directly with confirmed notification', async () => {
    let balanceFetchCount = 0;
    server.use(
      http.get('/api/hcm/balance/:e/:l', async () => {
        balanceFetchCount += 1;
        return HttpResponse.json(fixtureCells.adaNYC);
      }),
      handlers.decisionApproveSuccess(),
    );

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useDecision(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        request: approvableRequest,
        decision: 'deny',
        managerId: 'mgr-001',
        note: 'Not enough coverage.',
      });
    });

    expect(balanceFetchCount).toBe(0);
    const kinds = useUIStore.getState().notifications.map((n) => n.kind);
    expect(kinds).toContain('confirmed');
  });
});
