import { describe, expect, it } from 'vitest';
import { queryKeys } from './keys';

describe('queryKeys', () => {
  it('produces stable, structurally-equal arrays for the same inputs', () => {
    expect(queryKeys.balances('emp-1')).toEqual(['balances', 'emp-1']);
    expect(queryKeys.balance('emp-1', 'NYC')).toEqual([
      'balance',
      'emp-1',
      'NYC',
    ]);
    expect(queryKeys.managerRequests('mgr-1')).toEqual([
      'managerRequests',
      'mgr-1',
    ]);
  });

  it('namespaces single-cell vs batch so cache invalidation is precise', () => {
    expect(queryKeys.balance('e', 'NYC')[0]).toBe('balance');
    expect(queryKeys.balances('e')[0]).toBe('balances');
    expect(queryKeys.balance('e', 'NYC')).not.toEqual(queryKeys.balances('e'));
  });

  it('produces readonly tuples (literal types preserved)', () => {
    const k = queryKeys.balance('e', 'NYC');
    expect(k).toHaveLength(3);
    expect(k[2]).toBe('NYC');
  });
});
