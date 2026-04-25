import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { PUT } from './route';
import {
  getEvents,
  getRequest,
  readCell,
  resetStore,
  upsertRequest,
  writeCell,
} from '@/lib/hcm/seed';
import type {
  BalanceCell,
  HCMErrorPayload,
  TimeOffRequest,
} from '@/lib/hcm/types';

vi.mock('@/lib/hcm/simulate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/hcm/simulate')>();
  return {
    ...actual,
    delay: () => Promise.resolve(),
    singleCellDelayMs: () => 0,
    batchDelayMs: () => 0,
  };
});

const EMPLOYEE_ID = 'emp-001';
const LOCATION_ID = 'NYC';

function seedRequest(days: number): TimeOffRequest {
  // Mirror the submit endpoint: debit the cell, then create a pending request.
  const cell = readCell({ employeeId: EMPLOYEE_ID, locationId: LOCATION_ID });
  if (!cell) throw new Error('seed cell missing');
  const debited: BalanceCell = {
    ...cell,
    balance: cell.balance - days,
    updatedAt: new Date().toISOString(),
  };
  writeCell(debited);

  const request: TimeOffRequest = {
    requestId: `req-test-${Math.random().toString(36).slice(2, 8)}`,
    employeeId: EMPLOYEE_ID,
    employeeName: 'Ada Lovelace',
    managerId: 'mgr-001',
    locationId: LOCATION_ID,
    locationName: 'New York City',
    days,
    status: 'pending',
    createdAt: new Date().toISOString(),
    balanceAtRequest: cell.balance,
  };
  upsertRequest(request);
  return request;
}

function buildPutRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/hcm/requests/req/decision', {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

describe('PUT /api/hcm/requests/:id/decision (TRD §11.1, reservation semantics)', () => {
  beforeEach(() => {
    resetStore();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('approve does not double-decrement: balance stays at the post-submit value', async () => {
    const before = readCell({ employeeId: EMPLOYEE_ID, locationId: LOCATION_ID })!;
    const request = seedRequest(3);
    const afterDebit = readCell({
      employeeId: EMPLOYEE_ID,
      locationId: LOCATION_ID,
    })!;
    expect(afterDebit.balance).toBe(before.balance - 3);

    const response = await PUT(
      buildPutRequest({ decision: 'approve', managerId: 'mgr-001' }),
      { params: { id: request.requestId } },
    );
    expect(response.status).toBe(200);

    const finalCell = readCell({
      employeeId: EMPLOYEE_ID,
      locationId: LOCATION_ID,
    })!;
    expect(finalCell.balance).toBe(afterDebit.balance);
    expect(getRequest(request.requestId)?.status).toBe('approved');
  });

  it('deny restores the held days back to the employee balance', async () => {
    const before = readCell({ employeeId: EMPLOYEE_ID, locationId: LOCATION_ID })!;
    const request = seedRequest(4);
    const afterDebit = readCell({
      employeeId: EMPLOYEE_ID,
      locationId: LOCATION_ID,
    })!;
    expect(afterDebit.balance).toBe(before.balance - 4);

    const response = await PUT(
      buildPutRequest({ decision: 'deny', managerId: 'mgr-001', note: 'Coverage' }),
      { params: { id: request.requestId } },
    );
    expect(response.status).toBe(200);

    const finalCell = readCell({
      employeeId: EMPLOYEE_ID,
      locationId: LOCATION_ID,
    })!;
    expect(finalCell.balance).toBe(before.balance);
    expect(getRequest(request.requestId)?.status).toBe('denied');
  });

  it('deny emits balance:changed so SSE subscribers reconcile in real time', async () => {
    const request = seedRequest(2);
    const events = getEvents();
    const seen: BalanceCell[] = [];
    const listener = (cell: BalanceCell) => seen.push(cell);
    events.on('balance:changed', listener);

    try {
      await PUT(
        buildPutRequest({ decision: 'deny', managerId: 'mgr-001' }),
        { params: { id: request.requestId } },
      );
    } finally {
      events.off('balance:changed', listener);
    }

    const restoreEvent = seen.find(
      (c) => c.employeeId === EMPLOYEE_ID && c.locationId === LOCATION_ID,
    );
    expect(restoreEvent).toBeDefined();
    expect(restoreEvent!.balance).toBe(request.balanceAtRequest);
  });

  it('rejects deciding a non-pending request with BALANCE_CHANGED', async () => {
    const request = seedRequest(1);
    upsertRequest({ ...request, status: 'approved' });

    const response = await PUT(
      buildPutRequest({ decision: 'approve', managerId: 'mgr-001' }),
      { params: { id: request.requestId } },
    );
    expect(response.status).toBe(409);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe('BALANCE_CHANGED');
  });

  it('rejects approve with BALANCE_CHANGED when expectedBalance is stale (OCC)', async () => {
    const request = seedRequest(2);
    const liveCell = readCell({
      employeeId: EMPLOYEE_ID,
      locationId: LOCATION_ID,
    })!;

    const response = await PUT(
      buildPutRequest({
        decision: 'approve',
        managerId: 'mgr-001',
        expectedBalance: liveCell.balance + 5,
      }),
      { params: { id: request.requestId } },
    );

    expect(response.status).toBe(409);
    const payload = (await response.json()) as HCMErrorPayload;
    expect(payload.code).toBe('BALANCE_CHANGED');
    expect(payload.detail).toMatchObject({ current: liveCell.balance });
    expect(getRequest(request.requestId)?.status).toBe('pending');
  });

  it('approve with matching expectedBalance succeeds and emits request:decided', async () => {
    const request = seedRequest(2);
    const liveCell = readCell({
      employeeId: EMPLOYEE_ID,
      locationId: LOCATION_ID,
    })!;

    const events = getEvents();
    const seen: TimeOffRequest[] = [];
    const listener = (r: TimeOffRequest) => seen.push(r);
    events.on('request:decided', listener);

    try {
      const response = await PUT(
        buildPutRequest({
          decision: 'approve',
          managerId: 'mgr-001',
          expectedBalance: liveCell.balance,
        }),
        { params: { id: request.requestId } },
      );
      expect(response.status).toBe(200);
    } finally {
      events.off('request:decided', listener);
    }

    expect(seen).toHaveLength(1);
    expect(seen[0]!.requestId).toBe(request.requestId);
    expect(seen[0]!.status).toBe('approved');
  });

  it('deny emits request:decided alongside the balance restoration', async () => {
    const request = seedRequest(3);
    const events = getEvents();
    const seen: TimeOffRequest[] = [];
    const listener = (r: TimeOffRequest) => seen.push(r);
    events.on('request:decided', listener);

    try {
      await PUT(
        buildPutRequest({ decision: 'deny', managerId: 'mgr-001', note: 'No' }),
        { params: { id: request.requestId } },
      );
    } finally {
      events.off('request:decided', listener);
    }

    expect(seen).toHaveLength(1);
    expect(seen[0]!.status).toBe('denied');
    expect(seen[0]!.decisionNote).toBe('No');
  });
});
