import type { Meta, StoryObj } from '@storybook/react';
import { StalenessBadge } from './StalenessBadge';

const meta: Meta<typeof StalenessBadge> = {
  title: 'Shared/StalenessBadge',
  component: StalenessBadge,
};
export default meta;

type Story = StoryObj<typeof meta>;

export const Fresh: Story = {
  args: { lastSuccessfulPoll: Date.now() - 10_000 },
  name: 'Fresh — does not render',
};

export const Stale: Story = {
  args: { lastSuccessfulPoll: Date.now() - 3 * 60_000 },
  name: 'Stale (>2 min)',
};

export const VeryStale: Story = {
  args: { lastSuccessfulPoll: Date.now() - 30 * 60_000 },
  name: 'Very stale (30 min)',
};

export const NeverPolled: Story = {
  args: { lastSuccessfulPoll: null },
  name: 'Never polled — does not render',
};
