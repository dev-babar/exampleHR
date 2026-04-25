import { describe, expect, it } from 'vitest';
import {
  classifyResponseError,
  HCMUnavailableError,
  InsufficientBalanceError,
  InvalidDimensionError,
  isConflict,
  isHCMError,
  isInsufficientBalance,
  isInvalidDimension,
  isUnavailable,
  SilentFailureError,
  UnknownHCMError,
  userMessageFor,
} from './errors';

describe('error classification', () => {
  it('routes 409 INSUFFICIENT_BALANCE to InsufficientBalanceError', () => {
    const err = classifyResponseError(409, {
      code: 'INSUFFICIENT_BALANCE',
      message: 'nope',
    });
    expect(err).toBeInstanceOf(InsufficientBalanceError);
    expect(isInsufficientBalance(err)).toBe(true);
    expect(isConflict(err)).toBe(true);
  });

  it('routes 422 INVALID_DIMENSION to InvalidDimensionError', () => {
    const err = classifyResponseError(422, {
      code: 'INVALID_DIMENSION',
      message: 'no such location',
    });
    expect(err).toBeInstanceOf(InvalidDimensionError);
    expect(isInvalidDimension(err)).toBe(true);
    expect(isConflict(err)).toBe(false);
  });

  it('routes 503 HCM_UNAVAILABLE to HCMUnavailableError', () => {
    const err = classifyResponseError(503, {
      code: 'HCM_UNAVAILABLE',
      message: 'down',
    });
    expect(err).toBeInstanceOf(HCMUnavailableError);
    expect(isUnavailable(err)).toBe(true);
  });

  it('falls back to UnknownHCMError for unrecognised codes', () => {
    const err = classifyResponseError(500, { code: 'UNKNOWN', message: 'oops' });
    expect(err).toBeInstanceOf(UnknownHCMError);
    expect(isHCMError(err)).toBe(true);
    expect(err.status).toBe(500);
  });

  it('treats BALANCE_CHANGED as a conflict', () => {
    const err = new UnknownHCMError(
      { code: 'BALANCE_CHANGED', message: 'changed' },
      409,
    );
    expect(isConflict(err)).toBe(true);
  });

  it('produces a user-facing message for each error subtype', () => {
    expect(
      userMessageFor(
        new InsufficientBalanceError({
          code: 'INSUFFICIENT_BALANCE',
          message: 'x',
        }),
      ),
    ).toMatch(/balance/i);
    expect(
      userMessageFor(
        new InvalidDimensionError({ code: 'INVALID_DIMENSION', message: 'x' }),
      ),
    ).toMatch(/location/i);
    expect(
      userMessageFor(
        new SilentFailureError({ code: 'UNKNOWN', message: 'silent' }),
      ),
    ).toMatch(/refreshed/i);
    expect(
      userMessageFor(
        new HCMUnavailableError({ code: 'HCM_UNAVAILABLE', message: 'down' }),
      ),
    ).toMatch(/unavailable/i);
  });
});
