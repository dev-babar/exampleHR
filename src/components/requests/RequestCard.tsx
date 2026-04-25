'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useBalance } from '@/lib/query/useBalance';
import { useDecision } from '@/lib/query/useDecision';
import { queryKeys } from '@/lib/query/keys';
import { STALENESS_THRESHOLD_MS, useUIStore } from '@/lib/store/uiStore';
import { RequestStatusBadge } from '@/components/shared/RequestStatusBadge';
import { cn } from '@/lib/util/cn';
import { reservationStatus } from '@/lib/util/reservation';
import type { TimeOffRequest } from '@/lib/hcm/types';

interface Props {
  request: TimeOffRequest;
  managerId: string;
}

const formatRelative = (iso: string): string => {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return `${Math.floor(ms / 1000)}s ago`;
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  return `${Math.floor(ms / 3_600_000)}h ago`;
};

export function RequestCard({ request, managerId }: Props) {
  const decide = useDecision();
  const queryClient = useQueryClient();
  const phase = useUIStore((s) => s.requestPhase[request.requestId]);

  const balance = useBalance(request.employeeId, request.locationId, {
    enabled: request.status === 'pending',
  });

  useEffect(() => {
    if (request.status !== 'pending') return;
    void queryClient.refetchQueries({
      queryKey: queryKeys.balance(request.employeeId, request.locationId),
    });
  }, [request.requestId, request.status, request.employeeId, request.locationId, queryClient]);

  const liveBalance = balance.data?.balance;
  const liveStale =
    balance.dataUpdatedAt > 0 &&
    Date.now() - balance.dataUpdatedAt > STALENESS_THRESHOLD_MS;
  // Reservation semantics: the cell is already debited at submit, so we
  // classify the live balance against the held value rather than against
  // `request.days`. Only `broken` (live < 0) blocks approval; `drift` is
  // informational (e.g. anniversary bonus or a parallel approval moved the
  // cell while this request was held).
  const reservation = reservationStatus(request, liveBalance);
  const reservationBroken = reservation === 'broken';
  const reservationDrift = reservation === 'drift';

  const isPending = request.status === 'pending' && phase !== 'confirmed';
  const isConfirming = phase === 'confirming' && decide.isPending;

  const handleApprove = () => {
    decide.mutate({
      request,
      decision: 'approve',
      managerId,
    });
  };

  const handleDeny = () => {
    decide.mutate({
      request,
      decision: 'deny',
      managerId,
    });
  };

  const statusForBadge =
    phase === 'confirming' ? 'pending-confirm' : request.status;

  return (
    <article
      data-testid={`request-card-${request.requestId}`}
      data-status={request.status}
      data-phase={phase ?? 'idle'}
      className={cn(
        'flex flex-col gap-3 rounded-lg border bg-white p-4 shadow-sm',
        request.status === 'approved' && 'border-emerald-300 bg-emerald-50/40',
        request.status === 'denied' && 'border-neutral-300 bg-neutral-50',
        request.status === 'pending' && 'border-neutral-200',
      )}
    >
      <header className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900">
            {request.employeeName}
          </h3>
          <p className="text-xs text-neutral-500">
            requested {request.days} day{request.days === 1 ? '' : 's'} in{' '}
            {request.locationName} ·{' '}
            <time dateTime={request.createdAt}>
              {formatRelative(request.createdAt)}
            </time>
          </p>
        </div>
        <RequestStatusBadge status={statusForBadge} />
      </header>

      {request.status === 'pending' ? (
        <div
          className={cn(
            'flex items-center justify-between rounded-md border px-3 py-2 text-sm',
            reservationBroken
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : reservationDrift
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700',
          )}
          data-testid={`live-balance-${request.requestId}`}
        >
          <span className="text-xs uppercase tracking-wide text-current/70">
            Live balance · {request.locationName}
          </span>
          <span className="font-semibold tabular-nums">
            {balance.isPending ? (
              <span className="text-neutral-500">loading...</span>
            ) : balance.isError ? (
              <span className="text-rose-700">unavailable</span>
            ) : (
              <>
                {liveBalance}
                <span className="ml-1 text-xs text-neutral-500">
                  · holding {request.days} of {request.balanceAtRequest}
                </span>
              </>
            )}
          </span>
        </div>
      ) : null}

      {reservationBroken && request.status === 'pending' ? (
        <p
          role="alert"
          className="rounded-md border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-900"
          data-testid={`reservation-broken-${request.requestId}`}
        >
          Reservation is no longer honored — the live balance is below zero.
          Approval is blocked until HCM reconciles.
        </p>
      ) : null}

      {reservationDrift && request.status === 'pending' ? (
        <p
          role="status"
          className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900"
          data-testid={`reservation-drift-${request.requestId}`}
        >
          Live balance differs from the held value (expected{' '}
          {request.balanceAtRequest - request.days}). Approval is still safe.
        </p>
      ) : null}

      {liveStale && request.status === 'pending' ? (
        <p
          role="status"
          className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900"
          data-testid={`stale-warning-${request.requestId}`}
        >
          Balance data is over 2 minutes old. Refresh before deciding.
        </p>
      ) : null}

      {request.status === 'pending' ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleApprove}
            disabled={isConfirming || reservationBroken || balance.isPending}
            data-testid={`approve-${request.requestId}`}
            aria-busy={isConfirming}
            className="inline-flex flex-1 items-center justify-center rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
          >
            {isConfirming ? 'Approving...' : 'Approve'}
          </button>
          <button
            type="button"
            onClick={handleDeny}
            disabled={isConfirming}
            data-testid={`deny-${request.requestId}`}
            className="inline-flex flex-1 items-center justify-center rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-semibold text-neutral-800 transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Deny
          </button>
        </div>
      ) : null}

      {!isPending && request.status !== 'pending' ? (
        <div className="text-xs text-neutral-500">
          {request.status === 'approved' ? 'Approved' : 'Denied'}
          {request.decidedAt ? ` ${formatRelative(request.decidedAt)}` : ''}
          {request.decisionNote ? ` · note: ${request.decisionNote}` : ''}
        </div>
      ) : null}
    </article>
  );
}
