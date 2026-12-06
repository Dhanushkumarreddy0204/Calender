import { useEffect, useRef, type CSSProperties, type MouseEvent } from 'react';
import { format, isSameMonth } from 'date-fns';
import type { CalendarEvent, Occurrence } from '../types';
import { dateKey, displayTime, layoutDay } from '../utils/calendar';

interface CalendarProps {
  days: Date[];
  index: Map<string, Occurrence[]>;
  selected: Date;
  now: Date;
  pick: (day: Date) => void;
  open: (event: CalendarEvent) => void;
  add: (day: Date, time?: string) => void;
  more: (day: Date) => void;
}

const hours = Array.from({ length: 24 }, (_, index) => index);
const gridMinutes = 1440;
const categoryName = (event: CalendarEvent) => event.category === 'Default' ? 'General' : event.category;

export function MonthView({ days, index, selected, now, pick, open, more }: CalendarProps) {
  return <div className="month-view">
    <div className="weekday-row">{days.slice(0, 7).map(day => <span key={dateKey(day)}>{format(day, 'EEE')}</span>)}</div>
    <div className="month-grid">
      {days.map(day => {
        const key = dateKey(day);
        const entries = index.get(key) ?? [];
        return <div key={key} className="month-cell" data-outside={!isSameMonth(day, selected)}
          data-selected={key === dateKey(selected)} onClick={() => pick(day)}>
          <button className="day-number" onClick={event => { event.stopPropagation(); pick(day); }}
            aria-label={format(day, 'EEEE, MMMM d, yyyy')} aria-current={key === dateKey(now) ? 'date' : undefined}
            aria-pressed={key === dateKey(selected)}>{format(day, 'd')}</button>
          {entries.slice(0, 2).map(entry => <button className="month-event" data-category={entry.event.category}
            title={displayTime(entry, key) + ' · ' + entry.event.title + ' · ' + categoryName(entry.event)}
            key={entry.key} onClick={event => { event.stopPropagation(); open(entry.event); }}>
            <span className="event-dot" /> <span>{entry.event.title}</span>
          </button>)}
          {entries.length > 2 && <button className="more-events" onClick={event => { event.stopPropagation(); more(day); }}>
            +{entries.length - 2} more
          </button>}
        </div>;
      })}
    </div>
  </div>;
}

export function Timeline({ days, index, now, pick, open, add }: CalendarProps) {
  const scroll = useRef<HTMLDivElement>(null);
  const zone = new Intl.DateTimeFormat(undefined, { timeZoneName: 'shortOffset' })
    .formatToParts(now).find(part => part.type === 'timeZoneName')?.value ?? 'Local';
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const firstDay = dateKey(days[0]);
  const width = days.length;

  useEffect(() => {
    if (!scroll.current) return;
    const body = scroll.current.querySelector<HTMLElement>('.timeline-body');
    if (body) scroll.current.scrollTop = body.offsetTop + body.offsetHeight / 3;
  }, [firstDay, width]);

  const addAt = (event: MouseEvent<HTMLButtonElement>, day: Date, hour: number) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const offset = event.detail ? Math.min(45, Math.max(0, Math.floor((event.clientY - bounds.top) / bounds.height * 4) * 15)) : 0;
    add(day, String(hour).padStart(2, '0') + ':' + String(offset).padStart(2, '0'));
  };

  return <div className="timeline-scroll" ref={scroll}>
    <div className="timeline" style={{ '--day-columns': width } as CSSProperties} data-week={width > 1}>
      <div className="timeline-top">
        <span className="zone" title={Intl.DateTimeFormat().resolvedOptions().timeZone}>{zone}</span>
        {days.map(day => <div className="timeline-date" key={dateKey(day)}>
          <button className="text-button" aria-current={dateKey(day) === dateKey(now) ? 'date' : undefined}
            onClick={() => pick(day)}>{format(day, 'EEE d')}</button>
        </div>)}
        <span className="zone">All day</span>
        {days.map(day => <div className="all-day-events" key={dateKey(day)}>
          {(index.get(dateKey(day)) ?? []).filter(entry => entry.event.allDay).map(entry => <button className="month-event" data-category={entry.event.category}
            key={entry.key} onClick={() => open(entry.event)}><span className="event-dot" /><span>{entry.event.title}</span></button>)}
        </div>)}
      </div>
      <div className="timeline-body">
        <div className="hour-labels" aria-hidden="true">{hours.map(hour => <span key={hour}>{hour === 0 ? '12 AM' : hour < 12 ? hour + ' AM' : hour === 12 ? '12 PM' : hour - 12 + ' PM'}</span>)}</div>
        {days.map(day => {
          const key = dateKey(day);
          return <div className="timeline-column" key={key}>
            {hours.map(hour => <button className="time-slot" key={hour}
              aria-label={'Add event at ' + String(hour).padStart(2, '0') + ':00 on ' + format(day, 'MMM d')}
              onClick={event => addAt(event, day, hour)} />)}
            {layoutDay(index.get(key) ?? [], key).map(({ entry, start, end, lane, columns }) =>
              <button className="timeline-event" key={entry.key} data-category={entry.event.category}
                aria-label={entry.event.title + ', ' + displayTime(entry, key) + ', ' + categoryName(entry.event)}
                style={{ top: start / gridMinutes * 100 + '%', height: (end - start) / gridMinutes * 100 + '%',
                  left: lane / columns * 100 + '%', width: 100 / columns + '%' }}
                onClick={() => open(entry.event)}>
                <span>{entry.event.title}</span><small>{displayTime(entry, key)}</small>
              </button>
            )}
            {key === dateKey(now) && <span className="current-time" aria-hidden="true" style={{ top: currentMinute / gridMinutes * 100 + '%' }} />}
          </div>;
        })}
      </div>
    </div>
  </div>;
}

