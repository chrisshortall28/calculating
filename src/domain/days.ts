import type { CompEvent, Competition, Id } from './types';

// Competitions over several days. A competition's `date` is its first day and `days` how many it runs (unset =
// 1, as for every competition and file from before days existed). An event's `day` counts from 1 (unset = day 1).
// Events' `order` is kept sorted by day, so anything that lists events in order lists them day by day.

export const MAX_DAYS = 14;

export const dayCount = (c: Pick<Competition, 'days'>): number =>
  Math.min(MAX_DAYS, Math.max(1, Math.floor(c.days ?? 1)));

/** The event's day, within the competition's days (an event on a day since removed counts as the last day). */
export const eventDay = (ev: Pick<CompEvent, 'day'>, c: Pick<Competition, 'days'>): number =>
  Math.min(dayCount(c), Math.max(1, ev.day ?? 1));

/** Parses a stored yyyy-mm-dd date as a local date (not UTC midnight). */
export function parseDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The date of a day (1 = the competition's date), or null without a date. */
function dayDateOf(c: Pick<Competition, 'date'>, day: number): Date | null {
  const first = parseDate(c.date);
  return first && new Date(first.getFullYear(), first.getMonth(), first.getDate() + day - 1);
}

/** The ISO date of a day, or '' when the competition has no date. */
export const dayDate = (c: Pick<Competition, 'date'>, day: number): string => {
  const d = dayDateOf(c, day);
  return d ? iso(d) : '';
};

/** "Sat 17 Oct" (or "Saturday 17 October" when `long`); "Day 2" without a date. */
export function dayLabel(c: Pick<Competition, 'date'>, day: number, long = false): string {
  const d = dayDateOf(c, day);
  if (!d) return `Day ${day}`;
  return d.toLocaleDateString(
    undefined,
    long
      ? { weekday: 'long', day: 'numeric', month: 'long' }
      : { weekday: 'short', day: 'numeric', month: 'short' },
  );
}

const LONG_DATE: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};

/** "Sat 26 Sep 2026", or for several days "Sat 17 – Sun 18 Oct 2026"; '' without a date. */
export function formatDateRange(c: Pick<Competition, 'date' | 'days'>): string {
  const first = dayDateOf(c, 1);
  if (!first) return '';
  const fmt = new Intl.DateTimeFormat(undefined, LONG_DATE);
  const n = dayCount(c);
  return n === 1 ? fmt.format(first) : fmt.formatRange(first, dayDateOf(c, n)!);
}

/** { day: "26", month: "SEP" } for a calendar-style date tile; "17–18" / "OCT", or "30–1" / "SEP–OCT". */
export function dateTile(c: Pick<Competition, 'date' | 'days'>): { day: string; month: string } | null {
  const first = dayDateOf(c, 1);
  if (!first) return null;
  const last = dayDateOf(c, dayCount(c))!;
  const month = (d: Date) => d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase();
  const days = dayCount(c) === 1 ? String(first.getDate()) : `${first.getDate()}–${last.getDate()}`;
  return {
    day: days,
    month: month(first) === month(last) ? month(first) : `${month(first)}–${month(last)}`,
  };
}

/** The events of each day, in order, every day included (a day may have none). */
export function byDay<E extends Pick<CompEvent, 'day'>>(
  events: readonly E[],
  c: Pick<Competition, 'days'>,
): { day: number; events: E[] }[] {
  const days = Array.from({ length: dayCount(c) }, (_, i) => ({ day: i + 1, events: [] as E[] }));
  for (const e of events) days[eventDay(e, c) - 1]!.events.push(e);
  return days;
}

/** A row of the Events tab's list: a day's header, or an event. */
export type DayListItem = { kind: 'day'; id: string; day: number } | { kind: 'event'; id: Id };

export const dayHeaderId = (day: number) => `day:${day}`;

/** The Events tab's list: each day's header followed by its events. */
export function dayList(events: readonly Pick<CompEvent, 'id' | 'day'>[], c: Pick<Competition, 'days'>) {
  return byDay(events, c).flatMap(({ day, events: es }): DayListItem[] => [
    { kind: 'day', id: dayHeaderId(day), day },
    ...es.map((e) => ({ kind: 'event' as const, id: e.id })),
  ]);
}

/**
 * Each event's day and order from the list as arranged: an event is on the day of the header above it (day 1
 * if it was dropped above the first header), and events are numbered in list order.
 */
export function placementsFromList(items: readonly DayListItem[]): { id: Id; day: number; order: number }[] {
  let day = 1;
  const out: { id: Id; day: number; order: number }[] = [];
  for (const item of items) {
    if (item.kind === 'day') day = item.day;
    else out.push({ id: item.id, day, order: out.length });
  }
  return out;
}
