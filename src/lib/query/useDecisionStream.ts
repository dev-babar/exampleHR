'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useUIStore } from '@/lib/store/uiStore';
import type { EmployeeId, TimeOffRequest } from '@/lib/hcm/types';
import { queryKeys } from './keys';
import type { EmployeeRequestsResult } from './useEmployeeRequests';

interface Options {
  enabled?: boolean;
  url?: string;
}

/**
 * Subscribes to the HCM `request:decided` SSE channel and patches the
 * employee's request list cache when one of *their* requests is approved or
 * denied. Also surfaces a toast so the employee gets explicit feedback for
 * the manager's decision (closes the loop the optimistic submit notification
 * starts).
 *
 * Pairs with `useBalanceStream`; together they make every server-side mutation
 * visible on the employee dashboard in real time.
 */
export function useDecisionStream(
  employeeId: EmployeeId,
  options: Options = {},
): void {
  const queryClient = useQueryClient();
  const pushNotification = useUIStore((s) => s.pushNotification);
  const enabled = options.enabled ?? Boolean(employeeId);
  const url = options.url ?? '/api/hcm/admin/stream';

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;
    if (typeof window.EventSource === 'undefined') return;

    const source = new window.EventSource(url);

    const handler = (event: MessageEvent) => {
      let decided: TimeOffRequest;
      try {
        decided = JSON.parse(event.data) as TimeOffRequest;
      } catch {
        return;
      }
      if (decided.employeeId !== employeeId) return;

      const key = queryKeys.employeeRequests(employeeId);
      const cached = queryClient.getQueryData<EmployeeRequestsResult>(key);
      if (cached) {
        const exists = cached.requests.some(
          (r) => r.requestId === decided.requestId,
        );
        queryClient.setQueryData<EmployeeRequestsResult>(key, {
          ...cached,
          requests: exists
            ? cached.requests.map((r) =>
                r.requestId === decided.requestId ? decided : r,
              )
            : [decided, ...cached.requests],
        });
      } else {
        void queryClient.invalidateQueries({ queryKey: key });
      }

      pushNotification({
        kind: decided.status === 'approved' ? 'confirmed' : 'info',
        message:
          decided.status === 'approved'
            ? `Your ${decided.days}-day request for ${decided.locationName} was approved.`
            : `Your ${decided.days}-day request for ${decided.locationName} was denied${decided.decisionNote ? ` — "${decided.decisionNote}"` : '.'}.`,
        requestId: decided.requestId,
        ttlMs: 8_000,
      });
    };

    source.addEventListener('request:decided', handler as EventListener);
    return () => {
      source.removeEventListener('request:decided', handler as EventListener);
      source.close();
    };
  }, [employeeId, enabled, url, queryClient, pushNotification]);
}
