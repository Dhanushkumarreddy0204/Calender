import { categories } from '../types';
import type { EventDetails } from '../types';
import { reminderOptions, validDate, validTime } from '../utils/calendar';

export async function parseDescription(prompt: string, signal: AbortSignal): Promise<Partial<EventDetails>> {
  const response = await fetch('/api/parse-event', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Description filling is unavailable. Complete the fields manually.');
  if (typeof data.title !== 'string' || !data.title.trim() || !validDate(data.date)) throw new Error('Could not read a valid title and date. Try adding more detail.');
  return {
    title: data.title.trim().slice(0, 160),
    date: data.date,
    ...(typeof data.description === 'string' && { description: data.description.slice(0, 5000) }),
    ...(validTime(data.time) && { time: data.time }),
    ...(validDate(data.endDate) && { endDate: data.endDate }),
    ...(validTime(data.endTime) && { endTime: data.endTime }),
    ...(typeof data.allDay === 'boolean' && { allDay: data.allDay }),
    ...(categories.includes(data.category) && { category: data.category }),
    ...(reminderOptions.includes(data.reminder) && { reminder: data.reminder }),
  };
}
