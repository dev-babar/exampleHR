'use client';

import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';
import { hcmClient } from '@/lib/hcm/client';
import { isHCMError, userMessageFor } from '@/lib/hcm/errors';
import type {
  BalanceCell,
  BalanceCorpus,
  EmployeeId,
  LocationId,
  ManagerId,
} from '@/lib/hcm/types';
import { useUIStore } from '@/lib/store/uiStore';
import { queryKeys } from './keys';

export interface SubmitRequestVars {
  employeeId: EmployeeId;
  locationId: LocationId;
  managerId: ManagerId;
  employeeName: string;
  days: number;
  requestId: string;
}

interface SubmitContext {
  prevCell?: BalanceCell;
  prevCorpus?: BalanceCorpus;
  pendingNotificationId: string;
  optimisticBalance: number;
  vars: SubmitRequestVars;
}

const CONFIRM_WINDOW_MS = 5_000;

export function generateRequestId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `req-${Date.now().toString(36)}-${rand}`;
}

export function useSubmitRequest(): UseMutationResult<
  BalanceCell,
  unknown,
  SubmitRequestVars,
  SubmitContext
> {
  const queryClient = useQueryClient();
  const ui = useUIStore;

  return useMutation<BalanceCell, unknown, SubmitRequestVars, SubmitContext>({
    mutationFn: (vars) =>
      hcmClient.submitRequest(vars.employeeId, vars.locationId, {
        days: vars.days,
        requestId: vars.requestId,
        managerId: vars.managerId,
        employeeName: vars.employeeName,
      }),

    onMutate: async (vars) => {
      const cellKey = queryKeys.balance(vars.employeeId, vars.locationId);
      const corpusKey = queryKeys.balances(vars.employeeId);

      await queryClient.cancelQueries({ queryKey: cellKey });
      await queryClient.cancelQueries({ queryKey: corpusKey });

      const prevCell = queryClient.getQueryData<BalanceCell>(cellKey);
      const prevCorpus = queryClient.getQueryData<BalanceCorpus>(corpusKey);

      const baselineBalance =
        prevCell?.balance ??
        prevCorpus?.rows.find((r) => r.locationId === vars.locationId)
          ?.balance ??
        0;
      const optimisticBalance = baselineBalance - vars.days;

      if (prevCell) {
        queryClient.setQueryData<BalanceCell>(cellKey, {
          ...prevCell,
          balance: optimisticBalance,
          updatedAt: new Date().toISOString(),
        });
      }
      if (prevCorpus) {
        queryClient.setQueryData<BalanceCorpus>(corpusKey, {
          ...prevCorpus,
          rows: prevCorpus.rows.map((r) =>
            r.locationId === vars.locationId
              ? {
                  ...r,
                  balance: optimisticBalance,
                  updatedAt: new Date().toISOString(),
                }
              : r,
          ),
        });
      }

      const state = ui.getState();
      state.addInFlight(vars.requestId, 'pending');
      const pendingNotificationId = state.pushNotification({
        kind: 'pending',
        message: `Submitting ${vars.days} day${vars.days === 1 ? '' : 's'} for ${vars.locationId}...`,
        requestId: vars.requestId,
      });

      return {
        prevCell,
        prevCorpus,
        pendingNotificationId,
        optimisticBalance,
        vars,
      } satisfies SubmitContext;
    },

    onError: (error, vars, context) => {
      if (!context) return;
      const cellKey = queryKeys.balance(vars.employeeId, vars.locationId);
      const corpusKey = queryKeys.balances(vars.employeeId);

      if (context.prevCell) {
        queryClient.setQueryData(cellKey, context.prevCell);
      } else {
        queryClient.removeQueries({ queryKey: cellKey });
      }
      if (context.prevCorpus) {
        queryClient.setQueryData(corpusKey, context.prevCorpus);
      }

      const state = ui.getState();
      state.dismissNotification(context.pendingNotificationId);
      state.setRequestPhase(vars.requestId, 'rolled-back');

      const message = isHCMError(error)
        ? userMessageFor(error)
        : 'Your request could not be submitted.';
      state.pushNotification({
        kind: 'rolled-back',
        message,
        requestId: vars.requestId,
      });
    },

    onSuccess: (_data, vars, context) => {
      if (!context) return;
      const state = ui.getState();
      state.dismissNotification(context.pendingNotificationId);
      state.setRequestPhase(vars.requestId, 'confirming');
      state.pushNotification({
        kind: 'info',
        message: `Submitted. Awaiting HCM confirmation...`,
        requestId: vars.requestId,
        ttlMs: CONFIRM_WINDOW_MS,
      });
    },

    onSettled: async (_data, _err, vars, context) => {
      if (!context) return;
      const cellKey = queryKeys.balance(vars.employeeId, vars.locationId);

      const fresh = await queryClient
        .fetchQuery<BalanceCell>({
          queryKey: cellKey,
          queryFn: () => hcmClient.fetchBalance(vars.employeeId, vars.locationId),
          staleTime: 0,
        })
        .catch(() => undefined);

      const state = ui.getState();

      if (!fresh) {
        state.removeInFlight(vars.requestId);
        return;
      }

      if (fresh.balance === context.optimisticBalance) {
        state.setRequestPhase(vars.requestId, 'confirmed');
        state.pushNotification({
          kind: 'confirmed',
          message: `Request confirmed. Balance: ${fresh.balance} day${fresh.balance === 1 ? '' : 's'}.`,
          requestId: vars.requestId,
          ttlMs: CONFIRM_WINDOW_MS,
        });
      } else {
        state.setRequestPhase(vars.requestId, 'rolled-back');
        state.pushNotification({
          kind: 'silent-rolled-back',
          message:
            'Your request could not be verified. The balance has been refreshed.',
          requestId: vars.requestId,
        });
      }
      state.removeInFlight(vars.requestId);

      await queryClient.invalidateQueries({
        queryKey: queryKeys.balances(vars.employeeId),
        refetchType: 'none',
      });
    },
  });
}
