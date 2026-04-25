'use client';

import { useEffect } from 'react';
import { cn } from '@/lib/util/cn';
import {
  useUIStore,
  type Notification,
  type NotificationKind,
} from '@/lib/store/uiStore';

const variants: Record<NotificationKind, string> = {
  pending: 'bg-blue-50 text-blue-900 ring-blue-200',
  confirmed: 'bg-emerald-50 text-emerald-900 ring-emerald-200',
  'rolled-back': 'bg-rose-50 text-rose-900 ring-rose-200',
  'silent-rolled-back': 'bg-amber-50 text-amber-900 ring-amber-200',
  stale: 'bg-amber-50 text-amber-900 ring-amber-200',
  info: 'bg-neutral-50 text-neutral-900 ring-neutral-200',
  error: 'bg-rose-100 text-rose-900 ring-rose-300',
};

const labels: Record<NotificationKind, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  'rolled-back': 'Rolled back',
  'silent-rolled-back': 'Could not verify',
  stale: 'Stale',
  info: 'Info',
  error: 'Error',
};

function NotificationItem({ notification }: { notification: Notification }) {
  const dismiss = useUIStore((s) => s.dismissNotification);

  useEffect(() => {
    if (!notification.ttlMs) return;
    const id = setTimeout(() => dismiss(notification.id), notification.ttlMs);
    return () => clearTimeout(id);
  }, [notification.id, notification.ttlMs, dismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-start justify-between gap-3 rounded-md px-3 py-2 text-sm shadow-sm ring-1 ring-inset',
        variants[notification.kind],
      )}
      data-testid={`toast-${notification.kind}`}
    >
      <div>
        <div className="text-xs font-semibold uppercase tracking-wide">
          {labels[notification.kind]}
        </div>
        <div className="mt-0.5 text-sm">{notification.message}</div>
        {notification.requestId ? (
          <div className="mt-1 text-[10px] text-current/60">
            id: {notification.requestId}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => dismiss(notification.id)}
        className="rounded-md px-2 text-xs font-medium text-current/70 hover:bg-black/5"
        aria-label="Dismiss notification"
      >
        ✕
      </button>
    </div>
  );
}

export function OptimisticToastQueue() {
  const notifications = useUIStore((s) => s.notifications);
  if (notifications.length === 0) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2"
      aria-label="Notifications"
    >
      {notifications.map((n) => (
        <div key={n.id} className="pointer-events-auto">
          <NotificationItem notification={n} />
        </div>
      ))}
    </div>
  );
}

export { NotificationItem as OptimisticToast };
