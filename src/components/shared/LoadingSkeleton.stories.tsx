import type { Meta, StoryObj } from '@storybook/react';
import { LoadingSkeleton } from './LoadingSkeleton';

const meta: Meta<typeof LoadingSkeleton> = {
  title: 'Shared/LoadingSkeleton',
  component: LoadingSkeleton,
};
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { rows: 3 } };
export const ManyRows: Story = { args: { rows: 6 } };
