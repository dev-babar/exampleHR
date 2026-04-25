import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { fixtureCorpus } from '@/mocks/fixtures';
import { createWrapper } from '@/tests/queryWrapper';
import { useBalances } from './useBalances';
import { useManagerRequests } from './useManagerRequests';
import { useUIStore } from '@/lib/store/uiStore';

describe('useBalances', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('fetches the corpus and marks poll success in the UI store', async () => {
    server.use(handlers.balancesSuccess(fixtureCorpus));
    const { Wrapper } = createWrapper();

    const { result } = renderHook(() => useBalances(fixtureCorpus.employeeId), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.rows).toHaveLength(fixtureCorpus.rows.length);
    await waitFor(() =>
      expect(useUIStore.getState().lastSuccessfulPoll).not.toBeNull(),
    );
  });

  it('returns an error when the corpus endpoint is unavailable', async () => {
    server.use(handlers.balanceBatchError());
    const { Wrapper } = createWrapper();

    const { result } = renderHook(() => useBalances(fixtureCorpus.employeeId), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isError).toBe(true), {
      timeout: 3_000,
    });
  });
});

describe('useManagerRequests', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('returns the manager request list', async () => {
    server.use(handlers.managerRequestsSuccess());
    const { Wrapper } = createWrapper();

    const { result } = renderHook(() => useManagerRequests('mgr-001'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.requests.length).toBeGreaterThan(0);
  });
});
