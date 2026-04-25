'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/util/cn';
import { STALENESS_THRESHOLD_MS } from '@/lib/store/uiStore';

interface Props {
  lastSuccessfulPoll: number | null;
  thresholdMs?: number;
  className?: string;
}

function formatAgo(ms: number): string {
  if (ms < 60_000) return `${Math.floor(ms / 1000)}s ago`;
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  return `${Math.floor(ms / 3_600_000)}h ago`;
}

export function StalenessBadge({
  lastSuccessfulPoll,
  thresholdMs = STALENESS_THRESHOLD_MS,
  className,
}: Props) {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);

  if (lastSuccessfulPoll === null) return null;
  const age = now - lastSuccessfulPoll;
  if (age < thresholdMs) return null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800',
        className,
      )}
      role="status"
      data-testid="staleness-badge"
    >
      <span aria-hidden="true">●</span>
      Data may be outdated · last refresh {formatAgo(age)}
    </span>
  );
}
