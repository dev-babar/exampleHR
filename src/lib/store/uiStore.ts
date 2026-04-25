import { create } from 'zustand';

export type NotificationKind =
  | 'pending'
  | 'rolled-back'
  | 'silent-rolled-back'
  | 'confirmed'
  | 'stale'
  | 'info'
  | 'error';

export interface Notification {
  id: string;
  kind: NotificationKind;
  message: string;
  requestId?: string;
  createdAt: number;
  ttlMs?: number;
}

export interface BalanceConflict {
  employeeId: string;
  locationId: string;
  locationName: string;
  previousBalance: number;
  newBalance: number;
  inFlightRequestIds: string[];
  detectedAt: number;
}

export interface ConfirmModalState {
  id: string;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel?: () => void;
}

export type RequestPhase = 'pending' | 'confirming' | 'confirmed' | 'rolled-back';

export interface UIStore {
  inFlightIds: Set<string>;
  requestPhase: Record<string, RequestPhase>;
  notifications: Notification[];
  /**
   * Head of the conflict queue — the conflict the UI is currently showing.
   * Additional conflicts raised while one is active are queued in
   * {@link UIStore.conflictQueue} and surface one at a time as the user
   * dismisses each banner.
   */
  activeConflict: BalanceConflict | null;
  conflictQueue: BalanceConflict[];
  confirmModal: ConfirmModalState | null;
  lastSuccessfulPoll: number | null;

  addInFlight: (id: string, phase?: RequestPhase) => void;
  setRequestPhase: (id: string, phase: RequestPhase) => void;
  removeInFlight: (id: string) => void;
  isInFlight: (id: string) => boolean;

  pushNotification: (n: Omit<Notification, 'id' | 'createdAt'> & { id?: string }) => string;
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;

  /**
   * Legacy setter — replaces the head and clears the queue. Used by stories
   * and tests that want a single deterministic conflict.
   */
  setConflict: (c: BalanceConflict | null) => void;
  /**
   * Raise a new conflict. If nothing is active yet it becomes the head;
   * otherwise it is appended to the queue (deduped by employee+location so
   * repeated diffs in subsequent polls don't pile up).
   */
  enqueueConflict: (c: BalanceConflict) => void;
  /**
   * Acknowledge the active conflict and advance to the next queued one (or
   * clear if the queue is empty).
   */
  dismissConflict: () => void;

  openConfirmModal: (state: ConfirmModalState) => void;
  closeConfirmModal: () => void;

  markPollSuccess: (at?: number) => void;
}

let notificationCounter = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now()}-${++notificationCounter}`;

export const useUIStore = create<UIStore>((set, get) => ({
  inFlightIds: new Set<string>(),
  requestPhase: {},
  notifications: [],
  activeConflict: null,
  conflictQueue: [],
  confirmModal: null,
  lastSuccessfulPoll: null,

  addInFlight: (id, phase = 'pending') =>
    set((s) => {
      const next = new Set(s.inFlightIds);
      next.add(id);
      return {
        inFlightIds: next,
        requestPhase: { ...s.requestPhase, [id]: phase },
      };
    }),

  setRequestPhase: (id, phase) =>
    set((s) => ({ requestPhase: { ...s.requestPhase, [id]: phase } })),

  removeInFlight: (id) =>
    set((s) => {
      const next = new Set(s.inFlightIds);
      next.delete(id);
      const { [id]: _omit, ...restPhase } = s.requestPhase;
      void _omit;
      return { inFlightIds: next, requestPhase: restPhase };
    }),

  isInFlight: (id) => get().inFlightIds.has(id),

  pushNotification: (n) => {
    const id = n.id ?? nextId('notif');
    set((s) => ({
      notifications: [
        ...s.notifications,
        { ...n, id, createdAt: Date.now() },
      ],
    }));
    return id;
  },

  dismissNotification: (id) =>
    set((s) => ({
      notifications: s.notifications.filter((n) => n.id !== id),
    })),

  clearNotifications: () => set({ notifications: [] }),

  setConflict: (c) => set({ activeConflict: c, conflictQueue: [] }),

  enqueueConflict: (c) =>
    set((s) => {
      const sameKey = (a: BalanceConflict, b: BalanceConflict) =>
        a.employeeId === b.employeeId && a.locationId === b.locationId;
      if (!s.activeConflict) {
        return { activeConflict: c };
      }
      if (sameKey(s.activeConflict, c)) {
        return { activeConflict: c };
      }
      const idx = s.conflictQueue.findIndex((q) => sameKey(q, c));
      if (idx >= 0) {
        const next = [...s.conflictQueue];
        next[idx] = c;
        return { conflictQueue: next };
      }
      return { conflictQueue: [...s.conflictQueue, c] };
    }),

  dismissConflict: () =>
    set((s) => {
      if (s.conflictQueue.length === 0) {
        return { activeConflict: null };
      }
      const [head, ...rest] = s.conflictQueue;
      return { activeConflict: head, conflictQueue: rest };
    }),

  openConfirmModal: (state) => set({ confirmModal: state }),
  closeConfirmModal: () => set({ confirmModal: null }),

  markPollSuccess: (at = Date.now()) => set({ lastSuccessfulPoll: at }),
}));

export const STALENESS_THRESHOLD_MS = 120_000;
