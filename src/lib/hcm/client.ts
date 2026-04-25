import { classifyResponseError, HCMError, UnknownHCMError } from './errors';
import type {
  BalanceCell,
  BalanceCorpus,
  DecisionBody,
  EmployeeId,
  HCMErrorPayload,
  LocationId,
  ManagerId,
  RequestId,
  SubmitRequestBody,
  TimeOffRequest,
} from './types';

function baseUrl(): string {
  return process.env.NEXT_PUBLIC_HCM_BASE_URL ?? '/api/hcm';
}

async function parseError(res: Response): Promise<HCMError> {
  let payload: HCMErrorPayload;
  try {
    payload = (await res.json()) as HCMErrorPayload;
  } catch {
    payload = {
      code: 'UNKNOWN',
      message: `HCM responded ${res.status} with no body.`,
    };
  }
  return classifyResponseError(res.status, payload);
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    throw new UnknownHCMError(
      {
        code: 'HCM_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'Network failure.',
      },
      0,
    );
  }
  if (!res.ok) {
    throw await parseError(res);
  }
  return (await res.json()) as T;
}

export const hcmClient = {
  fetchBalances(employeeId: EmployeeId): Promise<BalanceCorpus> {
    return request<BalanceCorpus>(`${baseUrl()}/balances/${employeeId}`);
  },

  fetchBalance(
    employeeId: EmployeeId,
    locationId: LocationId,
  ): Promise<BalanceCell> {
    return request<BalanceCell>(
      `${baseUrl()}/balance/${employeeId}/${locationId}`,
    );
  },

  submitRequest(
    employeeId: EmployeeId,
    locationId: LocationId,
    body: SubmitRequestBody,
  ): Promise<BalanceCell> {
    return request<BalanceCell>(
      `${baseUrl()}/balance/${employeeId}/${locationId}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
  },

  fetchManagerRequests(
    managerId: ManagerId,
  ): Promise<{ managerId: ManagerId; requests: TimeOffRequest[] }> {
    return request(`${baseUrl()}/requests/${managerId}`);
  },

  fetchEmployeeRequests(
    employeeId: EmployeeId,
  ): Promise<{ employeeId: EmployeeId; requests: TimeOffRequest[] }> {
    return request(`${baseUrl()}/employee-requests/${employeeId}`);
  },

  decide(requestId: RequestId, body: DecisionBody): Promise<TimeOffRequest> {
    return request<TimeOffRequest>(
      `${baseUrl()}/requests/${requestId}/decision`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
  },

  triggerAnniversaryBonus(
    employeeId: EmployeeId,
    locationId: LocationId,
    bonusDays: number,
  ): Promise<BalanceCell> {
    return request<BalanceCell>(`${baseUrl()}/admin/anniversary-bonus`, {
      method: 'POST',
      body: JSON.stringify({ employeeId, locationId, bonusDays }),
    });
  },

  reset(secret: string): Promise<{ ok: true }> {
    return request(`${baseUrl()}/admin/reset?secret=${secret}`, {
      method: 'DELETE',
    });
  },
};

export type HCMClient = typeof hcmClient;
