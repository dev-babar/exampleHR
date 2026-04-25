import type { Meta, StoryObj } from '@storybook/react';
import { useEffect } from 'react';
import { expect, within } from '@storybook/test';
import { useUIStore } from '@/lib/store/uiStore';
import { OptimisticToastQueue } from './OptimisticToast';

const meta: Meta<typeof OptimisticToastQueue> = {
  title: 'Shared/OptimisticToastQueue',
  component: OptimisticToastQueue,
};
export default meta;

type Story = StoryObj<typeof meta>;

const Pumper = ({
  notifications,
}: {
  notifications: Array<Parameters<ReturnType<typeof useUIStore.getState>['pushNotification']>[0]>;
}) => {
  useEffect(() => {
    const state = useUIStore.getState();
    notifications.forEach((n) => state.pushNotification(n));
  }, [notifications]);
  return <OptimisticToastQueue />;
};

export const Pending: Story = {
  render: () => (
    <Pumper
      notifications={[
        {
          kind: 'pending',
          message: 'Submitting 2 days for NYC...',
          requestId: 'req-1',
        },
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId('toast-pending')).toBeInTheDocument();
  },
};

export const Confirmed: Story = {
  render: () => (
    <Pumper
      notifications={[
        {
          kind: 'confirmed',
          message: 'Request confirmed. Balance: 10 days.',
          requestId: 'req-1',
        },
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByTestId('toast-confirmed'),
    ).toBeInTheDocument();
  },
};

export const RolledBack: Story = {
  render: () => (
    <Pumper
      notifications={[
        {
          kind: 'rolled-back',
          message: 'You do not have enough balance for this location.',
          requestId: 'req-1',
        },
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByTestId('toast-rolled-back'),
    ).toBeInTheDocument();
  },
};

export const SilentRolledBack: Story = {
  render: () => (
    <Pumper
      notifications={[
        {
          kind: 'silent-rolled-back',
          message:
            'Your request could not be verified. The balance has been refreshed.',
          requestId: 'req-1',
        },
      ]}
    />
  ),
};

export const Stack: Story = {
  render: () => (
    <Pumper
      notifications={[
        { kind: 'pending', message: 'Submitting NYC...', requestId: 'r1' },
        { kind: 'info', message: 'Awaiting confirmation...', requestId: 'r1' },
        { kind: 'confirmed', message: 'NYC: 10 days.', requestId: 'r1' },
      ]}
    />
  ),
};
