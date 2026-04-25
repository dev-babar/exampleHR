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
  activeConflict: BalanceConflict | null;
  confirmModal: ConfirmModalState | null;
  lastSuccessfulPoll: number | null;

  addInFlight: (id: string, phase?: RequestPhase) => void;
  setRequestPhase: (id: string, phase: RequestPhase) => void;
  removeInFlight: (id: string) => void;
  isInFlight: (id: string) => boolean;

  pushNotification: (n: Omit<Notification, 'id' | 'createdAt'> & { id?: string }) => string;
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;

  setConflict: (c: BalanceConflict | null) => void;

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

  setConflict: (c) => set({ activeConflict: c }),

  openConfirmModal: (state) => set({ confirmModal: state }),
  closeConfirmModal: () => set({ confirmModal: null }),

  markPollSuccess: (at = Date.now()) => set({ lastSuccessfulPoll: at }),
}));

export const STALENESS_THRESHOLD_MS = 120_000;
