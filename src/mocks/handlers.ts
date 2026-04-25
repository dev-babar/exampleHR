import { delay, http, HttpResponse } from 'msw';
import type {
  BalanceCell,
  BalanceCorpus,
  HCMErrorPayload,
  TimeOffRequest,
} from '@/lib/hcm/types';
import { fixtureCells, fixtureCorpus, fixtureRequests } from './fixtures';

const BASE = '/api/hcm';

const json = <T,>(data: T, status = 200) =>
  HttpResponse.json(data as unknown as Record<string, unknown>, { status });

export const handlers = {
  /** GET /api/hcm/balances/:employeeId — happy path */
  balancesSuccess: (corpus: BalanceCorpus = fixtureCorpus) =>
    http.get(`${BASE}/balances/:employeeId`, async () => {
      await delay(150);
      return json(corpus);
    }),

  /** GET /api/hcm/balances/:employeeId — slow batch corpus */
  balanceBatchSlow: (corpus: BalanceCorpus = fixtureCorpus, ms = 2500) =>
    http.get(`${BASE}/balances/:employeeId`, async () => {
      await delay(ms);
      return json(corpus);
    }),

  /** GET /api/hcm/balances/:employeeId — 503 batch error */
  balanceBatchError: () =>
    http.get(`${BASE}/balances/:employeeId`, async () => {
      await delay(150);
      const payload: HCMErrorPayload = {
        code: 'HCM_UNAVAILABLE',
        message: 'HCM is temporarily unavailable.',
      };
      return json(payload, 503);
    }),

  /** GET /api/hcm/balance/:e/:l — single cell happy path */
  balanceSingleSuccess: (cell: BalanceCell = fixtureCells.adaNYC) =>
    http.get(`${BASE}/balance/:employeeId/:locationId`, async () => {
      await delay(80);
      return json(cell);
    }),

  /** PUT /api/hcm/balance/:e/:l — happy decrement */
  balanceSubmitSuccess: (resultBalance = 10) =>
    http.put(`${BASE}/balance/:employeeId/:locationId`, async ({ params }) => {
      await delay(120);
      const cell: BalanceCell = {
        employeeId: String(params.employeeId),
        locationId: String(params.locationId),
        locationName: 'New York City',
        balance: resultBalance,
        updatedAt: new Date().toISOString(),
      };
      return json(cell);
    }),

  /** PUT — 409 INSUFFICIENT_BALANCE */
  balanceSubmitConflict: () =>
    http.put(`${BASE}/balance/:employeeId/:locationId`, async () => {
      await delay(120);
      const payload: HCMErrorPayload = {
        code: 'INSUFFICIENT_BALANCE',
        message: 'You do not have enough balance.',
      };
      return json(payload, 409);
    }),

  /** PUT — 422 INVALID_DIMENSION */
  balanceSubmitInvalidDimension: () =>
    http.put(`${BASE}/balance/:employeeId/:locationId`, async () => {
      await delay(120);
      const payload: HCMErrorPayload = {
        code: 'INVALID_DIMENSION',
        message: 'Location is not valid for this employee.',
      };
      return json(payload, 422);
    }),

  /**
   * PUT — silent failure: returns 200 with the *original* (unchanged) balance.
   * The optimistic UI will diff this against its expected value and soft-rollback.
   */
  balanceSubmitSilentFailure: (
    originalCell: BalanceCell = fixtureCells.adaNYC,
  ) =>
    http.put(`${BASE}/balance/:employeeId/:locationId`, async () => {
      await delay(150);
      return json(originalCell);
    }),

  /** GET /api/hcm/requests/:managerId */
  managerRequestsSuccess: (
    requests: TimeOffRequest[] = fixtureRequests,
    managerId = 'mgr-001',
  ) =>
    http.get(`${BASE}/requests/:id`, async () => {
      await delay(120);
      return json({ managerId, requests });
    }),

  /** GET /api/hcm/employee-requests/:employeeId */
  employeeRequestsSuccess: (
    requests: TimeOffRequest[] = fixtureRequests,
    employeeId = 'emp-001',
  ) =>
    http.get(`${BASE}/employee-requests/:employeeId`, async () => {
      await delay(80);
      return json({ employeeId, requests });
    }),

  /** GET /api/hcm/employee-requests/:employeeId — empty */
  employeeRequestsEmpty: () =>
    http.get(`${BASE}/employee-requests/:employeeId`, async ({ params }) => {
      await delay(60);
      return json({ employeeId: String(params.employeeId), requests: [] });
    }),

  /** GET /api/hcm/employee-requests/:employeeId — 503 */
  employeeRequestsError: () =>
    http.get(`${BASE}/employee-requests/:employeeId`, async () => {
      await delay(60);
      const payload: HCMErrorPayload = {
        code: 'HCM_UNAVAILABLE',
        message: 'HCM is temporarily unavailable.',
      };
      return json(payload, 503);
    }),

  /** PUT /api/hcm/requests/:id/decision */
  decisionApproveSuccess: () =>
    http.put(`${BASE}/requests/:id/decision`, async ({ params, request }) => {
      const body = (await request.json()) as {
        decision: 'approve' | 'deny';
        managerId: string;
      };
      await delay(120);
      const fixture = fixtureRequests.find((r) => r.requestId === params.id) ??
        fixtureRequests[0];
      const updated: TimeOffRequest = {
        ...fixture,
        status: body.decision === 'approve' ? 'approved' : 'denied',
        decidedAt: new Date().toISOString(),
      };
      return json(updated);
    }),

  /** PUT /api/hcm/requests/:id/decision — 409 BALANCE_CHANGED */
  decisionConflict: () =>
    http.put(`${BASE}/requests/:id/decision`, async () => {
      await delay(120);
      const payload: HCMErrorPayload = {
        code: 'BALANCE_CHANGED',
        message: 'Balance has changed since this request was submitted.',
        detail: { expected: 8, current: 5 },
      };
      return json(payload, 409);
    }),

  /**
   * PUT /api/hcm/requests/:id/decision — captures the body so a test can
   * assert that `expectedBalance` is sent across the wire on approve.
   */
  decisionApproveCapture: (recorder: { body?: unknown }) =>
    http.put(`${BASE}/requests/:id/decision`, async ({ params, request }) => {
      const body = (await request.json()) as {
        decision: 'approve' | 'deny';
      };
      recorder.body = body;
      await delay(40);
      const fixture =
        fixtureRequests.find((r) => r.requestId === params.id) ??
        fixtureRequests[0];
      const updated: TimeOffRequest = {
        ...fixture,
        status: body.decision === 'approve' ? 'approved' : 'denied',
        decidedAt: new Date().toISOString(),
      };
      return json(updated);
    }),

  /** POST anniversary bonus — fired silently (used to trigger a reconciliation diff) */
  anniversaryBonusFired: (
    locationId = 'NYC',
    newBalance = 18,
  ) =>
    http.post(`${BASE}/admin/anniversary-bonus`, async () => {
      await delay(80);
      const cell: BalanceCell = {
        employeeId: 'emp-001',
        locationId,
        locationName: 'New York City',
        balance: newBalance,
        updatedAt: new Date().toISOString(),
      };
      return json(cell);
    }),

  /** POST anniversary bonus — echoes the requested employee/location/days */
  anniversaryBonusEcho: () =>
    http.post(`${BASE}/admin/anniversary-bonus`, async ({ request }) => {
      const body = (await request.json()) as {
        employeeId: string;
        locationId: string;
        bonusDays: number;
      };
      await delay(50);
      const cell: BalanceCell = {
        employeeId: body.employeeId,
        locationId: body.locationId,
        locationName: 'New York City',
        balance: 100 + body.bonusDays,
        updatedAt: new Date().toISOString(),
      };
      return json(cell);
    }),

  /** DELETE /api/hcm/admin/reset — happy path */
  resetSuccess: () =>
    http.delete(`${BASE}/admin/reset`, async () => {
      await delay(40);
      return json({ ok: true });
    }),

  /** DELETE /api/hcm/admin/reset — 401 unauthorized */
  resetUnauthorized: () =>
    http.delete(`${BASE}/admin/reset`, async () => {
      await delay(40);
      const payload: HCMErrorPayload = {
        code: 'UNKNOWN',
        message: 'Unauthorized.',
      };
      return json(payload, 401);
    }),
};

/** Default healthy network — used by stories that don't override. */
export const defaultHandlers = [
  handlers.balancesSuccess(),
  handlers.balanceSingleSuccess(),
  handlers.balanceSubmitSuccess(),
  handlers.managerRequestsSuccess(),
  handlers.decisionApproveSuccess(),
  handlers.anniversaryBonusFired(),
];
