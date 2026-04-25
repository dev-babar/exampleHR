import type { BalanceCell, BalanceCorpus, TimeOffRequest } from '@/lib/hcm/types';

const cell = (
  employeeId: string,
  locationId: string,
  locationName: string,
  balance: number,
): BalanceCell => ({
  employeeId,
  locationId,
  locationName,
  balance,
  updatedAt: '2026-04-25T10:00:00.000Z',
});

export const fixtureCells = {
  adaNYC: cell('emp-001', 'NYC', 'New York City', 12),
  adaLON: cell('emp-001', 'LON', 'London', 4),
  adaSFO: cell('emp-001', 'SFO', 'San Francisco', 7),
  adaTYO: cell('emp-001', 'TYO', 'Tokyo', 0),
  adaInsufficient: cell('emp-001', 'LON', 'London', 1),
};

export const fixtureCorpus: BalanceCorpus = {
  employeeId: 'emp-001',
  rows: [fixtureCells.adaLON, fixtureCells.adaNYC, fixtureCells.adaSFO],
  fetchedAt: '2026-04-25T10:00:00.000Z',
};

export const fixtureRequests: TimeOffRequest[] = [
  {
    requestId: 'req-101',
    employeeId: 'emp-001',
    employeeName: 'Ada Lovelace',
    managerId: 'mgr-001',
    locationId: 'NYC',
    locationName: 'New York City',
    days: 2,
    status: 'pending',
    createdAt: '2026-04-25T09:30:00.000Z',
    balanceAtRequest: 12,
  },
  {
    requestId: 'req-102',
    employeeId: 'emp-002',
    employeeName: 'Grace Hopper',
    managerId: 'mgr-001',
    locationId: 'NYC',
    locationName: 'New York City',
    days: 1,
    status: 'pending',
    createdAt: '2026-04-25T09:55:00.000Z',
    balanceAtRequest: 9,
  },
];
