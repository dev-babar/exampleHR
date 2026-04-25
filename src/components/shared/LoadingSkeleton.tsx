import { cn } from '@/lib/util/cn';

interface Props {
  className?: string;
  rows?: number;
  label?: string;
}

export function LoadingSkeleton({ className, rows = 3, label = 'Loading...' }: Props) {
  return (
    <div
      className={cn('animate-pulse space-y-2', className)}
      role="status"
      aria-label={label}
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full rounded bg-neutral-200"
        />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}
