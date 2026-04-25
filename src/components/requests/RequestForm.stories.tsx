import type { Meta, StoryObj } from '@storybook/react';
import { useEffect } from 'react';
import { expect, userEvent, waitFor, within } from '@storybook/test';
import { fixtureCorpus } from '@/mocks/fixtures';
import { handlers } from '@/mocks/handlers';
import { useUIStore } from '@/lib/store/uiStore';
import { RequestForm } from './RequestForm';

const baseArgs = {
  employeeId: 'emp-001',
  employeeName: 'Ada Lovelace',
  managerId: 'mgr-001',
  rows: fixtureCorpus.rows,
};

const meta: Meta<typeof RequestForm> = {
  title: 'Requests/RequestForm',
  component: RequestForm,
  args: baseArgs,
};
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  parameters: {
    msw: { handlers: [handlers.balanceSubmitSuccess(2)] },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('request-form')).toBeInTheDocument();
    await expect(canvas.getByTestId('balance-preview')).toBeInTheDocument();
  },
};

export const InsufficientBalanceLocally: Story = {
  args: { ...baseArgs, defaultLocationId: 'LON' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const days = canvas.getByTestId('days-input') as HTMLInputElement;
    await userEvent.clear(days);
    await userEvent.type(days, '99');
    await expect(canvas.getByTestId('submit-request')).toBeDisabled();
  },
};

export const ServerConflict: Story = {
  parameters: {
    msw: { handlers: [handlers.balanceSubmitConflict()] },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('submit-request'));
    await waitFor(
      async () =>
        expect(canvas.getByTestId('toast-rolled-back')).toBeInTheDocument(),
      { timeout: 4_000 },
    );
  },
};

export const SilentFailure: Story = {
  parameters: {
    msw: {
      handlers: [
        handlers.balanceSubmitSilentFailure(),
        handlers.balanceSingleSuccess(),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('submit-request'));
    await waitFor(
      async () =>
        expect(
          canvas.getByTestId('toast-silent-rolled-back'),
        ).toBeInTheDocument(),
      { timeout: 4_000 },
    );
  },
};

const SeedConflict: React.FC = () => {
  useEffect(() => {
    useUIStore.getState().setConflict({
      employeeId: 'emp-001',
      locationId: 'NYC',
      locationName: 'New York City',
      previousBalance: 12,
      newBalance: 15,
      inFlightRequestIds: ['req-1'],
      detectedAt: Date.now(),
    });
  }, []);
  return null;
};

export const ConflictLocked: Story = {
  args: { ...baseArgs, defaultLocationId: 'NYC' },
  decorators: [
    (Story) => (
      <>
        <SeedConflict />
        <Story />
      </>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByTestId('form-conflict-locked'),
    ).toBeInTheDocument();
    await expect(canvas.getByTestId('submit-request')).toBeDisabled();
  },
};
