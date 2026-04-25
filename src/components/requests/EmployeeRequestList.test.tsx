import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { createWrapper } from '@/tests/queryWrapper';
import { EmployeeRequestList } from './EmployeeRequestList';
import { useUIStore } from '@/lib/store/uiStore';
import type { TimeOffRequest } from '@/lib/hcm/types';

const baseRequest: TimeOffRequest = {
  requestId: 'req-list-001',
  employeeId: 'emp-001',
  employeeName: 'Ada Lovelace',
  managerId: 'mgr-001',
  locationId: 'NYC',
  locationName: 'New York City',
  days: 2,
  status: 'pending',
  createdAt: '2026-04-20T10:00:00.000Z',
  balanceAtRequest: 12,
};

describe('EmployeeRequestList', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('shows the empty placeholder when the employee has no requests', async () => {
    server.use(handlers.employeeRequestsEmpty());
    const { Wrapper } = createWrapper();

    render(<EmployeeRequestList employeeId="emp-001" />, { wrapper: Wrapper });

    await waitFor(() =>
      expect(screen.getByTestId('employee-requests-empty')).toBeInTheDocument(),
    );
  });

  it('renders pending, approved, and denied requests with the manager note', async () => {
    const requests: TimeOffRequest[] = [
      { ...baseRequest, requestId: 'p1', status: 'pending' },
      {
        ...baseRequest,
        requestId: 'a1',
        status: 'approved',
        decidedAt: '2026-04-21T10:00:00.000Z',
        decisionNote: 'Enjoy!',
      },
      {
        ...baseRequest,
        requestId: 'd1',
        status: 'denied',
        decidedAt: '2026-04-21T10:00:00.000Z',
        decisionNote: 'Coverage gap.',
      },
    ];

    server.use(handlers.employeeRequestsSuccess(requests, 'emp-001'));
    const { Wrapper } = createWrapper();

    render(<EmployeeRequestList employeeId="emp-001" />, { wrapper: Wrapper });

    await waitFor(() =>
      expect(screen.getByTestId('employee-request-p1')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('employee-request-a1')).toBeInTheDocument();
    expect(screen.getByTestId('employee-request-d1')).toBeInTheDocument();
    expect(screen.getByTestId('request-note-d1')).toHaveTextContent(
      'Coverage gap.',
    );
    expect(screen.getByTestId('request-note-a1')).toHaveTextContent('Enjoy!');
  });

  it('shows the optimistic "Awaiting HCM" badge when the UI store flags a phase', async () => {
    server.use(
      handlers.employeeRequestsSuccess(
        [{ ...baseRequest, requestId: 'opt-1' }],
        'emp-001',
      ),
    );
    useUIStore.getState().setRequestPhase('opt-1', 'pending');
    const { Wrapper } = createWrapper();

    render(<EmployeeRequestList employeeId="emp-001" />, { wrapper: Wrapper });

    await waitFor(() =>
      expect(screen.getByTestId('employee-request-opt-1')).toBeInTheDocument(),
    );
    expect(
      screen.getByTestId('request-status-pending-confirm'),
    ).toBeInTheDocument();
  });

  it('renders the unavailability error and lets the user retry', async () => {
    server.use(handlers.employeeRequestsError());
    const { Wrapper } = createWrapper();

    render(<EmployeeRequestList employeeId="emp-001" />, { wrapper: Wrapper });

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  });
});
