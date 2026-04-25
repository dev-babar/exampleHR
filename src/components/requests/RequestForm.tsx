'use client';

import { useMemo, useState } from 'react';
import {
  generateRequestId,
  useSubmitRequest,
} from '@/lib/query/useSubmitRequest';
import { useUIStore } from '@/lib/store/uiStore';
import type { BalanceCell } from '@/lib/hcm/types';
import { BalancePreview } from './BalancePreview';

interface Props {
  employeeId: string;
  employeeName: string;
  managerId: string;
  rows: BalanceCell[];
  defaultLocationId?: string | null;
  onLocationChange?: (locationId: string) => void;
}

export function RequestForm({
  employeeId,
  employeeName,
  managerId,
  rows,
  defaultLocationId,
  onLocationChange,
}: Props) {
  const [locationId, setLocationId] = useState<string>(
    defaultLocationId ?? rows[0]?.locationId ?? '',
  );
  const [days, setDays] = useState<number>(1);
  const conflict = useUIStore((s) => s.activeConflict);
  const submit = useSubmitRequest();

  const selected = useMemo(
    () => rows.find((r) => r.locationId === locationId),
    [rows, locationId],
  );

  const conflictLock =
    conflict !== null && conflict.locationId === locationId;
  const insufficient = selected ? selected.balance < days : true;
  const disabled =
    !selected ||
    days <= 0 ||
    insufficient ||
    submit.isPending ||
    conflictLock;

  const handleLocationChange = (next: string) => {
    setLocationId(next);
    onLocationChange?.(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    submit.mutate({
      employeeId,
      employeeName,
      managerId,
      locationId: selected.locationId,
      days,
      requestId: generateRequestId(),
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="request-form"
      className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="location" className="text-xs font-medium text-neutral-700">
          Location
        </label>
        <select
          id="location"
          value={locationId}
          onChange={(e) => handleLocationChange(e.target.value)}
          disabled={conflictLock}
          className="rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:cursor-not-allowed disabled:bg-neutral-100"
        >
          {rows.map((r) => (
            <option key={r.locationId} value={r.locationId}>
              {r.locationName} — {r.balance} days
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="days" className="text-xs font-medium text-neutral-700">
          Days
        </label>
        <input
          id="days"
          type="number"
          min={1}
          step={1}
          value={days}
          onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))}
          disabled={conflictLock}
          className="rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:cursor-not-allowed disabled:bg-neutral-100"
          data-testid="days-input"
        />
      </div>

      {selected ? (
        <BalancePreview current={selected.balance} requested={days} />
      ) : null}

      {conflictLock ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          data-testid="form-conflict-locked"
        >
          Form is locked while you decide on the balance change above.
        </div>
      ) : null}

      <button
        type="submit"
        disabled={disabled}
        data-testid="submit-request"
        aria-busy={submit.isPending}
        className="inline-flex items-center justify-center rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:bg-neutral-300 hover:bg-blue-700"
      >
        {submit.isPending ? 'Submitting...' : 'Submit request'}
      </button>

      {insufficient && selected ? (
        <p className="text-xs text-rose-700" role="alert">
          You do not have enough balance for this request.
        </p>
      ) : null}
    </form>
  );
}
