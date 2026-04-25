import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BalanceGrid } from './BalanceGrid';
import { fixtureCells } from '@/mocks/fixtures';

describe('BalanceGrid', () => {
  it('renders empty state when no rows', () => {
    render(<BalanceGrid rows={[]} />);
    expect(screen.getByTestId('balance-grid-empty')).toBeInTheDocument();
  });

  it('renders one BalanceCard per row and applies variantFor', () => {
    const rows = [fixtureCells.adaNYC, fixtureCells.adaLON];
    render(
      <BalanceGrid
        rows={rows}
        variantFor={(c) =>
          c.locationId === fixtureCells.adaNYC.locationId ? 'pending' : 'idle'
        }
      />,
    );

    expect(
      screen.getByTestId(`balance-card-${fixtureCells.adaNYC.locationId}`),
    ).toHaveAttribute('data-variant', 'pending');
    expect(
      screen.getByTestId(`balance-card-${fixtureCells.adaLON.locationId}`),
    ).toHaveAttribute('data-variant', 'idle');
  });
});
