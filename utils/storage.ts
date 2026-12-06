import { useSyncExternalStore } from 'react';
import { addMonths } from 'date-fns';
import { dateKey, validateEvent } from './calendar';
import type { CalendarEvent, Theme } from '../types';

const key = 'calendar-notify.v1';
interface CalendarState {
  version: 1;
  events: CalendarEvent[];
  theme: Theme;
  delivered: Record<string, number>;
  storageError?: boolean;
}

const today = new Date();
const initial: CalendarState = {
  version: 1,
  theme: 'light',
  delivered: {},
  events: [
    { id: 'demo-meeting', title: 'Team planning', date: dateKey(today), time: '10:00', endTime: '11:00', category: 'Work' },
    { id: 'demo-appointment', title: 'Coffee with a friend', date: dateKey(today), time: '14:00', category: 'Personal' },
    { id: 'demo-deadline', title: 'Project deadline', date: dateKey(addMonths(today, 1)), time: '17:00', category: 'Urgent' },
  ],
};

let lastStored: string | null | undefined;
let lastRead: CalendarState | undefined;

function read(): CalendarState | undefined {
  const item = window.localStorage.getItem(key);
  if (item === lastStored) return lastRead;
  if (!item) { lastStored = item; lastRead = undefined; return; }
  const data = JSON.parse(item);
  if (data?.version !== 1 || !Array.isArray(data.events)) throw new Error('Invalid calendar data');
  const events = data.events.filter((event: CalendarEvent) => event && typeof event.id === 'string' && !validateEvent(event));
  const snapshot: CalendarState = {
    version: 1, events, theme: data.theme === 'dark' ? 'dark' : 'light',
    delivered: Object.fromEntries(Object.entries(data.delivered ?? {}).filter(([, timestamp]) => Number.isFinite(timestamp))) as Record<string, number>,
  };
  lastStored = item;
  lastRead = snapshot;
  return snapshot;
}

function save(state: CalendarState) {
  try {
    const serialized = JSON.stringify(state);
    window.localStorage.setItem(key, serialized);
    lastStored = serialized;
    lastRead = state;
    return state;
  } catch {
    return { ...state, storageError: true };
  }
}

let state: CalendarState;
try {
  state = read() ?? save(initial);
} catch {
  state = { ...initial, events: [], storageError: true };
}

const subscriptions = new Set<() => void>();
const subscribe = (callback: () => void) => {
  subscriptions.add(callback);
  return () => { subscriptions.delete(callback); };
};
const snapshot = () => state;
const publish = (next: CalendarState) => {
  state = next;
  subscriptions.forEach(callback => callback());
};

window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return;
  try {
    publish(read() ?? { ...initial, events: [] });
  } catch {
    publish({ ...state, storageError: true });
  }
});

export function updateCalendar(update: (current: CalendarState) => CalendarState) {
  let current = state;
  if (!current.storageError) {
    try { current = read() ?? state; } catch { current = { ...state, storageError: true }; }
  }
  const next = update(current);
  if (next === current) return;
  const { storageError: _storageError, ...persisted } = next;
  // Keep invalid or inaccessible stored data intact while retaining edits in memory.
  publish(current.storageError ? { ...persisted, storageError: true } : save(persisted));
}

export function useCalendarState() {
  return useSyncExternalStore(subscribe, snapshot);
}

