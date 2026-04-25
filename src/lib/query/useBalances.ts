'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useEffect } from 'react';
import { hcmClient } from '@/lib/hcm/client';
import type { BalanceCorpus, EmployeeId } from '@/lib/hcm/types';
import { useUIStore } from '@/lib/store/uiStore';
import { queryKeys } from './keys';

function pollIntervalMs(): number {
  const raw = process.env.NEXT_PUBLIC_HCM_POLL_INTERVAL;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 90_000;
}

export interface UseBalancesOptions {
  enabled?: boolean;
  initialData?: BalanceCorpus;
}

export function useBalances(
  employeeId: EmployeeId,
  options: UseBalancesOptions = {},
): UseQueryResult<BalanceCorpus> {
  const markPollSuccess = useUIStore((s) => s.markPollSuccess);

  const query = useQuery<BalanceCorpus>({
    queryKey: queryKeys.balances(employeeId),
    queryFn: () => hcmClient.fetchBalances(employeeId),
    staleTime: 60_000,
    refetchInterval: pollIntervalMs(),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    enabled: options.enabled ?? Boolean(employeeId),
    initialData: options.initialData,
  });

  useEffect(() => {
    if (query.isSuccess && query.dataUpdatedAt) {
      markPollSuccess(query.dataUpdatedAt);
    }
  }, [query.isSuccess, query.dataUpdatedAt, markPollSuccess]);

  return query;
}
