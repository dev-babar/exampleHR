import { cn } from '@/lib/util/cn';

interface Props {
  current: number;
  requested: number;
  className?: string;
}

export function BalancePreview({ current, requested, className }: Props) {
  const projected = current - requested;
  const insufficient = projected < 0;
  return (
    <div
      className={cn(
        'flex items-center justify-between rounded-md border px-3 py-2 text-sm',
        insufficient
          ? 'border-rose-300 bg-rose-50 text-rose-900'
          : 'border-neutral-200 bg-neutral-50 text-neutral-700',
        className,
      )}
      data-testid="balance-preview"
    >
      <span>Projected balance</span>
      <span
        className={cn(
          'tabular-nums font-semibold',
          insufficient && 'text-rose-700',
        )}
      >
        {current} − {requested} = {projected}
      </span>
    </div>
  );
}
