import { useEffect, useRef, useState, type FormEvent } from 'react';
import { categories, frequencies } from '../types';
import type { CalendarEvent, Category, EventDetails } from '../types';
import { reminderOptions, validateEvent } from '../utils/calendar';
import { parseDescription } from '../services/eventParsing';
import Dialog from './Dialog';
import { Icons } from './Icons';

const repeatLabels = ['Daily', 'Weekly', 'Monthly', 'Yearly'];

interface Props {
  event?: CalendarEvent;
  date: string;
  time: string;
  close: () => void;
  save: (event: CalendarEvent) => void;
  remove: (event: CalendarEvent) => void;
}

export default function EventModal({ event, date, time, close, save, remove }: Props) {
  const [details, setDetails] = useState<EventDetails>(event ?? { title: '', date, time, category: 'Default' });
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState('');
  const [parseStatus, setParseStatus] = useState('');
  const [parsing, setParsing] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => request.current?.abort(), []);

  const set = <Key extends keyof EventDetails>(name: Key, value: EventDetails[Key]) =>
    setDetails(previous => ({ ...previous, [name]: value }));

  async function fill() {
    if (!prompt.trim() || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setParsing(true);
    setParseStatus('');
    try {
      const parsed = await parseDescription(prompt.trim(), controller.signal);
      setDetails(current => ({ ...current, endDate: undefined, endTime: undefined, ...parsed }));
      setParseStatus('Fields filled. Review the date and time before saving.');
    } catch (caught) {
      if (!controller.signal.aborted) setParseStatus(caught instanceof Error ? caught.message : 'Could not fill the fields.');
    } finally {
      request.current = undefined;
      if (!controller.signal.aborted) setParsing(false);
    }
  }

  function submit(form: FormEvent) {
    form.preventDefault();
    const candidate: CalendarEvent = {
      ...details,
      id: event?.id ?? crypto.randomUUID(),
      title: details.title.trim(),
      time: details.allDay ? '00:00' : details.time,
      endDate: details.endDate || undefined,
      endTime: details.allDay ? undefined : details.endTime || undefined,
      reminder: details.allDay ? undefined : details.reminder,
    };
    const issue = validateEvent(candidate);
    if (issue) { setError(issue); return; }
    save(candidate);
  }

  return (
    <Dialog title={event ? 'Edit event' : 'New event'} close={close}>
      <form onSubmit={submit} noValidate>
        <div className="dialog-content">
          <div className="quick-fill">
            <label htmlFor="event-prompt">Fill from description</label>
            <div className="fill-row">
              <input id="event-prompt" value={prompt} maxLength={1500} placeholder="Team meeting tomorrow at 2 pm"
                onChange={input => setPrompt(input.target.value)}
                onKeyDown={input => { if (input.key === 'Enter') { input.preventDefault(); void fill(); } }} />
              <button type="button" className="button secondary" onClick={fill} disabled={!prompt.trim() || parsing}>
                <Icons.Sparkles /> {parsing ? 'Filling…' : 'Fill'}
              </button>
            </div>
            {parseStatus && <p className="field-note" role="status">{parseStatus}</p>}
          </div>
          <label>Title <input data-initial-focus value={details.title} maxLength={160} required
            onChange={input => set('title', input.target.value)} /></label>
          <div className="form-row">
            <label>Start date <input type="date" value={details.date} required onChange={input => set('date', input.target.value)} /></label>
            {!details.allDay && <label>Start time <input type="time" value={details.time} required onChange={input => set('time', input.target.value)} /></label>}
          </div>
          <div className="form-row">
            <label>End date <input type="date" value={details.endDate || ''} min={details.date} onChange={input => set('endDate', input.target.value)} /></label>
            {!details.allDay && <label>End time <input type="time" value={details.endTime || ''} onChange={input => set('endTime', input.target.value)} /></label>}
          </div>
          <label className="check-label"><input type="checkbox" checked={!!details.allDay}
            onChange={input => set('allDay', input.target.checked)} /> All day</label>
          <div className="form-row">
            <label>Category <select value={details.category} onChange={input => set('category', input.target.value as Category)}>
              {categories.map(category => <option key={category} value={category}>{category === 'Default' ? 'General' : category}</option>)}
            </select></label>
            {!details.allDay && <label>Reminder <select value={details.reminder ?? ''} onChange={input => set('reminder', Number(input.target.value) || undefined)}>
              <option value="">None</option>
              {reminderOptions.map(value => <option key={value} value={value}>{value} minutes before</option>)}
            </select></label>}
          </div>
          <div className="form-row">
            <label>Repeat <select value={details.recurrence?.frequency ?? ''} onChange={input => {
              const frequency = frequencies.find(option => option === input.target.value);
              set('recurrence', frequency ? { ...details.recurrence, frequency, interval: details.recurrence?.interval ?? 1 } : undefined);
            }}>
              <option value="">Does not repeat</option>
              {frequencies.map((value, index) => <option key={value} value={value}>{repeatLabels[index]}</option>)}
            </select></label>
            {details.recurrence && <label>Repeat interval <input type="number" min={1} max={999} value={details.recurrence.interval || ''}
              onChange={input => set('recurrence', { ...details.recurrence!, interval: Number(input.target.value) })} /></label>}
          </div>
          {details.recurrence && <div className="form-row">
            <label>Repeat until <input type="date" min={details.date} value={details.recurrence.until || ''}
              onChange={input => set('recurrence', { ...details.recurrence!, count: undefined, until: input.target.value || undefined })} /></label>
            <label>Number of occurrences <input type="number" min={1} max={100000} value={details.recurrence.count ?? ''}
              onChange={input => set('recurrence', { ...details.recurrence!, until: undefined, count: input.target.value ? Number(input.target.value) : undefined })} /></label>
          </div>}
          <label>Description <textarea value={details.description ?? ''} maxLength={5000} rows={3} onChange={input => set('description', input.target.value)} /></label>
          {event?.recurrence && <p className="field-note">Changes apply to the entire series.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
        <footer className="dialog-actions">
          {event && <button type="button" className="button danger" onClick={() => remove(event)}><Icons.Trash /> {event.recurrence ? 'Delete series' : 'Delete'}</button>}
          <span className="spacer" />
          <button type="button" className="button secondary" onClick={close}>Cancel</button>
          <button type="submit" className="button primary">{event ? 'Save changes' : 'Create event'}</button>
        </footer>
      </form>
    </Dialog>
  );
}

