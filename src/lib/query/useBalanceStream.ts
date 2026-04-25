'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { BalanceCell, BalanceCorpus, EmployeeId } from '@/lib/hcm/types';
import { queryKeys } from './keys';

interface Options {
  enabled?: boolean;
  url?: string;
}

/**
 * Subscribes to the HCM `balance:changed` SSE stream (TRD §6.4) and patches
 * the React Query cache for the given employee in real time. This is what
 * makes a manager's approve/deny show up on the employee's dashboard
 * immediately, instead of waiting for the next 90 s poll or a tab focus.
 *
 * Implementation notes:
 * - The single cell cache is replaced with the freshly broadcast `BalanceCell`.
 * - The corpus cache is patched in place so existing rows update without a
 *   full network refetch; if the row isn't yet known, the corpus is invalidated
 *   so the next render fetches it.
 * - `EventSource` is unavailable in SSR / jsdom; the hook is a no-op there.
 */
export function useBalanceStream(
  employeeId: EmployeeId,
  options: Options = {},
): void {
  const queryClient = useQueryClient();
  const enabled = options.enabled ?? Boolean(employeeId);
  const url = options.url ?? '/api/hcm/admin/stream';

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;
    if (typeof window.EventSource === 'undefined') return;

    const source = new window.EventSource(url);

    const handler = (event: MessageEvent) => {
      let cell: BalanceCell;
      try {
        cell = JSON.parse(event.data) as BalanceCell;
      } catch {
        return;
      }
      if (cell.employeeId !== employeeId) return;

      queryClient.setQueryData(
        queryKeys.balance(cell.employeeId, cell.locationId),
        cell,
      );

      const corpusKey = queryKeys.balances(cell.employeeId);
      const corpus = queryClient.getQueryData<BalanceCorpus>(corpusKey);
      if (corpus) {
        const exists = corpus.rows.some(
          (r) => r.locationId === cell.locationId,
        );
        if (exists) {
          queryClient.setQueryData<BalanceCorpus>(corpusKey, {
            ...corpus,
            rows: corpus.rows.map((r) =>
              r.locationId === cell.locationId ? cell : r,
            ),
          });
        } else {
          void queryClient.invalidateQueries({ queryKey: corpusKey });
        }
      }
    };

    source.addEventListener('balance:changed', handler as EventListener);
    return () => {
      source.removeEventListener('balance:changed', handler as EventListener);
      source.close();
    };
  }, [employeeId, enabled, url, queryClient]);
}
