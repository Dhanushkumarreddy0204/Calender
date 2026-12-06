import { addDays } from 'date-fns';
import { categories, frequencies } from '../types';
import type { CalendarEvent, Recurrence } from '../types';
import { dateKey, localDate, validDate, validTime, validateEvent } from './calendar';

const compactDate = (date: string) => date.replaceAll('-', '');
const compactTime = (time: string) => time.replace(':', '') + '00';
const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const escapeText = (value: string) => value.replaceAll('\\', '\\\\').replace(/\r?\n/g, '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;');
const unescapeText = (value: string) => value.replace(/\\([nN\\,;])/g, (_, char: string) => char.toLowerCase() === 'n' ? '\n' : char);

const encoder = new TextEncoder();
function fold(line: string) {
  const parts: string[] = [];
  let part = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      parts.push(part);
      part = ' ';
      bytes = 1;
    }
    part += character;
    bytes += size;
  }
  parts.push(part);
  return parts.join('\r\n');
}

export function exportCalendar(events: CalendarEvent[]) {
  const now = stamp(new Date());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calendar Notify//Calendar//EN', 'CALSCALE:GREGORIAN'];
  for (const event of events) {
    lines.push('BEGIN:VEVENT', 'UID:' + escapeText(event.id), 'DTSTAMP:' + now,
      'SUMMARY:' + escapeText(event.title), 'CATEGORIES:' + event.category);
    if (event.allDay) {
      lines.push('DTSTART;VALUE=DATE:' + compactDate(event.date),
        'DTEND;VALUE=DATE:' + compactDate(dateKey(addDays(localDate(event.endDate || event.date), 1))));
    } else {
      lines.push('DTSTART:' + compactDate(event.date) + 'T' + compactTime(event.time));
      if (event.endTime) lines.push('DTEND:' + compactDate(event.endDate || event.date) + 'T' + compactTime(event.endTime));
      else lines.push('DURATION:PT1H');
    }
    if (event.description) lines.push('DESCRIPTION:' + escapeText(event.description));
    if (event.recurrence) {
      const { frequency, interval, count, until } = event.recurrence;
      let rule = 'FREQ=' + frequency + ';INTERVAL=' + interval;
      if (count) rule += ';COUNT=' + count;
      if (until) rule += ';UNTIL=' + compactDate(until) + (event.allDay ? '' : 'T235959');
      lines.push('RRULE:' + rule);
    }
    if (event.reminder) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapeText(event.title), 'TRIGGER:-PT' + event.reminder + 'M', 'END:VALARM');
    lines.push('END:VEVENT');
  }
  return lines.concat('END:VCALENDAR', '').map(fold).join('\r\n');
}

interface Property { value: string; parameters: string[] }

function parseDate(property: Property) {
  const { value, parameters } = property;
  if (parameters.some(parameter => parameter.startsWith('TZID='))) throw new Error('Named time zones are unsupported');
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value);
  if (!match) throw new Error('Invalid date');
  const [, year, month, day, hour, minute, seconds, utc] = match;
  const date = [year, month, day].join('-');
  const time = hour ? hour + ':' + minute : '00:00';
  if (!validDate(date) || !validTime(time) || (seconds && Number(seconds) > 59)) throw new Error('Invalid event date');
  if (!utc) return { date, time, allDay: !hour };
  const local = new Date(date + 'T' + time + ':' + seconds + 'Z');
  return { date: dateKey(local), time: [local.getHours(), local.getMinutes()].map(part => String(part).padStart(2, '0')).join(':'), allDay: false };
}

function parseRule(property?: Property): Recurrence | undefined {
  if (!property) return;
  const entries = property.value.toUpperCase().split(';').map(part => part.split('='));
  if (entries.some(([name, value]) => !value || !['FREQ', 'INTERVAL', 'COUNT', 'UNTIL'].includes(name))) throw new Error('Unsupported recurrence');
  const rule = Object.fromEntries(entries);
  const frequency = frequencies.find(value => value === rule.FREQ);
  if (!frequency) throw new Error('Unsupported frequency');
  return { frequency, interval: Number(rule.INTERVAL ?? 1), count: rule.COUNT ? Number(rule.COUNT) : undefined,
    until: rule.UNTIL ? parseDate({ value: rule.UNTIL, parameters: [] }).date : undefined };
}

function readEvent(fields: Map<string, Property>, alarm?: Property): CalendarEvent {
  const startField = fields.get('DTSTART');
  if (!startField || ['EXDATE', 'EXRULE', 'RDATE', 'RECURRENCE-ID'].some(name => fields.has(name))) throw new Error('Unsupported event');
  const start = parseDate(startField);
  const finish = fields.get('DTEND');
  const end = finish ? parseDate(finish) : undefined;
  const recurrence = parseRule(fields.get('RRULE'));
  if (end && end.allDay !== start.allDay) throw new Error('Mixed date types');
  if (recurrence && startField.value.endsWith('Z')) throw new Error('Recurring UTC events need zone-aware recurrence');
  const event: CalendarEvent = {
    id: unescapeText(fields.get('UID')?.value || '') || crypto.randomUUID(),
    title: unescapeText(fields.get('SUMMARY')?.value || 'Untitled event'),
    description: unescapeText(fields.get('DESCRIPTION')?.value || '') || undefined,
    date: start.date,
    time: start.time,
    allDay: start.allDay || undefined,
    category: categories.find(category => category.toLowerCase() === fields.get('CATEGORIES')?.value.split(',')[0].toLowerCase()) ?? 'Default',
    recurrence,
  };
  if (end) {
    event.endDate = start.allDay ? dateKey(addDays(localDate(end.date), -1)) : end.date;
    if (!start.allDay) event.endTime = end.time;
  } else if (fields.has('DURATION') && fields.get('DURATION')?.value !== 'PT1H') {
    throw new Error('Unsupported explicit duration');
  }
  const reminder = /^-PT(5|15|30|60)M$/.exec(alarm?.value ?? '');
  if (reminder && !start.allDay) event.reminder = Number(reminder[1]);
  if (validateEvent(event)) throw new Error('Invalid event');
  return event;
}

export function importCalendar(text: string) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  if (!lines.some(line => line.trim().toUpperCase() === 'BEGIN:VCALENDAR')) throw new Error('Choose a valid .ics calendar file.');
  const events = new Map<string, CalendarEvent>();
  const exceptions = new Set<string>();
  let skipped = 0;
  let fields: Map<string, Property> | undefined;
  let alarm: Property | undefined;
  let inAlarm = false;
  for (const line of lines) {
    const divider = line.indexOf(':');
    if (divider < 0) continue;
    const [name, ...parameters] = line.slice(0, divider).toUpperCase().split(';');
    const value = line.slice(divider + 1);
    const marker = value.toUpperCase();
    if (name === 'BEGIN' && marker === 'VEVENT') {
      fields = new Map();
      alarm = undefined;
      inAlarm = false;
    } else if (fields && name === 'END' && marker === 'VEVENT') {
      const uid = fields.get('UID')?.value;
      if (uid && fields.has('RECURRENCE-ID')) exceptions.add(unescapeText(uid));
      try {
        const event = readEvent(fields, alarm);
        events.set(event.id, event);
      } catch { skipped++; }
      fields = undefined;
    } else if (name === 'BEGIN' && marker === 'VALARM') inAlarm = true;
    else if (name === 'END' && marker === 'VALARM') inAlarm = false;
    else if (fields && inAlarm && name === 'TRIGGER') alarm ??= { value, parameters };
    else if (fields && !inAlarm) fields.set(name, { value, parameters });
  }
  for (const uid of exceptions) if (events.delete(uid)) skipped++;
  if (fields) skipped++;
  return { events: Array.from(events.values()), skipped };
}
