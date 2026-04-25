import type { Meta, StoryObj } from '@storybook/react';
import { expect, within } from '@storybook/test';
import { fixtureCells } from '@/mocks/fixtures';
import { BalanceCard } from './BalanceCard';

const meta: Meta<typeof BalanceCard> = {
  title: 'Balance/BalanceCard',
  component: BalanceCard,
  args: {
    cell: fixtureCells.adaNYC,
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

export const Idle: Story = {
  args: { variant: 'idle' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByTestId('balance-card-NYC'),
    ).toHaveAttribute('data-variant', 'idle');
    await expect(canvas.queryByTestId('pending-chip')).not.toBeInTheDocument();
  },
};

export const Pending: Story = {
  args: { variant: 'pending', cell: { ...fixtureCells.adaNYC, balance: 10 } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByTestId('balance-card-NYC'),
    ).toHaveAttribute('data-variant', 'pending');
    await expect(canvas.getByTestId('pending-chip')).toBeInTheDocument();
  },
};

export const RolledBack: Story = {
  args: {
    variant: 'rolled-back',
    errorMessage: 'You do not have enough balance for this location.',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByTestId('balance-card-NYC'),
    ).toHaveAttribute('data-variant', 'rolled-back');
  },
};

export const SilentRolledBack: Story = {
  args: {
    variant: 'silent-rolled-back',
    errorMessage:
      'Your request could not be verified. The balance has been refreshed.',
  },
};

export const Stale: Story = {
  args: { variant: 'idle', stale: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByTestId('balance-card-NYC'),
    ).toHaveAttribute('data-variant', 'stale');
  },
};

export const Error: Story = {
  args: {
    variant: 'error',
    errorMessage: 'HCM is temporarily unavailable.',
  },
};

export const ZeroBalance: Story = {
  args: { cell: fixtureCells.adaTYO, variant: 'idle' },
};

export const Selected: Story = {
  args: { selected: true, variant: 'idle' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('balance-card-NYC')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  },
};
