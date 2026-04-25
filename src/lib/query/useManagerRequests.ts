'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { hcmClient } from '@/lib/hcm/client';
import type { ManagerId, TimeOffRequest } from '@/lib/hcm/types';
import { queryKeys } from './keys';

interface ManagerRequestsResponse {
  managerId: ManagerId;
  requests: TimeOffRequest[];
}

export function useManagerRequests(
  managerId: ManagerId,
  options: { enabled?: boolean } = {},
): UseQueryResult<ManagerRequestsResponse> {
  return useQuery<ManagerRequestsResponse>({
    queryKey: queryKeys.managerRequests(managerId),
    queryFn: () => hcmClient.fetchManagerRequests(managerId),
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    enabled: options.enabled ?? Boolean(managerId),
  });
}
