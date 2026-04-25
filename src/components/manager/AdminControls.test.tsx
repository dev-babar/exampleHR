import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { fixtureRequests } from '@/mocks/fixtures';
import { createWrapper } from '@/tests/queryWrapper';
import { useUIStore } from '@/lib/store/uiStore';
import { AdminControls } from './AdminControls';

const baseRequest = fixtureRequests[0];

describe('AdminControls — manager admin tools', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('lists each unique (employee, location) pair from the manager queue', async () => {
    server.use(handlers.managerRequestsSuccess());
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <AdminControls managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('admin-bonus-target')).toBeInTheDocument();
    });

    const select = screen.getByTestId('admin-bonus-target') as HTMLSelectElement;
    const options = Array.from(select.options).map((o) => o.textContent);
    expect(options).toContain('Ada Lovelace · New York City');
    expect(options).toContain('Grace Hopper · New York City');
  });

  it('triggers an anniversary bonus and surfaces an info notification on success', async () => {
    const user = userEvent.setup();
    server.use(
      handlers.managerRequestsSuccess(),
      handlers.anniversaryBonusEcho(),
    );
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <AdminControls managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('admin-bonus-apply')).not.toBeDisabled();
    });

    const days = screen.getByTestId('admin-bonus-days') as HTMLInputElement;
    await user.clear(days);
    await user.type(days, '3');

    await user.click(screen.getByTestId('admin-bonus-apply'));

    await waitFor(() => {
      const notif = useUIStore
        .getState()
        .notifications.find((n) => n.kind === 'info');
      expect(notif?.message).toMatch(/Anniversary bonus applied/);
      expect(notif?.message).toMatch(/\+3 days/);
      expect(notif?.message).toMatch(new RegExp(baseRequest.employeeName));
    });
  });

  it('shows a friendly placeholder when the manager has no requests yet', async () => {
    server.use(handlers.managerRequestsSuccess([], 'mgr-001'));
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <AdminControls managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(
        screen.queryByTestId('admin-bonus-target'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText(/submit at least one request/i)).toBeInTheDocument();
  });

  it('requires a confirmation step before resetting and surfaces a notification', async () => {
    const user = userEvent.setup();
    server.use(
      handlers.managerRequestsSuccess(),
      handlers.resetSuccess(),
    );
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <AdminControls managerId="mgr-001" />
      </Wrapper>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('admin-reset-arm')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('admin-reset-confirm')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('admin-reset-arm'));
    expect(screen.getByTestId('admin-reset-confirm')).toBeInTheDocument();

    await user.click(screen.getByTestId('admin-reset-confirm'));

    await waitFor(() => {
      const notif = useUIStore
        .getState()
        .notifications.find((n) => n.kind === 'info');
      expect(notif?.message).toMatch(/HCM store reset/i);
    });

    await waitFor(() => {
      expect(screen.queryByTestId('admin-reset-confirm')).not.toBeInTheDocument();
    });
  });

  it('cancels the reset without firing the request when the cancel button is clicked', async () => {
    const user = userEvent.setup();
    let resetCalled = false;
    server.use(
      handlers.managerRequestsSuccess(),
      handlers.resetSuccess(),
    );
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'DELETE' && request.url.includes('/admin/reset')) {
        resetCalled = true;
      }
    });

    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <AdminControls managerId="mgr-001" />
      </Wrapper>,
    );

    await user.click(await screen.findByTestId('admin-reset-arm'));
    await user.click(screen.getByTestId('admin-reset-cancel'));

    expect(screen.queryByTestId('admin-reset-confirm')).not.toBeInTheDocument();
    expect(resetCalled).toBe(false);
  });

  it('surfaces an error notification when the reset endpoint rejects', async () => {
    const user = userEvent.setup();
    server.use(
      handlers.managerRequestsSuccess(),
      handlers.resetUnauthorized(),
    );
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <AdminControls managerId="mgr-001" />
      </Wrapper>,
    );

    await user.click(await screen.findByTestId('admin-reset-arm'));
    await user.click(screen.getByTestId('admin-reset-confirm'));

    await waitFor(() => {
      const notif = useUIStore
        .getState()
        .notifications.find((n) => n.kind === 'error');
      expect(notif).toBeDefined();
    });
  });
});
