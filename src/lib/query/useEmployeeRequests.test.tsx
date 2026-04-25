import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { fixtureRequests } from '@/mocks/fixtures';
import { createWrapper } from '@/tests/queryWrapper';
import { useEmployeeRequests } from './useEmployeeRequests';

describe('useEmployeeRequests', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('returns the employee request list on success', async () => {
    server.use(handlers.employeeRequestsSuccess(fixtureRequests, 'emp-001'));

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useEmployeeRequests('emp-001'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.employeeId).toBe('emp-001');
    expect(result.current.data?.requests).toHaveLength(fixtureRequests.length);
  });

  it('surfaces the unavailability error from HCM', async () => {
    server.use(handlers.employeeRequestsError());

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useEmployeeRequests('emp-001'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeDefined();
  });

  it('returns empty list cleanly when the employee has no requests', async () => {
    server.use(handlers.employeeRequestsEmpty());

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useEmployeeRequests('emp-002'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.requests).toEqual([]);
  });
});
