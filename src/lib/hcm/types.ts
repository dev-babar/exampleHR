export type EmployeeId = string;
export type LocationId = string;
export type ManagerId = string;
export type RequestId = string;

export interface BalanceCell {
  employeeId: EmployeeId;
  locationId: LocationId;
  locationName: string;
  balance: number;
  updatedAt: string;
}

export interface BalanceCorpus {
  employeeId: EmployeeId;
  rows: BalanceCell[];
  fetchedAt: string;
}

export type RequestStatus = 'pending' | 'approved' | 'denied';

export interface TimeOffRequest {
  requestId: RequestId;
  employeeId: EmployeeId;
  employeeName: string;
  managerId: ManagerId;
  locationId: LocationId;
  locationName: string;
  days: number;
  status: RequestStatus;
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
  balanceAtRequest: number;
}

export interface SubmitRequestBody {
  days: number;
  requestId: RequestId;
  managerId: ManagerId;
  employeeName: string;
}

export interface DecisionBody {
  decision: 'approve' | 'deny';
  note?: string;
  managerId: ManagerId;
  /**
   * Optimistic-concurrency token (TRD §7.2). The cell balance the manager
   * observed at decision time. If the live cell has drifted, the server
   * rejects with `BALANCE_CHANGED` (409) instead of letting the manager
   * approve against stale data.
   */
  expectedBalance?: number;
}

export interface HCMErrorPayload {
  code:
    | 'INSUFFICIENT_BALANCE'
    | 'INVALID_DIMENSION'
    | 'HCM_UNAVAILABLE'
    | 'UNKNOWN'
    | 'BALANCE_CHANGED';
  message: string;
  requestId?: string;
  detail?: Record<string, unknown>;
}
