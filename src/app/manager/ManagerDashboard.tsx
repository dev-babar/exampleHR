'use client';

import { useManagerRequests } from '@/lib/query/useManagerRequests';
import { useManagerStream } from '@/lib/query/useBalanceStream';
import { useUIStore } from '@/lib/store/uiStore';
import { AdminControls } from '@/components/manager/AdminControls';
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton';
import { OptimisticToastQueue } from '@/components/shared/OptimisticToast';
import { StalenessBadge } from '@/components/shared/StalenessBadge';
import { RequestCard } from '@/components/requests/RequestCard';
import { isHCMError, userMessageFor } from '@/lib/hcm/errors';

export function ManagerDashboard({ managerId }: { managerId: string }) {
  const requests = useManagerRequests(managerId);
  useManagerStream(managerId);
  const lastSuccessfulPoll = useUIStore((s) => s.lastSuccessfulPoll);

  if (requests.isPending) {
    return <LoadingSkeleton rows={3} label="Loading pending requests..." />;
  }

  if (requests.isError) {
    return (
      <div
        role="alert"
        className="rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900"
      >
        <div className="font-semibold">Failed to load pending requests.</div>
        <p className="mt-1">
          {isHCMError(requests.error)
            ? userMessageFor(requests.error)
            : 'HCM is unreachable. Please retry.'}
        </p>
        <button
          type="button"
          onClick={() => requests.refetch()}
          className="mt-2 inline-flex items-center rounded-md border border-rose-400 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
        >
          Retry
        </button>
      </div>
    );
  }

  const pending = requests.data.requests.filter((r) => r.status === 'pending');
  const completed = requests.data.requests.filter(
    (r) => r.status !== 'pending',
  );

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium text-neutral-900">
          Pending requests ({pending.length})
        </h2>
        <StalenessBadge lastSuccessfulPoll={lastSuccessfulPoll} />
      </div>

      {pending.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
          No pending requests right now.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {pending.map((req) => (
            <RequestCard
              key={req.requestId}
              request={req}
              managerId={managerId}
            />
          ))}
        </div>
      )}

      {completed.length > 0 ? (
        <details className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
          <summary className="cursor-pointer text-sm font-medium">
            Recently decided ({completed.length})
          </summary>
          <div className="mt-3 grid gap-2">
            {completed.map((req) => (
              <RequestCard
                key={req.requestId}
                request={req}
                managerId={managerId}
              />
            ))}
          </div>
        </details>
      ) : null}

      <AdminControls managerId={managerId} />

      <OptimisticToastQueue />
    </section>
  );
}
