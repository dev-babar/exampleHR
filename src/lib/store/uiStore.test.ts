import { beforeEach, describe, expect, it } from 'vitest';
import { useUIStore } from './uiStore';

const initial = useUIStore.getState();

beforeEach(() => {
  useUIStore.setState({
    inFlightIds: new Set(),
    requestPhase: {},
    notifications: [],
    activeConflict: null,
    confirmModal: null,
    lastSuccessfulPoll: null,
  });
  // Re-bind action handlers in case a test replaced them.
  useUIStore.setState((s) => ({ ...initial, ...s }));
});

describe('UIStore — in-flight + phase', () => {
  it('addInFlight registers id and default phase', () => {
    useUIStore.getState().addInFlight('req-1');
    const s = useUIStore.getState();
    expect(s.inFlightIds.has('req-1')).toBe(true);
    expect(s.requestPhase['req-1']).toBe('pending');
    expect(s.isInFlight('req-1')).toBe(true);
  });

  it('setRequestPhase transitions through the optimistic lifecycle', () => {
    const s = useUIStore.getState();
    s.addInFlight('req-1');
    s.setRequestPhase('req-1', 'confirming');
    expect(useUIStore.getState().requestPhase['req-1']).toBe('confirming');
    s.setRequestPhase('req-1', 'confirmed');
    expect(useUIStore.getState().requestPhase['req-1']).toBe('confirmed');
  });

  it('removeInFlight clears id and phase', () => {
    const s = useUIStore.getState();
    s.addInFlight('req-1');
    s.removeInFlight('req-1');
    const after = useUIStore.getState();
    expect(after.inFlightIds.has('req-1')).toBe(false);
    expect(after.requestPhase['req-1']).toBeUndefined();
  });
});

describe('UIStore — notifications', () => {
  it('pushNotification returns an id and appends to the queue', () => {
    const id = useUIStore
      .getState()
      .pushNotification({ kind: 'pending', message: 'queued' });
    const list = useUIStore.getState().notifications;
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(id);
    expect(list[0].kind).toBe('pending');
  });

  it('dismissNotification removes by id', () => {
    const id = useUIStore
      .getState()
      .pushNotification({ kind: 'info', message: 'hi' });
    useUIStore.getState().dismissNotification(id);
    expect(useUIStore.getState().notifications).toHaveLength(0);
  });

  it('clearNotifications wipes the queue', () => {
    useUIStore.getState().pushNotification({ kind: 'info', message: 'a' });
    useUIStore.getState().pushNotification({ kind: 'info', message: 'b' });
    useUIStore.getState().clearNotifications();
    expect(useUIStore.getState().notifications).toEqual([]);
  });
});

describe('UIStore — conflicts and modals', () => {
  it('setConflict toggles activeConflict on and off', () => {
    useUIStore.getState().setConflict({
      employeeId: 'e',
      locationId: 'NYC',
      locationName: 'NYC',
      previousBalance: 4,
      newBalance: 7,
      inFlightRequestIds: ['req-1'],
      detectedAt: 1,
    });
    expect(useUIStore.getState().activeConflict?.locationId).toBe('NYC');
    useUIStore.getState().setConflict(null);
    expect(useUIStore.getState().activeConflict).toBeNull();
  });

  it('openConfirmModal / closeConfirmModal works', () => {
    useUIStore.getState().openConfirmModal({
      id: 'm1',
      title: 't',
      body: 'b',
      confirmLabel: 'OK',
      onConfirm: () => undefined,
    });
    expect(useUIStore.getState().confirmModal?.id).toBe('m1');
    useUIStore.getState().closeConfirmModal();
    expect(useUIStore.getState().confirmModal).toBeNull();
  });
});

describe('UIStore — staleness tracking', () => {
  it('markPollSuccess records the timestamp', () => {
    useUIStore.getState().markPollSuccess(42);
    expect(useUIStore.getState().lastSuccessfulPoll).toBe(42);
  });
});
