import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, waitFor, within } from '@storybook/test';
import { fixtureCells, fixtureRequests } from '@/mocks/fixtures';
import { handlers } from '@/mocks/handlers';
import { RequestCard } from './RequestCard';

const baseRequest = fixtureRequests[0];
const expectedHeldCell = {
  ...fixtureCells.adaNYC,
  balance: baseRequest.balanceAtRequest - baseRequest.days,
};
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
        handlers.balanceSingleSuccess(expectedHeldCell),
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
    // Approve button starts disabled while the live cell is still loading;
    // wait for the MSW handler to settle before asserting enablement.
    await waitFor(async () =>
      expect(
        canvas.getByTestId(`approve-${baseRequest.requestId}`),
      ).toBeEnabled(),
    );
  },
};

export const PendingExactReservation: Story = {
  // Worst-case healthy reservation: employee held 100% of their balance.
  // Live cell is 0 but the reservation is still honored — approve must stay
  // enabled (this is exactly the bug we used to ship).
  args: {
    request: { ...baseRequest, days: 7, balanceAtRequest: 7 },
  },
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
      expect(canvas.getByTestId(`approve-${baseRequest.requestId}`)).toBeEnabled(),
    );
    await expect(
      canvas.queryByTestId(`reservation-broken-${baseRequest.requestId}`),
    ).not.toBeInTheDocument();
  },
};

export const PendingReservationBroken: Story = {
  // External drift pulled the cell below zero while the request was held.
  // Approve is blocked and a broken-reservation alert is rendered.
  parameters: {
    msw: {
      handlers: [
        handlers.balanceSingleSuccess({ ...fixtureCells.adaNYC, balance: -1 }),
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
    await expect(
      canvas.getByTestId(`reservation-broken-${baseRequest.requestId}`),
    ).toBeInTheDocument();
  },
};

export const PendingDrift: Story = {
  // Anniversary bonus arrived after submit: live cell is above the held value,
  // approval is still safe but we surface a drift notice.
  parameters: {
    msw: {
      handlers: [
        handlers.balanceSingleSuccess({ ...fixtureCells.adaNYC, balance: 17 }),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(async () =>
      expect(
        canvas.getByTestId(`reservation-drift-${baseRequest.requestId}`),
      ).toBeInTheDocument(),
    );
    await expect(
      canvas.getByTestId(`approve-${baseRequest.requestId}`),
    ).toBeEnabled();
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
