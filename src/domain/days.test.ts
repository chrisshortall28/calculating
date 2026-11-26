import { describe, expect, it } from 'vitest';
import {
  byDay,
  dateTile,
  dayCount,
  dayDate,
  dayLabel,
  dayList,
  eventDay,
  formatDateRange,
  placementsFromList,
} from './days';

const one = { date: '2026-10-17' };
const two = { date: '2026-10-17', days: 2 };

describe('days', () => {
  it('counts a competition without days as one day, and an event without a day as day 1', () => {
    expect(dayCount({})).toBe(1);
    expect(dayCount({ days: 3 })).toBe(3);
    expect(eventDay({}, two)).toBe(1);
    expect(eventDay({ day: 2 }, two)).toBe(2);
    // An event on a day since removed counts as the last day.
    expect(eventDay({ day: 3 }, two)).toBe(2);
    expect(eventDay({ day: 2 }, one)).toBe(1);
  });

  it('dates each day from the first, across a month end', () => {
    expect(dayDate(two, 2)).toBe('2026-10-18');
    expect(dayDate({ date: '2026-09-30' }, 2)).toBe('2026-10-01');
    expect(dayDate({ date: '' }, 2)).toBe('');
    expect(dayLabel({ date: '' }, 2)).toBe('Day 2');
    expect(dayLabel(two, 2)).toMatch(/18/);
  });

  it('shows a range of dates for several days, and the one date for a single day', () => {
    expect(formatDateRange(one)).toMatch(/17/);
    expect(formatDateRange(one)).not.toMatch(/18/);
    const range = formatDateRange(two);
    expect(range).toMatch(/17/);
    expect(range).toMatch(/18/);
    expect(range.match(/2026/g)).toHaveLength(1);
    expect(formatDateRange({ date: '' })).toBe('');
  });

  it('puts the range of day numbers in the date tile', () => {
    expect(dateTile(one)?.day).toBe('17');
    expect(dateTile(two)?.day).toBe('17–18');
    expect(dateTile(two)?.month).not.toContain('–');
    const across = dateTile({ date: '2026-09-30', days: 2 })!;
    expect(across.day).toBe('30–1');
    expect(across.month).toContain('–');
    expect(dateTile({ date: '' })).toBeNull();
  });

  it('groups events by day, every day included', () => {
    const events = [{ id: 'a' }, { id: 'b', day: 3 }, { id: 'c', day: 1 }];
    expect(byDay(events, { days: 3 }).map((d) => d.events.map((e) => e.id))).toEqual([['a', 'c'], [], ['b']]);
  });

  it('reads each event’s day and order from the list as arranged', () => {
    const list = dayList([{ id: 'a' }, { id: 'b', day: 2 }], { days: 2 });
    expect(list.map((i) => i.id)).toEqual(['day:1', 'a', 'day:2', 'b']);
    // "a" dragged below day 2's header, "b" above day 1's header.
    const [h1, a, h2, b] = list;
    expect(placementsFromList([b!, h1!, h2!, a!])).toEqual([
      { id: 'b', day: 1, order: 0 },
      { id: 'a', day: 2, order: 1 },
    ]);
  });
});
