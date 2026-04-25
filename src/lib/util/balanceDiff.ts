import type { BalanceCell } from '@/lib/hcm/types';

export interface BalanceDiff {
  employeeId: string;
  locationId: string;
  previousBalance: number;
  newBalance: number;
  delta: number;
}

const cellKey = (employeeId: string, locationId: string) =>
  `${employeeId}::${locationId}`;

export function diffCorpus(
  previous: BalanceCell[],
  next: BalanceCell[],
): BalanceDiff[] {
  const prev = new Map<string, BalanceCell>();
  for (const cell of previous) {
    prev.set(cellKey(cell.employeeId, cell.locationId), cell);
  }

  const diffs: BalanceDiff[] = [];
  for (const cell of next) {
    const key = cellKey(cell.employeeId, cell.locationId);
    const before = prev.get(key);
    if (!before) {
      diffs.push({
        employeeId: cell.employeeId,
        locationId: cell.locationId,
        previousBalance: 0,
        newBalance: cell.balance,
        delta: cell.balance,
      });
      continue;
    }
    if (before.balance !== cell.balance) {
      diffs.push({
        employeeId: cell.employeeId,
        locationId: cell.locationId,
        previousBalance: before.balance,
        newBalance: cell.balance,
        delta: cell.balance - before.balance,
      });
    }
  }
  return diffs;
}

export function diffCell(
  previous: BalanceCell | undefined,
  next: BalanceCell,
): BalanceDiff | null {
  if (!previous) {
    return {
      employeeId: next.employeeId,
      locationId: next.locationId,
      previousBalance: 0,
      newBalance: next.balance,
      delta: next.balance,
    };
  }
  if (previous.balance === next.balance) return null;
  return {
    employeeId: next.employeeId,
    locationId: next.locationId,
    previousBalance: previous.balance,
    newBalance: next.balance,
    delta: next.balance - previous.balance,
  };
}
