import type { Meta, StoryObj } from '@storybook/react';
import { BalancePreview } from './BalancePreview';

const meta: Meta<typeof BalancePreview> = {
  title: 'Requests/BalancePreview',
  component: BalancePreview,
};
export default meta;

type Story = StoryObj<typeof meta>;

export const Sufficient: Story = { args: { current: 12, requested: 2 } };
export const ExactlyZero: Story = { args: { current: 2, requested: 2 } };
export const Insufficient: Story = { args: { current: 1, requested: 4 } };
