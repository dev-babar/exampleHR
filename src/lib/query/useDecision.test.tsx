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

  it('approve happy path: pre-check passes → PUT decision succeeds → confirmed notification', async () => {
    const sufficient: BalanceCell = {
      ...fixtureCells.adaNYC,
      balance: approvableRequest.days + 10,
    };

    server.use(
      handlers.balanceSingleSuccess(sufficient),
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

  it('approve insufficient: pre-check fails before PUT, no decision sent, error notification', async () => {
    const insufficient: BalanceCell = {
      ...fixtureCells.adaNYC,
      balance: 0,
    };
    let decisionCalled = false;

    server.use(
      handlers.balanceSingleSuccess(insufficient),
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
