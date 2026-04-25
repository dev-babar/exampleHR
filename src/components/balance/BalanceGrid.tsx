'use client';

import type { BalanceCell } from '@/lib/hcm/types';
import { cn } from '@/lib/util/cn';
import { BalanceCard, type BalanceCardVariant } from './BalanceCard';

interface Props {
  rows: BalanceCell[];
  selectedLocationId?: string | null;
  onSelect?: (locationId: string) => void;
  variantFor?: (cell: BalanceCell) => BalanceCardVariant;
  className?: string;
  emptyState?: React.ReactNode;
}

export function BalanceGrid({
  rows,
  selectedLocationId,
  onSelect,
  variantFor,
  className,
  emptyState,
}: Props) {
  if (rows.length === 0) {
    return (
      <div
        className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500"
        data-testid="balance-grid-empty"
      >
        {emptyState ?? 'No balances on file. Contact HR to add a location.'}
      </div>
    );
  }
  return (
    <div
      className={cn(
        'grid gap-3 sm:grid-cols-2 lg:grid-cols-3',
        className,
      )}
      data-testid="balance-grid"
    >
      {rows.map((row) => (
        <BalanceCard
          key={`${row.employeeId}::${row.locationId}`}
          cell={row}
          selected={selectedLocationId === row.locationId}
          onSelect={onSelect}
          variant={variantFor?.(row) ?? 'idle'}
        />
      ))}
    </div>
  );
}
