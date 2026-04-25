import type { Meta, StoryObj } from '@storybook/react';
import { expect, within } from '@storybook/test';
import { fixtureCorpus } from '@/mocks/fixtures';
import { BalanceGrid } from './BalanceGrid';

const meta: Meta<typeof BalanceGrid> = {
  title: 'Balance/BalanceGrid',
  component: BalanceGrid,
  args: {
    rows: fixtureCorpus.rows,
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('balance-grid')).toBeInTheDocument();
    await expect(canvas.getByTestId('balance-card-NYC')).toBeInTheDocument();
    await expect(canvas.getByTestId('balance-card-LON')).toBeInTheDocument();
    await expect(canvas.getByTestId('balance-card-SFO')).toBeInTheDocument();
  },
};

export const SelectedNYC: Story = {
  args: { selectedLocationId: 'NYC' },
};

export const Empty: Story = {
  args: { rows: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('balance-grid-empty')).toBeInTheDocument();
  },
};

export const PendingOnNYC: Story = {
  args: {
    rows: fixtureCorpus.rows,
    variantFor: (cell: { locationId: string }) =>
      cell.locationId === 'NYC' ? 'pending' : 'idle',
  },
};
