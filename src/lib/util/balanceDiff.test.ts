import { describe, expect, it } from 'vitest';
import type { BalanceCell } from '@/lib/hcm/types';
import { diffCell, diffCorpus } from './balanceDiff';

const cell = (
  employeeId: string,
  locationId: string,
  balance: number,
): BalanceCell => ({
  employeeId,
  locationId,
  locationName: locationId,
  balance,
  updatedAt: '2026-01-01T00:00:00Z',
});

describe('diffCorpus', () => {
  it('returns no diffs when balances are unchanged', () => {
    const a = [cell('e', 'NYC', 10), cell('e', 'LON', 4)];
    expect(diffCorpus(a, a)).toEqual([]);
  });

  it('detects a balance change', () => {
    const before = [cell('e', 'NYC', 10), cell('e', 'LON', 4)];
    const after = [cell('e', 'NYC', 13), cell('e', 'LON', 4)];
    const diffs = diffCorpus(before, after);
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({
      employeeId: 'e',
      locationId: 'NYC',
      previousBalance: 10,
      newBalance: 13,
      delta: 3,
    });
  });

  it('treats a brand-new cell as a positive delta from 0', () => {
    const before = [cell('e', 'NYC', 10)];
    const after = [cell('e', 'NYC', 10), cell('e', 'TYO', 7)];
    const diffs = diffCorpus(before, after);
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({
      locationId: 'TYO',
      previousBalance: 0,
      newBalance: 7,
      delta: 7,
    });
  });

  it('handles negative deltas (decrement)', () => {
    const before = [cell('e', 'NYC', 10)];
    const after = [cell('e', 'NYC', 8)];
    const [d] = diffCorpus(before, after);
    expect(d.delta).toBe(-2);
  });
});

describe('diffCell', () => {
  it('returns null when nothing changed', () => {
    const c = cell('e', 'NYC', 10);
    expect(diffCell(c, c)).toBeNull();
  });

  it('diffs against undefined previous as a fresh cell', () => {
    const after = cell('e', 'NYC', 10);
    expect(diffCell(undefined, after)).toMatchObject({
      previousBalance: 0,
      newBalance: 10,
      delta: 10,
    });
  });

  it('diffs a balance change', () => {
    const before = cell('e', 'NYC', 10);
    const after = cell('e', 'NYC', 6);
    expect(diffCell(before, after)).toMatchObject({ delta: -4 });
  });
});
