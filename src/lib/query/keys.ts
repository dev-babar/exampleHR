import type { EmployeeId, LocationId, ManagerId } from '@/lib/hcm/types';

export const queryKeys = {
  balances: (employeeId: EmployeeId) => ['balances', employeeId] as const,
  balance: (employeeId: EmployeeId, locationId: LocationId) =>
    ['balance', employeeId, locationId] as const,
  managerRequests: (managerId: ManagerId) =>
    ['managerRequests', managerId] as const,
  employeeRequests: (employeeId: EmployeeId) =>
    ['employeeRequests', employeeId] as const,
} as const;

export type BalancesKey = ReturnType<typeof queryKeys.balances>;
export type BalanceKey = ReturnType<typeof queryKeys.balance>;
export type ManagerRequestsKey = ReturnType<typeof queryKeys.managerRequests>;
export type EmployeeRequestsKey = ReturnType<typeof queryKeys.employeeRequests>;
