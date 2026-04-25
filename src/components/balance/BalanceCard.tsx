'use client';

import { useUIStore } from '@/lib/store/uiStore';
import type { BalanceCell } from '@/lib/hcm/types';
import { cn } from '@/lib/util/cn';

export type BalanceCardVariant =
  | 'idle'
  | 'pending'
  | 'rolled-back'
  | 'silent-rolled-back'
  | 'error'
  | 'stale';

interface Props {
  cell: BalanceCell;
  selected?: boolean;
  onSelect?: (locationId: string) => void;
  variant?: BalanceCardVariant;
  errorMessage?: string;
  stale?: boolean;
}

const variantClasses: Record<BalanceCardVariant, string> = {
  idle: 'border-neutral-200 bg-white',
  pending: 'border-blue-300 bg-blue-50/50',
  'rolled-back': 'border-rose-300 bg-rose-50',
  'silent-rolled-back': 'border-amber-300 bg-amber-50',
  error: 'border-rose-400 bg-rose-50',
  stale: 'border-amber-300 bg-amber-50/40',
};

const formatTimestamp = (iso: string): string => {
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

export function BalanceCard({
  cell,
  selected = false,
  onSelect,
  variant = 'idle',
  errorMessage,
  stale = false,
}: Props) {
  const inFlightCount = useUIStore((s) => {
    let count = 0;
    s.inFlightIds.forEach((id) => {
      const phase = s.requestPhase[id];
      if (phase === 'pending' || phase === 'confirming') count += 1;
    });
    return count;
  });

  const computed: BalanceCardVariant =
    variant === 'idle' && stale ? 'stale' : variant;

  const showPendingChip = computed === 'pending';

  return (
    <button
      type="button"
      onClick={() => onSelect?.(cell.locationId)}
      aria-pressed={selected}
      data-testid={`balance-card-${cell.locationId}`}
      data-variant={computed}
      className={cn(
        'group flex w-full flex-col gap-2 rounded-lg border p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400',
        variantClasses[computed],
        selected && 'ring-2 ring-blue-500',
      )}
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            {cell.locationId}
          </div>
          <div className="text-sm font-semibold text-neutral-900">
            {cell.locationName}
          </div>
        </div>
        {showPendingChip ? (
          <span
            className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700"
            data-testid="pending-chip"
          >
            Pending HCM confirmation
          </span>
        ) : null}
      </div>

      <div className="flex items-baseline gap-1">
        <span
          className={cn(
            'text-3xl font-bold tabular-nums',
            computed === 'pending' && 'text-blue-600',
            computed === 'rolled-back' && 'text-rose-700',
            computed === 'error' && 'text-rose-700',
          )}
          data-testid={`balance-value-${cell.locationId}`}
        >
          {cell.balance}
        </span>
        <span className="text-sm text-neutral-500">days</span>
      </div>

      <div className="flex items-center justify-between text-xs text-neutral-500">
        <span>Updated {formatTimestamp(cell.updatedAt)}</span>
        {inFlightCount > 0 ? (
          <span aria-live="polite">{inFlightCount} in-flight</span>
        ) : null}
      </div>

      {errorMessage ? (
        <p
          className="text-xs font-medium text-rose-700"
          role={computed === 'error' ? 'alert' : undefined}
        >
          {errorMessage}
        </p>
      ) : null}
    </button>
  );
}
