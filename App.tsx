import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { addDays, addMonths, addWeeks, eachDayOfInterval, format } from 'date-fns';
import { MonthView, Timeline } from './components/Calendar';
import EventListView from './components/EventListView';
import { Icons } from './components/Icons';
import { categories } from './types';
import type { CalendarEvent, Category, View } from './types';
import { dateKey, displayRange, indexOccurrences, localDate, rangeLabel, timeLabel, validDate } from './utils/calendar';
import { updateCalendar, useCalendarState } from './utils/storage';
import { useReminders } from './utils/useReminders';
import './index.css';

const EventModal = lazy(() => import('./components/EventModal'));
const views: View[] = ['Month', 'Week', 'Day', 'Agenda'];
const categoryLabel = (category: Category) => category === 'Default' ? 'General' : category;

interface Editor {
  event?: CalendarEvent;
  date: string;
  time: string;
}

export default function App() {
  const { events, theme, storageError } = useCalendarState();
  const [selected, setSelected] = useState(() => new Date());
  const [now, setNow] = useState(() => new Date());
  const [view, setView] = useState<View>(() => matchMedia('(max-width: 700px)').matches ? 'Agenda' : 'Month');
  const [category, setCategory] = useState<Category | ''>('');
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notice, setNotice] = useState('');
  const [deleted, setDeleted] = useState<CalendarEvent | null>(null);
  const { alerts, dismiss } = useReminders(events);
  const fileInput = useRef<HTMLInputElement>(null);
  const agendaHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const interval = window.setInterval(tick, 30000);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', tick); };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101716' : '#f6f7f2');
  }, [theme]);

  const activeQuery = query.trim().toLocaleLowerCase();
  const filtered = Boolean(activeQuery || category);
  const matching = useMemo(() => events.filter(event => (!category || event.category === category) &&
    (!activeQuery || (event.title + '\n' + (event.description ?? '') + '\n' + categoryLabel(event.category)).toLocaleLowerCase().includes(activeQuery))),
  [events, category, activeQuery]);

  const days = useMemo(() => eachDayOfInterval(displayRange(selected, view)), [selected, view]);
  const index = useMemo(() => indexOccurrences(matching, days), [matching, days]);
  const selectedKey = dateKey(selected);
  const dayCount = index.get(selectedKey)?.length ?? 0;
  const layoutProps = { days, index, selected, now, pick: setSelected, open, add, more };

  function move(direction: number) {
    setSelected(current => {
      const next = view === 'Month' ? addMonths(current, direction)
        : view === 'Day' ? addDays(current, direction) : addWeeks(current, direction);
      return validDate(dateKey(next)) ? next : current;
    });
  }

  function add(day: Date, time = '09:00') {
    setEditor({ date: dateKey(day), time });
  }

  function open(event: CalendarEvent) {
    setEditor({ event, date: event.date, time: event.time });
  }

  function more(day: Date) {
    setSelected(day);
    if (view !== 'Month' && matchMedia('(max-width: 1000px)').matches) setView('Day');
    else agendaHeading.current?.focus();
  }

  function save(event: CalendarEvent) {
    const editing = Boolean(editor?.event);
    let saved = false;
    updateCalendar(state => {
      const exists = state.events.some(entry => entry.id === event.id);
      if (editing && !exists) return state;
      saved = true;
      const events = exists ? state.events.map(entry => entry.id === event.id ? event : entry) : [...state.events, event];
      return { ...state, events };
    });
    if (saved && (!editing || editor?.date !== event.date)) setSelected(localDate(event.date));
    setNotice(!saved ? 'This event was removed in another tab.' : editing ? 'Changes saved' : 'Event created');
    setDeleted(null);
    setEditor(null);
  }

  function remove(event: CalendarEvent) {
    updateCalendar(state => ({ ...state, events: state.events.filter(entry => entry.id !== event.id) }));
    setDeleted(event);
    setNotice(event.recurrence ? 'Series deleted' : 'Event deleted');
    setEditor(null);
  }

  function undo() {
    if (!deleted) return;
    updateCalendar(state => state.events.some(event => event.id === deleted.id) ? state : { ...state, events: [...state.events, deleted] });
    setDeleted(null);
    setNotice('Event restored');
  }

  async function importFile(change: ChangeEvent<HTMLInputElement>) {
    const file = change.currentTarget.files?.[0];
    change.currentTarget.value = '';
    if (!file) return;
    setDeleted(null);
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('Choose a calendar file under 2 MB.');
      const { importCalendar } = await import('./utils/ical');
      const result = importCalendar(await file.text());
      let added = 0;
      updateCalendar(state => {
        const ids = new Set(state.events.map(event => event.id));
        const fresh = result.events.filter(event => !ids.has(event.id));
        added = fresh.length;
        return added ? { ...state, events: [...state.events, ...fresh] } : state;
      });
      const parts = ['Imported ' + added + (added === 1 ? ' event' : ' events')];
      if (result.events.length > added) parts.push((result.events.length - added) + ' already saved');
      if (result.skipped) parts.push(result.skipped + ' unsupported or invalid');
      setNotice(parts.join(' · '));
    } catch (caught) { setNotice(caught instanceof Error ? caught.message : 'Could not import the calendar.'); }
  }

  async function exportFile() {
    try {
      const { exportCalendar } = await import('./utils/ical');
      const url = URL.createObjectURL(new Blob([exportCalendar(events)], { type: 'text/calendar;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'calendar-notify.ics';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setNotice('The calendar could not be exported.'); }
  }

  return (
    <div className="app-shell">
      <header className="app-bar">
        <div className="brand">
          <span className="brand-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <rect x="4" y="6" width="16" height="14" rx="2" /><path d="M8 4v4M16 4v4M4 11h16m-12 4h3" />
          </svg></span>
          <span>Calendar Notify</span>
        </div>
        <div className="app-actions">
          <label className="search"><Icons.Search /><input type="search" value={query} placeholder="Search events" aria-label="Search events" onChange={event => setQuery(event.target.value)} /></label>
          <button className="icon-button theme-button" aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
            onClick={() => updateCalendar(state => ({ ...state, theme: state.theme === 'dark' ? 'light' : 'dark' }))}>
            {theme === 'dark' ? <Icons.Sun /> : <Icons.Moon />}
          </button>
          <button className="button primary new-event" data-dialog-fallback onClick={() => add(selected)}><span aria-hidden="true">+</span> New event</button>
        </div>
      </header>

      <main className="workspace">
        {storageError && <p className="storage-warning" role="alert">Browser storage is unavailable. Export your calendar before closing this page to keep any changes.</p>}
        <div className="workspace-heading">
          <div>
            <div className="heading-meta"><span className="today-dot" /> {format(now, 'EEEE, MMMM d')}</div>
            <h1>{activeQuery ? 'Search results' : rangeLabel(selected, view)}</h1>
          </div>
          <div className="calendar-file-actions">
            <input type="file" ref={fileInput} accept=".ics,text/calendar" hidden onChange={importFile} />
            <button className="button secondary" onClick={() => fileInput.current?.click()}>Import .ics</button>
            <button className="button secondary" onClick={exportFile}>Export .ics</button>
          </div>
        </div>

        <div className="workspace-grid" data-view={view} data-sidebar={view !== 'Agenda' && !activeQuery}>
          <section className="calendar-panel" aria-label="Calendar">
            <div className="calendar-toolbar">
              {!activeQuery && <>
                <div className="date-controls">
                  <button className="icon-button" aria-label="Previous period" onClick={() => move(-1)}><Icons.ChevronLeft /></button>
                  <button className="button secondary today-button" onClick={() => setSelected(new Date())}>Today</button>
                  <button className="icon-button" aria-label="Next period" onClick={() => move(1)}><Icons.ChevronRight /></button>
                </div>
                <div className="view-options" role="group" aria-label="Calendar view">
                  {views.map(value => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>{value}</button>)}
                </div>
                <select className="mobile-view" aria-label="Calendar view" value={view} onChange={event => setView(event.target.value as View)}>
                  {views.map(value => <option key={value}>{value}</option>)}
                </select>
              </>}
              <select className="category-select" aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value as Category | '')}>
                <option value="">All categories</option>
                {categories.map(value => <option key={value} value={value}>{categoryLabel(value)}</option>)}
              </select>
            </div>

            {activeQuery ? <div className="search-results">
              {matching.length ? [...matching].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(event =>
                <button className="agenda-event" key={event.id} data-category={event.category} onClick={() => open(event)}>
                  <span className="agenda-event-title">{event.title}</span>
                  <span className="agenda-event-detail">{event.date} · {event.allDay ? 'All day' : timeLabel(event.time)} · {categoryLabel(event.category)}{event.recurrence && ' · Repeats'}</span>
                  {event.description && <span className="agenda-description">{event.description}</span>}
                </button>) : <div className="empty-state"><p>No matching events</p><button className="text-button" onClick={() => setQuery('')}>Clear search</button></div>}
            </div> : view === 'Month' ? <MonthView {...layoutProps} /> : view === 'Agenda' ?
              <EventListView days={days} index={index} open={open} add={() => add(selected)} filtered={filtered} />
              : <Timeline {...layoutProps} />}
          </section>

          {view !== 'Agenda' && !activeQuery && <aside className="agenda-panel" aria-label="Selected day agenda">
            <div className="agenda-heading">
              <div className="heading-meta">Selected day</div>
              <h2 ref={agendaHeading} tabIndex={-1}>{format(selected, 'EEEE, MMM d')}</h2>
              <p>{dayCount} {dayCount === 1 ? 'event' : 'events'}</p>
            </div>
            <EventListView days={[selected]} index={index} open={open} add={add} compact filtered={filtered} />
            <div className="category-legend" aria-label="Category colors">
              {categories.map(value => <button key={value} className="legend-item" data-category={value}
                aria-pressed={category === value} onClick={() => setCategory(category === value ? '' : value)}>
                <span className="event-dot" />{categoryLabel(value)}
              </button>)}
            </div>
          </aside>}
        </div>
      </main>

      {editor && <Suspense fallback={<p className="editor-loading" role="status">Opening event editor…</p>}>
        <EventModal {...editor} close={() => setEditor(null)} save={save} remove={remove} />
      </Suspense>}

      <div className="toast-stack" aria-live="polite">
        {notice && <div className="toast"><span>{notice}</span>
          {deleted && <button className="text-button" onClick={undo}>Undo</button>}
          <button className="icon-button" aria-label="Dismiss message" onClick={() => { setNotice(''); setDeleted(null); }}><Icons.X /></button>
        </div>}
        {alerts.map(entry => <div className="toast" key={entry.key}>
          <Icons.Bell /><span><strong>{entry.event.title}</strong><small>Starts at {timeLabel(entry.event.time)}</small></span>
          <button className="icon-button" aria-label={'Dismiss reminder for ' + entry.event.title} onClick={() => dismiss(entry.key)}><Icons.X /></button>
        </div>)}
      </div>
    </div>
  );
}


