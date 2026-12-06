import { useEffect, useState } from 'react';
import { addHours } from 'date-fns';
import type { CalendarEvent, Occurrence } from '../types';
import { occurrences } from './calendar';
import { updateCalendar } from './storage';

export function useReminders(events: CalendarEvent[]) {
  const [alerts, setAlerts] = useState<Occurrence[]>([]);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'hidden') return;
      const now = new Date();
      const pending = occurrences(events.filter(event => event.reminder), now, addHours(now, 1)).filter(entry => {
        const starts = new Date(entry.date + 'T' + entry.event.time).getTime();
        return starts > +now && starts - entry.event.reminder! * 60000 <= +now;
      });
      if (!pending.length) return;
      let ready: Occurrence[] = [];
      updateCalendar(state => {
        const delivered = Object.fromEntries(Object.entries(state.delivered).filter(([, at]) => +now - at < 172800000));
        ready = pending.filter(entry => delivered[entry.key] == null);
        if (!ready.length) return state;
        for (const entry of ready) delivered[entry.key] = +now;
        return { ...state, delivered };
      });
      if (ready.length) setAlerts(current => [...current, ...ready]);
    };
    const interval = window.setInterval(check, 15000);
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [events]);

  return {
    alerts: alerts.filter(entry => events.some(event => event.id === entry.event.id && event.reminder &&
      event.date === entry.event.date && event.time === entry.event.time)),
    dismiss: (key: string) => setAlerts(current => current.filter(entry => entry.key !== key)),
  };
}
