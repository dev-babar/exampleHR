'use client';

import { useState } from 'react';
import { useBalances } from '@/lib/query/useBalances';
import { useBalanceStream } from '@/lib/query/useBalanceStream';
import { useDecisionStream } from '@/lib/query/useDecisionStream';
import { useReconcileBatch } from '@/lib/query/useReconcileBatch';
import { useUIStore } from '@/lib/store/uiStore';
import { BalanceGrid } from '@/components/balance/BalanceGrid';
import { ConflictBanner } from '@/components/shared/ConflictBanner';
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton';
import { OptimisticToastQueue } from '@/components/shared/OptimisticToast';
import { StalenessBadge } from '@/components/shared/StalenessBadge';
import { EmployeeRequestList } from '@/components/requests/EmployeeRequestList';
import { RequestForm } from '@/components/requests/RequestForm';
import type { BalanceCardVariant } from '@/components/balance/BalanceCard';
import { isHCMError, userMessageFor } from '@/lib/hcm/errors';

interface Props {
  employeeId: string;
  employeeName: string;
  managerId: string;
}

export function EmployeeDashboard({
  employeeId,
  employeeName,
  managerId,
}: Props) {
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
  const balances = useBalances(employeeId);
  useReconcileBatch(employeeId);
  useBalanceStream(employeeId);
  useDecisionStream(employeeId);
  const lastSuccessfulPoll = useUIStore((s) => s.lastSuccessfulPoll);
  const requestPhase = useUIStore((s) => s.requestPhase);
  const conflict = useUIStore((s) => s.activeConflict);

  const hasPending = Object.values(requestPhase).some(
    (p) => p === 'pending' || p === 'confirming',
  );

  const variantFor = (cell: { locationId: string }): BalanceCardVariant => {
    if (conflict?.locationId === cell.locationId) return 'pending';
    if (hasPending && cell.locationId === selectedLocationId) return 'pending';
    return 'idle';
  };

  return (
    <section className="flex flex-col gap-6">
      <ConflictBanner />

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium text-neutral-900">Your balances</h2>
        <StalenessBadge lastSuccessfulPoll={lastSuccessfulPoll} />
      </div>

      {balances.isPending ? (
        <LoadingSkeleton rows={3} label="Loading balances..." />
      ) : balances.isError ? (
        <div
          role="alert"
          className="rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900"
        >
          <div className="font-semibold">Failed to load balances.</div>
          <p className="mt-1">
            {isHCMError(balances.error)
              ? userMessageFor(balances.error)
              : 'HCM is unreachable. Please retry.'}
          </p>
          <button
            type="button"
            onClick={() => balances.refetch()}
            className="mt-2 inline-flex items-center rounded-md border border-rose-400 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <BalanceGrid
            rows={balances.data.rows}
            selectedLocationId={selectedLocationId}
            onSelect={setSelectedLocationId}
            variantFor={variantFor}
          />

          {balances.data.rows.length > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-medium text-neutral-900">
                  Submit a request
                </h3>
                <RequestForm
                  employeeId={employeeId}
                  employeeName={employeeName}
                  managerId={managerId}
                  rows={balances.data.rows}
                  defaultLocationId={selectedLocationId}
                  onLocationChange={setSelectedLocationId}
                />
              </div>
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600">
                <h3 className="text-sm font-medium text-neutral-900">
                  How balances stay honest
                </h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                  <li>
                    Submissions apply optimistically — you see the projected
                    balance immediately.
                  </li>
                  <li>
                    HCM is the source of truth. Every submit is reconciled
                    against the real-time cell after it returns.
                  </li>
                  <li>
                    If HCM rejects, conflicts, or silently disagrees, the
                    balance rolls back and you get a clear notification.
                  </li>
                  <li>
                    Background polling runs every 90 s. If HCM changes a
                    balance underneath you (e.g. anniversary bonus), a banner
                    asks before disrupting an in-flight request.
                  </li>
                </ul>
              </div>
            </div>
          ) : null}

          <div>
            <h3 className="mb-2 text-sm font-medium text-neutral-900">
              Your requests
            </h3>
            <EmployeeRequestList employeeId={employeeId} />
          </div>
        </>
      )}

      <OptimisticToastQueue />
    </section>
  );
}
