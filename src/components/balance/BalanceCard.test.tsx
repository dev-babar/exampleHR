import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BalanceCard } from './BalanceCard';
import { fixtureCells } from '@/mocks/fixtures';
import { useUIStore } from '@/lib/store/uiStore';

const cell = fixtureCells.adaNYC;

describe('BalanceCard component', () => {
  it('renders idle state with location and balance', () => {
    render(<BalanceCard cell={cell} />);
    expect(screen.getByText(cell.locationName)).toBeInTheDocument();
    expect(
      screen.getByTestId(`balance-value-${cell.locationId}`),
    ).toHaveTextContent(String(cell.balance));
    expect(
      screen.getByTestId(`balance-card-${cell.locationId}`),
    ).toHaveAttribute('data-variant', 'idle');
  });

  it('renders pending variant with chip and pending color', () => {
    render(<BalanceCard cell={cell} variant="pending" />);
    expect(screen.getByTestId('pending-chip')).toBeInTheDocument();
    expect(
      screen.getByTestId(`balance-card-${cell.locationId}`),
    ).toHaveAttribute('data-variant', 'pending');
  });

  it('renders rolled-back variant with error message in alert role only when variant=error', () => {
    render(
      <BalanceCard
        cell={cell}
        variant="rolled-back"
        errorMessage="Insufficient balance"
      />,
    );
    expect(screen.getByText('Insufficient balance')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders error variant with alert role', () => {
    render(
      <BalanceCard
        cell={cell}
        variant="error"
        errorMessage="HCM unavailable"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('HCM unavailable');
  });

  it('switches to stale variant when stale is true and variant is idle', () => {
    render(<BalanceCard cell={cell} stale />);
    expect(
      screen.getByTestId(`balance-card-${cell.locationId}`),
    ).toHaveAttribute('data-variant', 'stale');
  });

  it('shows in-flight badge when there is a pending request in store', () => {
    useUIStore.getState().addInFlight('req-x', 'pending');
    render(<BalanceCard cell={cell} />);
    expect(screen.getByText('1 in-flight')).toBeInTheDocument();
  });
});
