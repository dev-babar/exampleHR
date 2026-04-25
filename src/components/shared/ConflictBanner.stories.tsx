import type { Meta, StoryObj } from '@storybook/react';
import { useEffect } from 'react';
import { expect, userEvent, within } from '@storybook/test';
import { useUIStore } from '@/lib/store/uiStore';
import { handlers } from '@/mocks/handlers';
import { ConflictBanner } from './ConflictBanner';

const meta: Meta<typeof ConflictBanner> = {
  title: 'Shared/ConflictBanner',
  component: ConflictBanner,
  parameters: {
    msw: {
      handlers: [handlers.balanceSingleSuccess()],
    },
  },
};
export default meta;

type Story = StoryObj<typeof meta>;

const SeedConflict: React.FC<{
  delta?: number;
  inFlight?: string[];
}> = ({ delta = 3, inFlight = ['req-1'] }) => {
  useEffect(() => {
    useUIStore.getState().setConflict({
      employeeId: 'emp-001',
      locationId: 'NYC',
      locationName: 'New York City',
      previousBalance: 12,
      newBalance: 12 + delta,
      inFlightRequestIds: inFlight,
      detectedAt: Date.now(),
    });
  }, [delta, inFlight]);
  return <ConflictBanner />;
};

export const BalanceIncreased: Story = {
  render: () => <SeedConflict delta={3} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByTestId('conflict-banner'),
    ).toBeInTheDocument();
    await expect(
      canvas.getByTestId('conflict-keep'),
    ).toHaveTextContent(/keep/i);
    await expect(
      canvas.getByTestId('conflict-refresh'),
    ).toHaveTextContent(/refresh/i);
  },
};

export const BalanceDecreased: Story = {
  render: () => <SeedConflict delta={-2} />,
};

export const KeepDismissesBanner: Story = {
  render: () => <SeedConflict delta={3} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const keep = await canvas.findByTestId('conflict-keep');
    await userEvent.click(keep);
    await expect(canvas.queryByTestId('conflict-banner')).not.toBeInTheDocument();
  },
};

export const NoConflict: Story = {
  render: () => <ConflictBanner />,
  name: 'No conflict — renders nothing',
};
