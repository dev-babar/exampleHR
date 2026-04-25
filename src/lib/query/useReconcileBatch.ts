'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type {
  BalanceCell,
  BalanceCorpus,
  EmployeeId,
} from '@/lib/hcm/types';
import { useUIStore } from '@/lib/store/uiStore';
import { diffCorpus } from '@/lib/util/balanceDiff';
import { queryKeys } from './keys';

const cellKey = (employeeId: string, locationId: string) =>
  `${employeeId}::${locationId}`;

/**
 * Background reconciliation per TRD §5.3.
 * When the batch corpus query receives a fresh result, we diff against the
 * previously-known cells. If a changed cell has an in-flight optimistic
 * request, surface an activeConflict so the user can decide. Otherwise the
 * cache is silently updated by React Query.
 */
export function useReconcileBatch(employeeId: EmployeeId): void {
  const queryClient = useQueryClient();
  const previousRef = useRef<BalanceCell[] | null>(null);
  const setConflict = useUIStore((s) => s.setConflict);
  const pushNotification = useUIStore((s) => s.pushNotification);

  useEffect(() => {
    const corpusKey = queryKeys.balances(employeeId);

    const initial = queryClient.getQueryData<BalanceCorpus>(corpusKey);
    if (initial) previousRef.current = initial.rows;

    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated') return;
      const query = event.query;
      if (!Array.isArray(query.queryKey)) return;
      if (query.queryKey[0] !== 'balances') return;
      if (query.queryKey[1] !== employeeId) return;
      if (event.action.type !== 'success') return;

      const next = query.state.data as BalanceCorpus | undefined;
      if (!next) return;
      const previous = previousRef.current ?? [];
      previousRef.current = next.rows;

      const diffs = diffCorpus(previous, next.rows);
      if (diffs.length === 0) return;

      const ui = useUIStore.getState();
      let conflictRaised = false;
      for (const diff of diffs) {
        const matchingInFlight: string[] = [];
        ui.inFlightIds.forEach((id) => {
          const phase = ui.requestPhase[id];
          if (phase === 'pending' || phase === 'confirming') {
            matchingInFlight.push(id);
          }
        });

        const cellKeyStr = cellKey(diff.employeeId, diff.locationId);
        const matchingCell =
          previous.find(
            (c) => cellKey(c.employeeId, c.locationId) === cellKeyStr,
          ) ?? next.rows.find(
            (c) => cellKey(c.employeeId, c.locationId) === cellKeyStr,
          );

        if (matchingInFlight.length > 0) {
          if (!conflictRaised) {
            setConflict({
              employeeId: diff.employeeId,
              locationId: diff.locationId,
              locationName: matchingCell?.locationName ?? diff.locationId,
              previousBalance: diff.previousBalance,
              newBalance: diff.newBalance,
              inFlightRequestIds: matchingInFlight,
              detectedAt: Date.now(),
            });
            conflictRaised = true;
          }
        } else {
          pushNotification({
            kind: 'info',
            message: `Balance for ${matchingCell?.locationName ?? diff.locationId} updated: ${diff.previousBalance} → ${diff.newBalance}.`,
            ttlMs: 4_000,
          });
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [employeeId, queryClient, setConflict, pushNotification]);
}
