import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { fixtureCells } from '@/mocks/fixtures';
import { createWrapper } from '@/tests/queryWrapper';
import { useUIStore } from '@/lib/store/uiStore';
import { RequestForm } from './RequestForm';

const rows = [fixtureCells.adaNYC, fixtureCells.adaLON];

describe('RequestForm component', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('renders BalancePreview for the selected location', () => {
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestForm
          employeeId="emp-001"
          employeeName="Ada"
          managerId="mgr-001"
          rows={rows}
        />
      </Wrapper>,
    );
    expect(screen.getByTestId('request-form')).toBeInTheDocument();
    expect(screen.getByTestId('submit-request')).not.toBeDisabled();
  });

  it('disables submit when days exceed balance and surfaces alert', async () => {
    const user = userEvent.setup();
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestForm
          employeeId="emp-001"
          employeeName="Ada"
          managerId="mgr-001"
          rows={rows}
        />
      </Wrapper>,
    );

    const days = screen.getByTestId('days-input') as HTMLInputElement;
    await user.clear(days);
    await user.type(days, '99');

    expect(screen.getByTestId('submit-request')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/not have enough/i);
  });

  it('locks the form while there is an active conflict on the selected location', () => {
    useUIStore.setState({
      activeConflict: {
        employeeId: 'emp-001',
        locationId: rows[0].locationId,
        locationName: rows[0].locationName,
        previousBalance: rows[0].balance,
        newBalance: rows[0].balance - 4,
        inFlightRequestIds: ['req-z'],
        detectedAt: Date.now(),
      },
    });

    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestForm
          employeeId="emp-001"
          employeeName="Ada"
          managerId="mgr-001"
          rows={rows}
        />
      </Wrapper>,
    );

    expect(screen.getByTestId('form-conflict-locked')).toBeInTheDocument();
    expect(screen.getByTestId('submit-request')).toBeDisabled();
  });

  it('submits and pushes a pending notification immediately (optimistic onMutate)', async () => {
    server.use(
      handlers.balanceSubmitSuccess(rows[0].balance - 1),
      handlers.balanceSingleSuccess({
        ...rows[0],
        balance: rows[0].balance - 1,
      }),
    );

    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestForm
          employeeId="emp-001"
          employeeName="Ada"
          managerId="mgr-001"
          rows={rows}
        />
      </Wrapper>,
    );

    fireEvent.submit(screen.getByTestId('request-form'));

    await waitFor(() => {
      const kinds = useUIStore.getState().notifications.map((n) => n.kind);
      expect(kinds.length).toBeGreaterThan(0);
    });

    await waitFor(
      () => {
        const kinds = useUIStore.getState().notifications.map((n) => n.kind);
        expect(kinds.includes('confirmed') || kinds.includes('info')).toBe(true);
      },
      { timeout: 3000 },
    );
  });
});
