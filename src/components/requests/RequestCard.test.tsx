import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { fixtureCells, fixtureRequests } from '@/mocks/fixtures';
import { createWrapper } from '@/tests/queryWrapper';
import { useUIStore } from '@/lib/store/uiStore';
import { RequestCard } from './RequestCard';

const request = fixtureRequests[0];

describe('RequestCard component', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('renders pending request with live balance once fetched and shows the held days', async () => {
    // request.days = 2, balanceAtRequest = 12 → expected held = 10.
    // Live cell == expected held → no drift, no broken.
    const heldCell = {
      ...fixtureCells.adaNYC,
      balance: request.balanceAtRequest - request.days,
    };
    server.use(handlers.balanceSingleSuccess(heldCell));
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestCard request={request} managerId="mgr-001" />
      </Wrapper>,
    );

    expect(screen.getByText(request.employeeName)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByTestId(`live-balance-${request.requestId}`),
      ).toHaveTextContent(String(heldCell.balance));
    });
    expect(
      screen.getByTestId(`live-balance-${request.requestId}`),
    ).toHaveTextContent(`holding ${request.days} of ${request.balanceAtRequest}`);
    expect(screen.getByTestId(`approve-${request.requestId}`)).not.toBeDisabled();
  });

  it('keeps approve enabled when live balance < requested days but the reservation is intact (employee held the days at submit)', async () => {
    // Worst-case under reservation: employee had exactly request.days, so the
    // live cell is now 0 < request.days. The reservation is still honored
    // because the days were debited at submit; approval must remain enabled.
    const exactReservation = {
      ...fixtureCells.adaNYC,
      balance: 0,
    };
    const exactRequest = {
      ...request,
      balanceAtRequest: request.days,
    };
    server.use(handlers.balanceSingleSuccess(exactReservation));
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestCard request={exactRequest} managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId(`live-balance-${exactRequest.requestId}`),
      ).toHaveTextContent('0');
    });
    expect(
      screen.getByTestId(`approve-${exactRequest.requestId}`),
    ).not.toBeDisabled();
    expect(
      screen.queryByTestId(`reservation-broken-${exactRequest.requestId}`),
    ).not.toBeInTheDocument();
  });

  it('disables approve and surfaces a broken-reservation alert when live balance is below zero', async () => {
    server.use(
      handlers.balanceSingleSuccess({ ...fixtureCells.adaNYC, balance: -1 }),
    );
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestCard request={request} managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId(`reservation-broken-${request.requestId}`),
      ).toBeInTheDocument();
    });
    expect(screen.getByTestId(`approve-${request.requestId}`)).toBeDisabled();
  });

  it('shows a drift notice but keeps approve enabled when the live balance differs from the held value but is non-negative', async () => {
    // expectedHeld = 10, live = 17 → drift (e.g. anniversary bonus arrived).
    server.use(
      handlers.balanceSingleSuccess({ ...fixtureCells.adaNYC, balance: 17 }),
    );
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestCard request={request} managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId(`reservation-drift-${request.requestId}`),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByTestId(`approve-${request.requestId}`),
    ).not.toBeDisabled();
  });

  it('approves and surfaces a confirmed notification', async () => {
    const user = userEvent.setup();
    server.use(
      handlers.balanceSingleSuccess({
        ...fixtureCells.adaNYC,
        balance: request.days + 5,
      }),
      handlers.decisionApproveSuccess(),
    );
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestCard request={request} managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(
        screen.getByTestId(`approve-${request.requestId}`),
      ).not.toBeDisabled();
    });
    await user.click(screen.getByTestId(`approve-${request.requestId}`));

    await waitFor(() => {
      const kinds = useUIStore.getState().notifications.map((n) => n.kind);
      expect(kinds).toContain('confirmed');
    });
  });

  it('renders approved variant with decision metadata', () => {
    const approved = {
      ...request,
      status: 'approved' as const,
      decidedAt: new Date(Date.now() - 30_000).toISOString(),
      decisionNote: 'looks good',
    };
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestCard request={approved} managerId="mgr-001" />
      </Wrapper>,
    );

    expect(screen.getByText(/looks good/)).toBeInTheDocument();
    expect(
      screen.queryByTestId(`approve-${request.requestId}`),
    ).not.toBeInTheDocument();
  });
});
