import { describe, it, expect } from 'vitest';
import { expectedHeldBalance, reservationStatus } from './reservation';

const req = (days: number, balanceAtRequest: number) => ({
  days,
  balanceAtRequest,
});

describe('reservationStatus', () => {
  it('returns "idle" when no live balance is available yet', () => {
    expect(reservationStatus(req(2, 12), undefined)).toBe('idle');
  });

  it('returns "idle" when the live cell exactly matches the held value', () => {
    expect(reservationStatus(req(2, 12), 10)).toBe('idle');
  });

  it('returns "idle" for the worst-case full-balance reservation (live = 0, days = balanceAtRequest)', () => {
    // Employee had exactly request.days; submit debited the cell to 0; the
    // reservation is still honored. This is the regression the fix targets.
    expect(reservationStatus(req(7, 7), 0)).toBe('idle');
  });

  it('returns "drift" when the live cell is non-negative but does not match the held value', () => {
    expect(reservationStatus(req(2, 12), 17)).toBe('drift');
    expect(reservationStatus(req(2, 12), 5)).toBe('drift');
  });

  it('returns "broken" when the live cell is below zero, regardless of drift magnitude', () => {
    expect(reservationStatus(req(2, 12), -1)).toBe('broken');
    expect(reservationStatus(req(2, 12), -100)).toBe('broken');
  });
});

describe('expectedHeldBalance', () => {
  it('subtracts the requested days from the snapshot at submit time', () => {
    expect(expectedHeldBalance(req(2, 12))).toBe(10);
    expect(expectedHeldBalance(req(7, 7))).toBe(0);
    expect(expectedHeldBalance(req(0, 5))).toBe(5);
  });
});
