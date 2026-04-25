'use client';

import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';
import { hcmClient } from '@/lib/hcm/client';
import {
  InsufficientBalanceError,
  isHCMError,
  userMessageFor,
} from '@/lib/hcm/errors';
import type {
  ManagerId,
  TimeOffRequest,
} from '@/lib/hcm/types';
import { useUIStore } from '@/lib/store/uiStore';
import { reservationStatus } from '@/lib/util/reservation';
import { queryKeys } from './keys';

export interface DecisionVars {
  request: TimeOffRequest;
  decision: 'approve' | 'deny';
  managerId: ManagerId;
  note?: string;
}

interface DecisionContext {
  pendingNotificationId: string;
}

export function useDecision(): UseMutationResult<
  TimeOffRequest,
  unknown,
  DecisionVars,
  DecisionContext
> {
  const queryClient = useQueryClient();
  const ui = useUIStore;

  return useMutation<TimeOffRequest, unknown, DecisionVars, DecisionContext>({
    mutationFn: async ({ request, decision, managerId, note }) => {
      // TRD §7.2 — defensive pre-check before deciding. Under reservation
      // semantics the cell is already debited at submission, so we don't
      // re-check `cell.balance < request.days` here. Instead we refresh the
      // cache (so the manager UI shows the latest live value) and only block
      // if external drift pulled the cell underwater while the request was
      // held — which would mean the reservation was no longer honored.
      if (decision === 'approve') {
        const cell = await hcmClient.fetchBalance(
          request.employeeId,
          request.locationId,
        );
        queryClient.setQueryData(
          queryKeys.balance(request.employeeId, request.locationId),
          cell,
        );
        if (reservationStatus(request, cell.balance) === 'broken') {
          throw new InsufficientBalanceError({
            code: 'INSUFFICIENT_BALANCE',
            message: `Cannot approve: live balance is ${cell.balance}. The reservation was disturbed by an external mutation.`,
            requestId: request.requestId,
            detail: { balance: cell.balance, requested: request.days },
          });
        }
      }
      return hcmClient.decide(request.requestId, {
        decision,
        managerId,
        note,
      });
    },

    onMutate: ({ request, decision }) => {
      const state = ui.getState();
      state.addInFlight(request.requestId, 'pending');
      const pendingNotificationId = state.pushNotification({
        kind: 'pending',
        message:
          decision === 'approve'
            ? `Approving ${request.employeeName}'s ${request.days}-day request...`
            : `Denying ${request.employeeName}'s request...`,
        requestId: request.requestId,
      });
      return { pendingNotificationId } satisfies DecisionContext;
    },

    onError: (error, vars, context) => {
      const state = ui.getState();
      if (context) state.dismissNotification(context.pendingNotificationId);
      state.setRequestPhase(vars.request.requestId, 'rolled-back');
      const message = isHCMError(error)
        ? userMessageFor(error)
        : 'Decision failed.';
      state.pushNotification({
        kind: 'error',
        message,
        requestId: vars.request.requestId,
      });
      state.removeInFlight(vars.request.requestId);
    },

    onSuccess: (updated, vars, context) => {
      const state = ui.getState();
      if (context) state.dismissNotification(context.pendingNotificationId);
      state.setRequestPhase(vars.request.requestId, 'confirmed');
      state.pushNotification({
        kind: 'confirmed',
        message:
          updated.status === 'approved'
            ? `Approved request for ${updated.employeeName}.`
            : `Denied request for ${updated.employeeName}.`,
        requestId: updated.requestId,
        ttlMs: 5_000,
      });
      state.removeInFlight(vars.request.requestId);
    },

    onSettled: async (_data, _err, vars) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.managerRequests(vars.managerId),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.balance(
          vars.request.employeeId,
          vars.request.locationId,
        ),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.balances(vars.request.employeeId),
        refetchType: 'none',
      });
    },
  });
}
