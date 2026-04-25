'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { hcmClient } from '@/lib/hcm/client';
import type { EmployeeId, TimeOffRequest } from '@/lib/hcm/types';
import { queryKeys } from './keys';

export interface EmployeeRequestsResult {
  employeeId: EmployeeId;
  requests: TimeOffRequest[];
}

export function useEmployeeRequests(
  employeeId: EmployeeId,
): UseQueryResult<EmployeeRequestsResult> {
  return useQuery<EmployeeRequestsResult>({
    queryKey: queryKeys.employeeRequests(employeeId),
    queryFn: () => hcmClient.fetchEmployeeRequests(employeeId),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    enabled: Boolean(employeeId),
  });
}
