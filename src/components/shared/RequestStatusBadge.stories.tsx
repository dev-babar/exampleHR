import type { Meta, StoryObj } from '@storybook/react';
import { RequestStatusBadge } from './RequestStatusBadge';

const meta: Meta<typeof RequestStatusBadge> = {
  title: 'Shared/RequestStatusBadge',
  component: RequestStatusBadge,
  argTypes: {
    status: {
      control: 'select',
      options: ['pending', 'approved', 'denied', 'pending-confirm'],
    },
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

export const Pending: Story = { args: { status: 'pending' } };
export const Approved: Story = { args: { status: 'approved' } };
export const Denied: Story = { args: { status: 'denied' } };
export const AwaitingHCM: Story = { args: { status: 'pending-confirm' } };
