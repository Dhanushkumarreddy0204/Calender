import {
  addDays, addMonths, addYears, differenceInCalendarDays,
  differenceInCalendarMonths, eachDayOfInterval, endOfMonth, endOfWeek,
  format, isSameMonth, startOfMonth, startOfWeek,
} from 'date-fns';
import { categories, frequencies } from '../types';
import type { CalendarEvent, EventDetails, Occurrence, View } from '../types';

export const dateKey = (date: Date) => format(date, 'yyyy-MM-dd');
export const localDate = (date: string) => new Date(date + 'T00:00:00');
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const timeLabel = (time: string) => format(new Date('2000-01-01T' + time), 'h:mm a');
export const validDate = (date: unknown): date is string =>
  typeof date === 'string' && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(localDate(date).getTime()) && dateKey(localDate(date)) === date;
export const validTime = (time: unknown): time is string =>
  typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);

export const reminderOptions = [5, 15, 30, 60];

export function validateEvent(event: EventDetails): string | undefined {
  if (typeof event.title !== 'string' || !event.title.trim() || event.title.length > 160) return 'Enter a title of up to 160 characters.';
  if (event.description != null && (typeof event.description !== 'string' || event.description.length > 5000)) return 'Use up to 5,000 characters in the description.';
  if (!validDate(event.date)) return 'Choose a valid start date.';
  if (!categories.includes(event.category)) return 'Choose a valid category.';
  if (event.allDay != null && typeof event.allDay !== 'boolean') return 'Choose a valid event duration.';
  if (event.endDate != null && (!validDate(event.endDate) || event.endDate < event.date)) return 'The end date must be on or after the start date.';
  if (event.allDay && (event.time !== '00:00' || event.endTime != null || event.reminder != null)) return 'All-day events use dates only.';
  if (!event.allDay && (!validTime(event.time) || (event.endTime != null && !validTime(event.endTime)))) return 'Choose a valid time.';
  if (!event.allDay && event.endDate && !event.endTime) return 'Enter an end time for the selected end date.';
  if (!event.allDay && event.endTime && (!event.endDate || event.endDate === event.date) && event.endTime <= event.time) return 'End time must be after start time.';
  if (event.reminder != null && !reminderOptions.includes(event.reminder)) return 'Choose one of the reminder times.';
  const rule = event.recurrence;
  if (rule && (!frequencies.includes(rule.frequency) || !Number.isInteger(rule.interval) || rule.interval < 1 || rule.interval > 999 ||
    (rule.count != null && (!Number.isInteger(rule.count) || rule.count < 1 || rule.count > 100000)) ||
    (rule.until != null && (!validDate(rule.until) || rule.until < event.date || rule.count != null)))) return 'Choose a valid repeat schedule.';
}

export function displayRange(date: Date, view: View) {
  if (view === 'Month') return { start: startOfWeek(startOfMonth(date)), end: endOfWeek(endOfMonth(date)) };
  if (view === 'Week' || view === 'Agenda') return { start: startOfWeek(date), end: endOfWeek(date) };
  return { start: date, end: date };
}

export function rangeLabel(date: Date, view: View) {
  if (view === 'Month') return format(date, 'MMMM yyyy');
  if (view === 'Day') return format(date, 'EEEE, MMMM d, yyyy');
  const { start, end } = displayRange(date, view);
  if (isSameMonth(start, end)) return format(start, 'MMM d') + '–' + format(end, 'd, yyyy');
  return format(start, start.getFullYear() === end.getFullYear() ? 'MMM d' : 'MMM d, yyyy') + ' – ' + format(end, 'MMM d, yyyy');
}

function eventDates(event: CalendarEvent, start: Date, end: Date): Date[] {
  const original = localDate(event.date);
  if (!event.recurrence) return original >= start && original <= end ? [original] : [];

  const { frequency, interval, count, until } = event.recurrence;
  const dayStep = frequency === 'DAILY' ? interval : interval * 7;
  const byDay = frequency === 'DAILY' || frequency === 'WEEKLY';
  const monthStep = frequency === 'MONTHLY' ? interval : interval * 12;
  const gap = byDay ? differenceInCalendarDays(start, original) / dayStep : differenceInCalendarMonths(start, original) / monthStep;
  const first = Math.max(0, Math.floor(gap));
  const dates: Date[] = [];
  let index = count && !byDay ? 0 : first;
  let occurrenceNumber = index;

  for (; count == null || occurrenceNumber < count; index++) {
    const step = index * interval;
    const candidate = byDay ? addDays(original, index * dayStep)
      : frequency === 'MONTHLY' ? addMonths(original, step) : addYears(original, step);
    if (!Number.isFinite(candidate.getTime()) || candidate > end || (until && dateKey(candidate) > until)) break;
    // A repeat on the 31st skips short months, and a leap-day repeat skips common years.
    if (!byDay && candidate.getDate() !== original.getDate()) continue;
    occurrenceNumber++;
    if (candidate >= start) dates.push(candidate);
  }
  return dates;
}

export function occurrences(events: CalendarEvent[], start: Date, end: Date): Occurrence[] {
  const from = localDate(dateKey(start));
  const to = localDate(dateKey(end));
  const result: Occurrence[] = [];
  for (const event of events) {
    const startMinute = event.allDay ? 0 : minutes(event.time);
    const explicitSpan = event.endDate ? differenceInCalendarDays(localDate(event.endDate), localDate(event.date)) : 0;
    const endMinutes = event.allDay ? (explicitSpan + 1) * 1440
      : event.endTime ? explicitSpan * 1440 + minutes(event.endTime) : startMinute + 60;
    const lastDay = Math.floor((endMinutes - 1) / 1440);
    for (const day of eventDates(event, addDays(from, -lastDay), to)) {
      const date = dateKey(day);
      result.push({
        event, key: JSON.stringify([event.id, date]), date, endDate: dateKey(addDays(day, lastDay)),
        start: startMinute, end: endMinutes,
      });
    }
  }
  return result.sort((a, b) => Number(Boolean(b.event.allDay)) - Number(Boolean(a.event.allDay)) ||
    a.date.localeCompare(b.date) || a.start - b.start || a.event.title.localeCompare(b.event.title));
}

export function indexOccurrences(events: CalendarEvent[], days: Date[]) {
  const index = new Map<string, Occurrence[]>(days.map(day => [dateKey(day), []]));
  if (!days.length) return index;
  const startKey = dateKey(days[0]);
  const lastKey = dateKey(days[days.length - 1]);
  for (const entry of occurrences(events, days[0], days[days.length - 1])) {
    const start = localDate(entry.date < startKey ? startKey : entry.date);
    const end = localDate(entry.endDate > lastKey ? lastKey : entry.endDate);
    for (const day of eachDayOfInterval({ start, end })) index.get(dateKey(day))?.push(entry);
  }
  return index;
}

export function displayTime(entry: Occurrence, day: string) {
  if (entry.event.allDay) return 'All day';
  if (entry.date !== day) return 'Continues';
  return timeLabel(entry.event.time);
}

export function layoutDay(entries: Occurrence[], day: string) {
  const blocks = entries.filter(entry => !entry.event.allDay).map(entry => {
    const offset = differenceInCalendarDays(localDate(day), localDate(entry.date)) * 1440;
    return { entry, start: Math.max(0, entry.start - offset), end: Math.min(1440, entry.end - offset), lane: 0, columns: 1 };
  }).sort((a, b) => a.start - b.start || b.end - a.end);

  let ends: number[] = [];
  let groupStart = 0;
  let groupEnd = 0;
  blocks.forEach((block, index) => {
    if (index && block.start >= groupEnd) {
      blocks.slice(groupStart, index).forEach(item => { item.columns = ends.length; });
      ends = [];
      groupStart = index;
      groupEnd = 0;
    }
    const vacant = ends.findIndex(end => end <= block.start);
    block.lane = vacant < 0 ? ends.length : vacant;
    ends[block.lane] = block.end;
    groupEnd = Math.max(groupEnd, block.end);
  });
  blocks.slice(groupStart).forEach(item => { item.columns = ends.length; });
  return blocks;
}
