'use client';

import { useEmployeeRequests } from '@/lib/query/useEmployeeRequests';
import { useUIStore } from '@/lib/store/uiStore';
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton';
import { RequestStatusBadge } from '@/components/shared/RequestStatusBadge';
import { isHCMError, userMessageFor } from '@/lib/hcm/errors';
import { cn } from '@/lib/util/cn';
import type { EmployeeId, TimeOffRequest } from '@/lib/hcm/types';

interface Props {
  employeeId: EmployeeId;
  /** Optional override of the data source — used by Storybook stories. */
  initialRequests?: TimeOffRequest[];
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Closes the feedback loop on the employee side: shows pending submissions
 * promoted by SSE to approved/denied, with the manager's note. This is the
 * surface the audit identified as missing — without it, denials looked like
 * silent balance restorations.
 */
export function EmployeeRequestList({ employeeId, initialRequests }: Props) {
  const query = useEmployeeRequests(employeeId);
  const requestPhase = useUIStore((s) => s.requestPhase);

  if (initialRequests === undefined && query.isPending) {
    return <LoadingSkeleton rows={2} label="Loading your requests..." />;
  }

  if (initialRequests === undefined && query.isError) {
    return (
      <div
        role="alert"
        className="rounded-md border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900"
      >
        <div className="font-medium">Failed to load your requests.</div>
        <p className="mt-1 text-xs">
          {isHCMError(query.error)
            ? userMessageFor(query.error)
            : 'HCM is unreachable. Please retry.'}
        </p>
        <button
          type="button"
          onClick={() => query.refetch()}
          className="mt-2 inline-flex items-center rounded-md border border-rose-400 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
        >
          Retry
        </button>
      </div>
    );
  }

  const rows = initialRequests ?? query.data?.requests ?? [];

  if (rows.length === 0) {
    return (
      <div
        className="rounded-md border border-dashed border-neutral-300 bg-white p-4 text-center text-sm text-neutral-500"
        data-testid="employee-requests-empty"
      >
        You have no time-off requests yet.
      </div>
    );
  }

  return (
    <ul
      className="flex flex-col gap-2"
      aria-label="Your time-off requests"
      data-testid="employee-requests"
    >
      {rows.map((request) => {
        const phase = requestPhase[request.requestId];
        const optimistic = phase === 'pending' || phase === 'confirming';
        const displayStatus = optimistic ? 'pending-confirm' : request.status;
        return (
          <li
            key={request.requestId}
            className={cn(
              'rounded-lg border p-3 shadow-sm transition-colors',
              request.status === 'approved'
                ? 'border-emerald-200 bg-emerald-50/40'
                : request.status === 'denied'
                  ? 'border-neutral-300 bg-neutral-50'
                  : 'border-blue-200 bg-blue-50/40',
            )}
            data-testid={`employee-request-${request.requestId}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm font-medium text-neutral-900">
                  <span className="truncate">{request.locationName}</span>
                  <RequestStatusBadge status={displayStatus} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-neutral-600">
                  <span>
                    {request.days} {request.days === 1 ? 'day' : 'days'}
                  </span>
                  <span>·</span>
                  <span>Submitted {formatDate(request.createdAt)}</span>
                  {request.decidedAt ? (
                    <>
                      <span>·</span>
                      <span>
                        {request.status === 'approved'
                          ? 'Approved'
                          : 'Decided'}{' '}
                        {formatDate(request.decidedAt)}
                      </span>
                    </>
                  ) : null}
                </div>
                {request.decisionNote ? (
                  <p
                    className={cn(
                      'mt-2 rounded-md border px-2.5 py-1.5 text-xs',
                      request.status === 'denied'
                        ? 'border-neutral-300 bg-white text-neutral-700'
                        : 'border-emerald-200 bg-white text-emerald-900',
                    )}
                    data-testid={`request-note-${request.requestId}`}
                  >
                    <span className="font-medium">Manager note:</span>{' '}
                    {request.decisionNote}
                  </p>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
