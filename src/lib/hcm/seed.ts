import { EventEmitter } from 'node:events';
import type {
  BalanceCell,
  EmployeeId,
  LocationId,
  ManagerId,
  TimeOffRequest,
} from './types';

interface BalanceKey {
  employeeId: EmployeeId;
  locationId: LocationId;
}

interface EmployeeRecord {
  employeeId: EmployeeId;
  name: string;
  managerId: ManagerId;
}

const cellKey = (employeeId: EmployeeId, locationId: LocationId) =>
  `${employeeId}::${locationId}`;

const LOCATION_NAMES: Record<LocationId, string> = {
  NYC: 'New York City',
  LON: 'London',
  SFO: 'San Francisco',
  TYO: 'Tokyo',
  BER: 'Berlin',
};

interface Store {
  balances: Map<string, BalanceCell>;
  requests: Map<string, TimeOffRequest>;
  employees: Map<EmployeeId, EmployeeRecord>;
  validDimensions: Map<EmployeeId, Set<LocationId>>;
  events: EventEmitter;
  initialized: boolean;
}

const globalKey = '__exampleHrHcmStore__' as const;
type GlobalWithStore = typeof globalThis & { [globalKey]?: Store };
const globalRef = globalThis as GlobalWithStore;

function buildEmptyStore(): Store {
  const events = new EventEmitter();
  events.setMaxListeners(50);
  return {
    balances: new Map(),
    requests: new Map(),
    employees: new Map(),
    validDimensions: new Map(),
    events,
    initialized: false,
  };
}

export function getStore(): Store {
  if (!globalRef[globalKey]) {
    globalRef[globalKey] = buildEmptyStore();
  }
  const store = globalRef[globalKey]!;
  if (!store.initialized) {
    seed(store);
    store.initialized = true;
  }
  return store;
}

function seed(store: Store): void {
  const employees: EmployeeRecord[] = [
    { employeeId: 'emp-001', name: 'Ada Lovelace', managerId: 'mgr-001' },
    { employeeId: 'emp-002', name: 'Grace Hopper', managerId: 'mgr-001' },
    { employeeId: 'emp-003', name: 'Alan Turing', managerId: 'mgr-001' },
    { employeeId: 'emp-004', name: 'Linus Torvalds', managerId: 'mgr-002' },
  ];

  const employeeBalances: Array<BalanceCell> = [
    cell('emp-001', 'NYC', 12),
    cell('emp-001', 'LON', 4),
    cell('emp-001', 'SFO', 7),
    cell('emp-002', 'NYC', 9),
    cell('emp-002', 'BER', 3),
    cell('emp-003', 'TYO', 15),
    cell('emp-003', 'SFO', 2),
    cell('emp-004', 'LON', 10),
    cell('emp-004', 'NYC', 5),
  ];

  for (const emp of employees) {
    store.employees.set(emp.employeeId, emp);
  }

  for (const c of employeeBalances) {
    store.balances.set(cellKey(c.employeeId, c.locationId), c);
    let dims = store.validDimensions.get(c.employeeId);
    if (!dims) {
      dims = new Set();
      store.validDimensions.set(c.employeeId, dims);
    }
    dims.add(c.locationId);
  }

  const seededRequests: TimeOffRequest[] = [
    {
      requestId: 'req-seed-001',
      employeeId: 'emp-001',
      employeeName: 'Ada Lovelace',
      managerId: 'mgr-001',
      locationId: 'NYC',
      locationName: LOCATION_NAMES.NYC,
      days: 2,
      status: 'pending',
      createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
      balanceAtRequest: 12,
    },
    {
      requestId: 'req-seed-002',
      employeeId: 'emp-002',
      employeeName: 'Grace Hopper',
      managerId: 'mgr-001',
      locationId: 'NYC',
      locationName: LOCATION_NAMES.NYC,
      days: 1,
      status: 'pending',
      createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
      balanceAtRequest: 9,
    },
  ];

  for (const r of seededRequests) {
    store.requests.set(r.requestId, r);
  }
}

function cell(
  employeeId: EmployeeId,
  locationId: LocationId,
  balance: number,
): BalanceCell {
  return {
    employeeId,
    locationId,
    locationName: LOCATION_NAMES[locationId] ?? locationId,
    balance,
    updatedAt: new Date().toISOString(),
  };
}

export function readCell(key: BalanceKey): BalanceCell | undefined {
  return getStore().balances.get(cellKey(key.employeeId, key.locationId));
}

export function readCorpus(employeeId: EmployeeId): BalanceCell[] {
  const store = getStore();
  const rows = Array.from(store.balances.values()).filter(
    (v) => v.employeeId === employeeId,
  );
  return rows.sort((a, b) => a.locationName.localeCompare(b.locationName));
}

export function writeCell(cellRecord: BalanceCell): void {
  const store = getStore();
  store.balances.set(
    cellKey(cellRecord.employeeId, cellRecord.locationId),
    cellRecord,
  );
  store.events.emit('balance:changed', cellRecord);
}

export function isValidDimension(
  employeeId: EmployeeId,
  locationId: LocationId,
): boolean {
  return getStore().validDimensions.get(employeeId)?.has(locationId) ?? false;
}

export function listRequests(managerId: ManagerId): TimeOffRequest[] {
  const store = getStore();
  return Array.from(store.requests.values())
    .filter((r) => r.managerId === managerId)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

export function listEmployeeRequests(
  employeeId: EmployeeId,
): TimeOffRequest[] {
  const store = getStore();
  return Array.from(store.requests.values())
    .filter((r) => r.employeeId === employeeId)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

export function getRequest(requestId: string): TimeOffRequest | undefined {
  return getStore().requests.get(requestId);
}

export function upsertRequest(request: TimeOffRequest): void {
  getStore().requests.set(request.requestId, request);
}

export function getEmployee(employeeId: EmployeeId): EmployeeRecord | undefined {
  return getStore().employees.get(employeeId);
}

export function listEmployees(): EmployeeRecord[] {
  return Array.from(getStore().employees.values());
}

export function locationName(locationId: LocationId): string {
  return LOCATION_NAMES[locationId] ?? locationId;
}

export function getEvents(): EventEmitter {
  return getStore().events;
}

export function resetStore(): void {
  globalRef[globalKey] = buildEmptyStore();
  getStore();
}
