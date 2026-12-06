export const categories = ['Work', 'Personal', 'Urgent', 'Default'] as const;
export type Category = typeof categories[number];
export type View = 'Month' | 'Week' | 'Day' | 'Agenda';
export type Theme = 'light' | 'dark';
export const frequencies = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const;

export interface Recurrence {
  frequency: typeof frequencies[number];
  interval: number;
  count?: number;
  until?: string;
}

export interface EventDetails {
  title: string;
  description?: string;
  date: string;
  time: string;
  endDate?: string;
  endTime?: string;
  allDay?: boolean;
  category: Category;
  reminder?: number;
  recurrence?: Recurrence;
}

export interface CalendarEvent extends EventDetails {
  id: string;
}

export interface Occurrence {
  event: CalendarEvent;
  key: string;
  date: string;
  endDate: string;
  start: number;
  end: number;
}
