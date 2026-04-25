import { cn } from '@/lib/util/cn';
import type { RequestStatus } from '@/lib/hcm/types';

const styles: Record<RequestStatus | 'pending-confirm', string> = {
  pending: 'bg-blue-50 text-blue-700 ring-blue-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  denied: 'bg-neutral-100 text-neutral-700 ring-neutral-300',
  'pending-confirm': 'bg-amber-50 text-amber-700 ring-amber-200',
};

const labels: Record<RequestStatus | 'pending-confirm', string> = {
  pending: 'Pending',
  approved: 'Approved',
  denied: 'Denied',
  'pending-confirm': 'Awaiting HCM',
};

interface Props {
  status: RequestStatus | 'pending-confirm';
  className?: string;
}

export function RequestStatusBadge({ status, className }: Props) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        styles[status],
        className,
      )}
      data-testid={`request-status-${status}`}
    >
      {labels[status]}
    </span>
  );
}
