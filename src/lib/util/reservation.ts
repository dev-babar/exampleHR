import type { TimeOffRequest } from '@/lib/hcm/types';

export type ReservationStatus = 'idle' | 'drift' | 'broken';

/**
 * Classifies the live balance against a pending request under reservation
 * semantics (TRD §7.2). When an employee submits, the cell is debited
 * immediately, so the *expected* live balance for a healthy request is
 * `balanceAtRequest - days`. Any deviation is either:
 *
 *   - `drift`  — HCM moved the cell up or down while the request was held
 *                (anniversary bonus, parallel approval, manual adjustment).
 *                Approval is still safe; surface as informational.
 *   - `broken` — the live cell is below zero, so something in HCM consumed
 *                more days than were actually available. The reservation is
 *                no longer honored; approval must be blocked.
 *
 * Returns `idle` when no live balance is available yet (still fetching) or
 * when the live cell exactly matches the held value.
 *
 * Used by `useDecision`'s pre-check and by `RequestCard`'s approve gate so
 * the UI and the mutation share one definition of "is the reservation still
 * honored?".
 */
export function reservationStatus(
  request: Pick<TimeOffRequest, 'days' | 'balanceAtRequest'>,
  liveBalance: number | undefined,
): ReservationStatus {
  if (typeof liveBalance !== 'number') return 'idle';
  if (liveBalance < 0) return 'broken';
  const expectedHeld = request.balanceAtRequest - request.days;
  if (liveBalance !== expectedHeld) return 'drift';
  return 'idle';
}

export function expectedHeldBalance(
  request: Pick<TimeOffRequest, 'days' | 'balanceAtRequest'>,
): number {
  return request.balanceAtRequest - request.days;
}
