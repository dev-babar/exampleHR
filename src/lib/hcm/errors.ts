import type { HCMErrorPayload } from './types';

export class HCMError extends Error {
  readonly code: HCMErrorPayload['code'];
  readonly status: number;
  readonly payload: HCMErrorPayload;

  constructor(payload: HCMErrorPayload, status: number) {
    super(payload.message);
    this.name = 'HCMError';
    this.code = payload.code;
    this.status = status;
    this.payload = payload;
  }
}

export class InsufficientBalanceError extends HCMError {
  constructor(payload: HCMErrorPayload) {
    super(payload, 409);
    this.name = 'InsufficientBalanceError';
  }
}

export class InvalidDimensionError extends HCMError {
  constructor(payload: HCMErrorPayload) {
    super(payload, 422);
    this.name = 'InvalidDimensionError';
  }
}

export class SilentFailureError extends HCMError {
  constructor(payload: HCMErrorPayload) {
    super(payload, 200);
    this.name = 'SilentFailureError';
  }
}

export class HCMUnavailableError extends HCMError {
  constructor(payload: HCMErrorPayload) {
    super(payload, 503);
    this.name = 'HCMUnavailableError';
  }
}

export class UnknownHCMError extends HCMError {
  constructor(payload: HCMErrorPayload, status: number) {
    super(payload, status);
    this.name = 'UnknownHCMError';
  }
}

export function isHCMError(e: unknown): e is HCMError {
  return e instanceof HCMError;
}

export function isInsufficientBalance(e: unknown): e is InsufficientBalanceError {
  return e instanceof InsufficientBalanceError;
}

export function isInvalidDimension(e: unknown): e is InvalidDimensionError {
  return e instanceof InvalidDimensionError;
}

export function isSilentFailure(e: unknown): e is SilentFailureError {
  return e instanceof SilentFailureError;
}

export function isConflict(e: unknown): boolean {
  return isHCMError(e) && (e.status === 409 || e.code === 'BALANCE_CHANGED');
}

export function isUnavailable(e: unknown): e is HCMUnavailableError {
  return e instanceof HCMUnavailableError;
}

export function classifyResponseError(
  status: number,
  payload: HCMErrorPayload,
): HCMError {
  switch (payload.code) {
    case 'INSUFFICIENT_BALANCE':
      return new InsufficientBalanceError(payload);
    case 'INVALID_DIMENSION':
      return new InvalidDimensionError(payload);
    case 'HCM_UNAVAILABLE':
      return new HCMUnavailableError(payload);
    default:
      return new UnknownHCMError(payload, status);
  }
}

export function userMessageFor(e: HCMError): string {
  if (e instanceof InsufficientBalanceError) {
    return 'You do not have enough balance for this location.';
  }
  if (e instanceof InvalidDimensionError) {
    return 'This location is not valid for your employment record.';
  }
  if (e instanceof SilentFailureError) {
    return 'Your request could not be verified. The balance has been refreshed.';
  }
  if (e instanceof HCMUnavailableError) {
    return 'HCM is temporarily unavailable. Your request was not submitted.';
  }
  if (e.code === 'BALANCE_CHANGED') {
    return 'The balance changed while you were deciding. The view has been refreshed — please reconfirm.';
  }
  return 'An unexpected error occurred. Please try again.';
}
