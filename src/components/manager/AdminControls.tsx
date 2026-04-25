'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { hcmClient } from '@/lib/hcm/client';
import { isHCMError, userMessageFor } from '@/lib/hcm/errors';
import { useManagerRequests } from '@/lib/query/useManagerRequests';
import { queryKeys } from '@/lib/query/keys';
import { useUIStore } from '@/lib/store/uiStore';
import { cn } from '@/lib/util/cn';
import type { BalanceCell, ManagerId } from '@/lib/hcm/types';

interface Props {
  managerId: ManagerId;
}

interface DimensionOption {
  employeeId: string;
  employeeName: string;
  locationId: string;
  locationName: string;
  key: string;
}

const DEFAULT_BONUS_DAYS = 5;
const RESET_SECRET = process.env.NEXT_PUBLIC_HCM_ADMIN_SECRET ?? 'dev-secret';

export function AdminControls({ managerId }: Props) {
  const requests = useManagerRequests(managerId);
  const queryClient = useQueryClient();
  const pushNotification = useUIStore((s) => s.pushNotification);

  const dimensions = useMemo<DimensionOption[]>(() => {
    const map = new Map<string, DimensionOption>();
    for (const r of requests.data?.requests ?? []) {
      const key = `${r.employeeId}::${r.locationId}`;
      if (!map.has(key)) {
        map.set(key, {
          employeeId: r.employeeId,
          employeeName: r.employeeName,
          locationId: r.locationId,
          locationName: r.locationName,
          key,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.employeeName.localeCompare(b.employeeName) ||
      a.locationName.localeCompare(b.locationName),
    );
  }, [requests.data]);

  const [selectedKey, setSelectedKey] = useState<string>('');
  const [bonusDays, setBonusDays] = useState<number>(DEFAULT_BONUS_DAYS);
  const [resetArmed, setResetArmed] = useState(false);

  const effectiveKey = selectedKey || dimensions[0]?.key || '';
  const selected = dimensions.find((d) => d.key === effectiveKey);

  const bonusMutation = useMutation<BalanceCell, unknown, void>({
    mutationFn: async () => {
      if (!selected) throw new Error('Select an employee/location first.');
      if (!Number.isFinite(bonusDays) || bonusDays <= 0) {
        throw new Error('Bonus days must be a positive number.');
      }
      return hcmClient.triggerAnniversaryBonus(
        selected.employeeId,
        selected.locationId,
        bonusDays,
      );
    },
    onSuccess: (cell) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.balance(cell.employeeId, cell.locationId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.balances(cell.employeeId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.managerRequests(managerId),
      });
      pushNotification({
        kind: 'info',
        message: `Anniversary bonus applied: +${bonusDays} day${bonusDays === 1 ? '' : 's'} for ${selected?.employeeName} (${selected?.locationName}). New balance: ${cell.balance}.`,
        ttlMs: 6_000,
      });
    },
    onError: (err) => {
      const message =
        isHCMError(err)
          ? userMessageFor(err)
          : err instanceof Error
            ? err.message
            : 'Anniversary bonus failed.';
      pushNotification({ kind: 'error', message, ttlMs: 6_000 });
    },
  });

  const resetMutation = useMutation<{ ok: true }, unknown, void>({
    mutationFn: () => hcmClient.reset(RESET_SECRET),
    onSuccess: () => {
      queryClient.clear();
      void queryClient.invalidateQueries();
      pushNotification({
        kind: 'info',
        message:
          'HCM store reset. Balances, requests, and dimensions are reseeded.',
        ttlMs: 6_000,
      });
      setResetArmed(false);
    },
    onError: (err) => {
      const message =
        isHCMError(err)
          ? userMessageFor(err)
          : err instanceof Error
            ? err.message
            : 'Reset failed.';
      pushNotification({ kind: 'error', message, ttlMs: 6_000 });
    },
  });

  return (
    <details
      className="rounded-lg border border-neutral-200 bg-white p-4 shadow-sm"
      data-testid="admin-controls"
    >
      <summary className="cursor-pointer text-sm font-semibold text-neutral-900">
        HCM admin tools
        <span className="ml-2 text-xs font-normal text-neutral-500">
          (development only)
        </span>
      </summary>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section
          className="rounded-md border border-neutral-200 p-3"
          aria-label="Trigger anniversary bonus"
        >
          <h4 className="text-sm font-semibold text-neutral-900">
            Trigger anniversary bonus
          </h4>
          <p className="mt-1 text-xs text-neutral-500">
            Adds the chosen number of days to a single
            (employee, location) cell. The employee tab picks it up via the SSE
            stream in real time.
          </p>

          {dimensions.length === 0 ? (
            <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              No requests yet — submit at least one request as an employee to
              populate the dimension picker.
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              <label className="text-xs font-medium text-neutral-700">
                Employee · location
                <select
                  data-testid="admin-bonus-target"
                  value={effectiveKey}
                  onChange={(e) => setSelectedKey(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-sm"
                >
                  {dimensions.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.employeeName} · {d.locationName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-medium text-neutral-700">
                Bonus days
                <input
                  data-testid="admin-bonus-days"
                  type="number"
                  min={1}
                  step={1}
                  value={bonusDays}
                  onChange={(e) => setBonusDays(Number(e.target.value))}
                  className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-sm"
                />
              </label>

              <button
                type="button"
                data-testid="admin-bonus-apply"
                onClick={() => bonusMutation.mutate()}
                disabled={
                  bonusMutation.isPending ||
                  !selected ||
                  !Number.isFinite(bonusDays) ||
                  bonusDays <= 0
                }
                aria-busy={bonusMutation.isPending}
                className="mt-1 inline-flex items-center justify-center rounded-md bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
              >
                {bonusMutation.isPending
                  ? 'Applying...'
                  : 'Apply anniversary bonus'}
              </button>
            </div>
          )}
        </section>

        <section
          className={cn(
            'flex flex-col gap-2 rounded-md border p-3',
            resetArmed ? 'border-rose-300 bg-rose-50' : 'border-neutral-200',
          )}
          aria-label="Reset HCM store"
        >
          <h4 className="text-sm font-semibold text-neutral-900">
            Reset HCM store
          </h4>
          <p className="text-xs text-neutral-500">
            Wipes balances and requests in-memory and reseeds the demo data.
            Useful when a Storybook scenario or test session left junk in the
            store.
          </p>

          {!resetArmed ? (
            <button
              type="button"
              data-testid="admin-reset-arm"
              onClick={() => setResetArmed(true)}
              className="mt-1 inline-flex items-center justify-center rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm font-semibold text-neutral-800 transition hover:bg-neutral-100"
            >
              Reset HCM store…
            </button>
          ) : (
            <div className="mt-1 flex flex-col gap-2">
              <p className="text-xs font-medium text-rose-900">
                This will discard every in-memory balance and request. Continue?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="admin-reset-confirm"
                  onClick={() => resetMutation.mutate()}
                  disabled={resetMutation.isPending}
                  aria-busy={resetMutation.isPending}
                  className="inline-flex flex-1 items-center justify-center rounded-md bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
                >
                  {resetMutation.isPending ? 'Resetting...' : 'Confirm reset'}
                </button>
                <button
                  type="button"
                  data-testid="admin-reset-cancel"
                  onClick={() => setResetArmed(false)}
                  disabled={resetMutation.isPending}
                  className="inline-flex flex-1 items-center justify-center rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm font-semibold text-neutral-800 transition hover:bg-neutral-100 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </details>
  );
}
