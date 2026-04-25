import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, waitFor, within } from '@storybook/test';
import { fixtureCells, fixtureRequests } from '@/mocks/fixtures';
import { handlers } from '@/mocks/handlers';
import { RequestCard } from './RequestCard';

const baseRequest = fixtureRequests[0];
const meta: Meta<typeof RequestCard> = {
  title: 'Requests/RequestCard',
  component: RequestCard,
  args: {
    request: baseRequest,
    managerId: 'mgr-001',
  },
  parameters: {
    msw: {
      handlers: [
        handlers.balanceSingleSuccess(fixtureCells.adaNYC),
        handlers.decisionApproveSuccess(),
      ],
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof meta>;

export const PendingHealthyBalance: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByTestId(`request-card-${baseRequest.requestId}`),
    ).toBeInTheDocument();
    await expect(
      canvas.getByTestId(`approve-${baseRequest.requestId}`),
    ).toBeEnabled();
  },
};

export const PendingInsufficientBalance: Story = {
  parameters: {
    msw: {
      handlers: [
        handlers.balanceSingleSuccess({ ...fixtureCells.adaNYC, balance: 0 }),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(async () =>
      expect(
        canvas.getByTestId(`approve-${baseRequest.requestId}`),
      ).toBeDisabled(),
    );
  },
};

export const ApproveSuccess: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(async () =>
      expect(
        canvas.getByTestId(`approve-${baseRequest.requestId}`),
      ).toBeEnabled(),
    );
    await userEvent.click(canvas.getByTestId(`approve-${baseRequest.requestId}`));
    await waitFor(
      async () =>
        expect(canvas.getByTestId('toast-confirmed')).toBeInTheDocument(),
      { timeout: 5_000 },
    );
  },
};

export const ApproveBlockedByPreCheck: Story = {
  parameters: {
    msw: {
      handlers: [
        handlers.balanceSingleSuccess({ ...fixtureCells.adaNYC, balance: 0 }),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(async () =>
      expect(
        canvas.getByTestId(`approve-${baseRequest.requestId}`),
      ).toBeDisabled(),
    );
  },
};

export const DenyFlow: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(async () =>
      expect(canvas.getByTestId(`deny-${baseRequest.requestId}`)).toBeEnabled(),
    );
    await userEvent.click(canvas.getByTestId(`deny-${baseRequest.requestId}`));
    await waitFor(
      async () =>
        expect(canvas.getByTestId('toast-confirmed')).toBeInTheDocument(),
      { timeout: 5_000 },
    );
  },
};

export const Approved: Story = {
  args: {
    request: {
      ...baseRequest,
      status: 'approved',
      decidedAt: new Date(Date.now() - 60_000).toISOString(),
    },
  },
};

export const Denied: Story = {
  args: {
    request: {
      ...baseRequest,
      status: 'denied',
      decidedAt: new Date(Date.now() - 60_000).toISOString(),
      decisionNote: 'Insufficient coverage during this period.',
    },
  },
};
