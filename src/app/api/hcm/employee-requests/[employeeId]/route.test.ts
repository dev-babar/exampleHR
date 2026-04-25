import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import { resetStore, upsertRequest } from '@/lib/hcm/seed';
import type { TimeOffRequest } from '@/lib/hcm/types';

vi.mock('@/lib/hcm/simulate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/hcm/simulate')>();
  return {
    ...actual,
    delay: () => Promise.resolve(),
    singleCellDelayMs: () => 0,
    batchDelayMs: () => 0,
  };
});

const buildGet = () =>
  new NextRequest('http://localhost/api/hcm/employee-requests/emp-001');

describe('GET /api/hcm/employee-requests/:employeeId', () => {
  beforeEach(() => {
    resetStore();
  });

  it("returns the employee's own requests sorted newest first", async () => {
    const older: TimeOffRequest = {
      requestId: 'test-old',
      employeeId: 'emp-001',
      employeeName: 'Ada Lovelace',
      managerId: 'mgr-001',
      locationId: 'NYC',
      locationName: 'New York City',
      days: 1,
      status: 'approved',
      createdAt: '2020-01-01T00:00:00.000Z',
      decidedAt: '2020-01-02T00:00:00.000Z',
      balanceAtRequest: 12,
    };
    const newer: TimeOffRequest = {
      ...older,
      requestId: 'test-new',
      status: 'pending',
      createdAt: '2099-04-25T00:00:00.000Z',
      decidedAt: undefined,
    };
    upsertRequest(older);
    upsertRequest(newer);

    const response = await GET(buildGet(), {
      params: { employeeId: 'emp-001' },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      employeeId: string;
      requests: TimeOffRequest[];
    };
    expect(body.employeeId).toBe('emp-001');
    const ids = body.requests.map((r) => r.requestId);
    expect(ids).toContain('test-new');
    expect(ids).toContain('test-old');
    expect(ids.indexOf('test-new')).toBeLessThan(ids.indexOf('test-old'));
    body.requests.forEach((r) => expect(r.employeeId).toBe('emp-001'));
  });

  it('does not leak requests belonging to another employee', async () => {
    const ours: TimeOffRequest = {
      requestId: 'test-ours',
      employeeId: 'emp-001',
      employeeName: 'Ada Lovelace',
      managerId: 'mgr-001',
      locationId: 'NYC',
      locationName: 'New York City',
      days: 1,
      status: 'pending',
      createdAt: '2099-04-25T00:00:00.000Z',
      balanceAtRequest: 12,
    };
    const theirs: TimeOffRequest = {
      ...ours,
      requestId: 'test-theirs',
      employeeId: 'emp-002',
      employeeName: 'Grace Hopper',
    };
    upsertRequest(ours);
    upsertRequest(theirs);

    const response = await GET(buildGet(), {
      params: { employeeId: 'emp-001' },
    });
    const body = (await response.json()) as { requests: TimeOffRequest[] };
    body.requests.forEach((r) => expect(r.employeeId).toBe('emp-001'));
    expect(body.requests.map((r) => r.requestId)).toContain('test-ours');
    expect(body.requests.map((r) => r.requestId)).not.toContain(
      'test-theirs',
    );
  });
});
