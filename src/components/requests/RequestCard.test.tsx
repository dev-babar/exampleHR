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

  it('renders pending request with live balance once fetched', async () => {
    server.use(handlers.balanceSingleSuccess(fixtureCells.adaNYC));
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
      ).toHaveTextContent(String(fixtureCells.adaNYC.balance));
    });
    expect(screen.getByTestId(`approve-${request.requestId}`)).not.toBeDisabled();
  });

  it('disables approve when live balance is insufficient', async () => {
    server.use(
      handlers.balanceSingleSuccess({ ...fixtureCells.adaNYC, balance: 0 }),
    );
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <RequestCard request={request} managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId(`approve-${request.requestId}`)).toBeDisabled();
    });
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
