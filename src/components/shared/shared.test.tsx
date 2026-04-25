import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoadingSkeleton } from './LoadingSkeleton';
import { RequestStatusBadge } from './RequestStatusBadge';
import { StalenessBadge } from './StalenessBadge';
import { OptimisticToastQueue } from './OptimisticToast';
import { ConflictBanner } from './ConflictBanner';
import { useUIStore } from '@/lib/store/uiStore';
import { createWrapper } from '@/tests/queryWrapper';
import { server } from '@/tests/server';
import { handlers } from '@/mocks/handlers';
import { fixtureCells } from '@/mocks/fixtures';

describe('LoadingSkeleton', () => {
  it('renders the requested number of rows', () => {
    render(<LoadingSkeleton rows={4} label="Fetching balances" />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-label', 'Fetching balances');
    expect(status.querySelectorAll('div').length).toBe(4);
  });
});

describe('RequestStatusBadge', () => {
  it.each([
    ['pending', 'Pending'],
    ['approved', 'Approved'],
    ['denied', 'Denied'],
    ['pending-confirm', 'Awaiting HCM'],
  ] as const)('renders %s as "%s"', (status, label) => {
    render(<RequestStatusBadge status={status} />);
    expect(screen.getByTestId(`request-status-${status}`)).toHaveTextContent(label);
  });
});

describe('StalenessBadge', () => {
  it('returns null when lastSuccessfulPoll is null', () => {
    const { container } = render(<StalenessBadge lastSuccessfulPoll={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when below threshold', () => {
    const { container } = render(
      <StalenessBadge lastSuccessfulPoll={Date.now()} thresholdMs={5_000} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders when above threshold', () => {
    const stale = Date.now() - 200_000;
    render(<StalenessBadge lastSuccessfulPoll={stale} thresholdMs={1_000} />);
    expect(screen.getByTestId('staleness-badge')).toBeInTheDocument();
  });
});

describe('OptimisticToastQueue', () => {
  it('renders nothing when there are no notifications', () => {
    const { container } = render(<OptimisticToastQueue />);
    expect(container.firstChild).toBeNull();
  });

  it('renders one notification per kind and dismisses on click', () => {
    useUIStore.getState().pushNotification({ kind: 'pending', message: 'p' });
    useUIStore.getState().pushNotification({ kind: 'confirmed', message: 'c' });
    render(<OptimisticToastQueue />);
    expect(screen.getByTestId('toast-pending')).toBeInTheDocument();
    expect(screen.getByTestId('toast-confirmed')).toBeInTheDocument();

    const dismissButtons = screen.getAllByLabelText('Dismiss notification');
    fireEvent.click(dismissButtons[0]);
    expect(useUIStore.getState().notifications).toHaveLength(1);
  });
});

describe('ConflictBanner', () => {
  it('renders nothing when there is no conflict', () => {
    const { Wrapper } = createWrapper();
    const { container } = render(
      <Wrapper>
        <ConflictBanner />
      </Wrapper>,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders conflict info and "keep" pushes info notification', () => {
    const { Wrapper } = createWrapper();
    useUIStore.setState({
      activeConflict: {
        employeeId: 'emp-001',
        locationId: 'NYC',
        locationName: 'New York City',
        previousBalance: 12,
        newBalance: 18,
        inFlightRequestIds: ['req-x'],
        detectedAt: Date.now(),
      },
    });
    render(
      <Wrapper>
        <ConflictBanner />
      </Wrapper>,
    );

    expect(screen.getByTestId('conflict-banner')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('conflict-keep'));
    expect(useUIStore.getState().activeConflict).toBeNull();
    const kinds = useUIStore.getState().notifications.map((n) => n.kind);
    expect(kinds).toContain('info');
  });

  it('refresh path fetches fresh balance and clears conflict', async () => {
    server.use(handlers.balanceSingleSuccess(fixtureCells.adaNYC));
    const { Wrapper } = createWrapper();
    useUIStore.setState({
      activeConflict: {
        employeeId: 'emp-001',
        locationId: 'NYC',
        locationName: 'New York City',
        previousBalance: 12,
        newBalance: 8,
        inFlightRequestIds: [],
        detectedAt: Date.now(),
      },
    });

    render(
      <Wrapper>
        <ConflictBanner />
      </Wrapper>,
    );

    fireEvent.click(screen.getByTestId('conflict-refresh'));
    await waitFor(() => {
      expect(useUIStore.getState().activeConflict).toBeNull();
    });
    const kinds = useUIStore.getState().notifications.map((n) => n.kind);
    expect(kinds.some((k) => k === 'info')).toBe(true);
  });

  it('shows the queued-count badge and advances to the next conflict on dismiss', () => {
    const { Wrapper } = createWrapper();
    useUIStore.setState({
      activeConflict: {
        employeeId: 'emp-001',
        locationId: 'NYC',
        locationName: 'New York City',
        previousBalance: 12,
        newBalance: 18,
        inFlightRequestIds: ['req-x'],
        detectedAt: Date.now(),
      },
      conflictQueue: [
        {
          employeeId: 'emp-001',
          locationId: 'LON',
          locationName: 'London',
          previousBalance: 4,
          newBalance: 2,
          inFlightRequestIds: ['req-y'],
          detectedAt: Date.now(),
        },
      ],
    });

    render(
      <Wrapper>
        <ConflictBanner />
      </Wrapper>,
    );

    expect(screen.getByTestId('conflict-queue-count')).toHaveTextContent(
      '+1 more pending',
    );
    fireEvent.click(screen.getByTestId('conflict-keep'));

    expect(useUIStore.getState().activeConflict?.locationId).toBe('LON');
    expect(useUIStore.getState().conflictQueue).toHaveLength(0);
  });
});
