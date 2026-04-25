'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { hcmClient } from '@/lib/hcm/client';
import type { BalanceCell, EmployeeId, LocationId } from '@/lib/hcm/types';
import { queryKeys } from './keys';

export interface UseBalanceOptions {
  enabled?: boolean;
}

export function useBalance(
  employeeId: EmployeeId,
  locationId: LocationId,
  options: UseBalanceOptions = {},
): UseQueryResult<BalanceCell> {
  return useQuery<BalanceCell>({
    queryKey: queryKeys.balance(employeeId, locationId),
    queryFn: () => hcmClient.fetchBalance(employeeId, locationId),
    staleTime: 0,
    gcTime: 60_000,
    refetchOnWindowFocus: true,
    enabled: options.enabled ?? Boolean(employeeId && locationId),
  });
}
