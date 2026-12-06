import { format } from 'date-fns';
import type { CalendarEvent, Occurrence } from '../types';
import { dateKey, displayTime, timeLabel } from '../utils/calendar';

export interface AgendaProps {
  days: Date[];
  index: Map<string, Occurrence[]>;
  open: (event: CalendarEvent) => void;
  add?: (day: Date) => void;
  compact?: boolean;
  filtered: boolean;
}

export default function EventListView({ days, index, open, add, compact, filtered }: AgendaProps) {
  const groups = days.map(day => ({ day, date: dateKey(day), events: index.get(dateKey(day)) ?? [] }));
  const shown = groups.filter(group => group.events.length);
  if (!shown.length) return (
    <div className="empty-state">
      <p>{filtered ? 'No matching events' : 'No events scheduled'}</p>
      {!filtered && add && <button className="text-button" onClick={() => add(days[0])}>Add an event</button>}
    </div>
  );

  return <div className={compact ? 'agenda compact' : 'agenda'}>
    {shown.map(({ day, date, events }) => <section className="agenda-group" key={date}>
      {!compact && <h3>{format(day, 'EEEE, MMM d')}</h3>}
      {events.map(entry => <button className="agenda-event" data-category={entry.event.category} onClick={() => open(entry.event)} key={entry.key}>
        <span className="agenda-event-title">{entry.event.title}</span>
        <span className="agenda-event-detail">{displayTime(entry, date)}
          {entry.event.endTime && entry.date === date && ' – ' + timeLabel(entry.event.endTime)}
          <span aria-hidden="true"> · </span>{entry.event.category === 'Default' ? 'General' : entry.event.category}
          {entry.event.recurrence && ' · Repeats'}</span>
        {!compact && entry.event.description && <span className="agenda-description">{entry.event.description}</span>}
      </button>)}
    </section>)}
  </div>;
}
