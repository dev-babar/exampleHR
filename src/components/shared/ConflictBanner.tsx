'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useUIStore, type BalanceConflict } from '@/lib/store/uiStore';
import { queryKeys } from '@/lib/query/keys';
import { hcmClient } from '@/lib/hcm/client';
import type { BalanceCorpus } from '@/lib/hcm/types';

interface Props {
  conflict?: BalanceConflict | null;
  onKeep?: () => void;
  onRefresh?: () => void;
}

export function ConflictBanner({ conflict: conflictProp, onKeep, onRefresh }: Props) {
  const storeConflict = useUIStore((s) => s.activeConflict);
  const setConflict = useUIStore((s) => s.setConflict);
  const pushNotification = useUIStore((s) => s.pushNotification);
  const queryClient = useQueryClient();

  const conflict = conflictProp ?? storeConflict;
  if (!conflict) return null;

  const delta = conflict.newBalance - conflict.previousBalance;
  const direction = delta > 0 ? 'increased' : 'decreased';

  const handleKeep = () => {
    pushNotification({
      kind: 'info',
      message: `Kept your pending request despite balance change in ${conflict.locationName}.`,
      ttlMs: 4_000,
    });
    setConflict(null);
    onKeep?.();
  };

  const handleRefresh = async () => {
    setConflict(null);
    pushNotification({
      kind: 'info',
      message: `Refreshing ${conflict.locationName}...`,
      ttlMs: 3_000,
    });
    try {
      const cell = await hcmClient.fetchBalance(
        conflict.employeeId,
        conflict.locationId,
      );
      queryClient.setQueryData(
        queryKeys.balance(conflict.employeeId, conflict.locationId),
        cell,
      );
      queryClient.setQueryData<BalanceCorpus>(
        queryKeys.balances(conflict.employeeId),
        (prev) =>
          prev
            ? {
                ...prev,
                rows: prev.rows.map((r) =>
                  r.locationId === conflict.locationId ? cell : r,
                ),
              }
            : prev,
      );
    } catch {
      pushNotification({
        kind: 'error',
        message: `Failed to refresh ${conflict.locationName}. Please try again.`,
      });
    }
    onRefresh?.();
  };

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="conflict-banner"
      className="rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-900"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="text-sm font-semibold">
            Balance changed for {conflict.locationName}
          </div>
          <div className="mt-1 text-sm">
            Your previously seen balance was{' '}
            <strong>{conflict.previousBalance}</strong>; HCM now reports{' '}
            <strong>{conflict.newBalance}</strong> ({direction} by{' '}
            {Math.abs(delta)}). You have{' '}
            {conflict.inFlightRequestIds.length} pending request
            {conflict.inFlightRequestIds.length === 1 ? '' : 's'} affected.
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={handleKeep}
            className="rounded-md border border-amber-500 px-3 py-1.5 text-sm font-medium hover:bg-amber-100"
            data-testid="conflict-keep"
          >
            Keep my pending request
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            className="rounded-md bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700"
            data-testid="conflict-refresh"
          >
            Refresh and reconsider
          </button>
        </div>
      </div>
    </div>
  );
}
