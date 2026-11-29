import { describe, expect, it } from 'vitest';
import { danceEventDefaults, eventSegments } from './segments';
import {
  arrangeRunningOrder,
  isSplit,
  misplacedSubEvent,
  orderStillToCome,
  runningOrder,
  subEventLabel,
  subEvents,
  subEventTitle,
  validSplits,
} from './splits';
import type { CompEvent, Dance } from './types';

const dances: Dance[] = ['Tango', 'Blues', 'Kilian', 'Quickstep'].map((name) => ({
  id: name.toLowerCase(),
  competitionId: 'c',
  name,
}));

const ev = (id: string, over: Partial<CompEvent> = {}): CompEvent => ({
  id,
  competitionId: 'c',
  name: id,
  order: 0,
  entryType: 'solo',
  compulsoryDanceIds: ['tango', 'blues'],
  hasFreeDance: true,
  ...danceEventDefaults(),
  judgeIds: [],
  status: 'setup',
  ...over,
});

describe('splits', () => {
  it('keeps only splits at a part of the event other than its first, in part order', () => {
    const e = ev('a', {
      splits: [
        { from: 'fd', order: 5 },
        { from: 'cd:tango', order: 3 },
        { from: 'cd:blues', order: 4 },
        { from: 'cd:gone', order: 6 },
        { from: 'fd', order: 7 },
      ],
    });
    expect(validSplits(e).map((s) => s.from)).toEqual(['cd:blues', 'fd']);
    expect(isSplit(ev('b'))).toBe(false);
  });

  it('splits the parts into sub-events with automatic labels', () => {
    const e = ev('a', { number: '3', name: 'Solo', splits: [{ from: 'fd', day: 2, order: 4 }] });
    const subs = subEvents(e, eventSegments(e, dances));
    expect(subs.map((s) => [s.id, s.label, s.segments.map((g) => g.id), s.day])).toEqual([
      ['a', 'Compulsory Dances', ['cd:tango', 'cd:blues'], undefined],
      ['a/fd', 'Free Dance', ['fd'], 2],
    ]);
    expect(subEventTitle(e, subs[1]!)).toBe('3 • Solo – Free Dance');
    const whole = subEvents(ev('b'), eventSegments(ev('b'), dances));
    expect(whole).toHaveLength(1);
    expect(subEventTitle(ev('b'), whole[0]!)).toBe('b');
  });

  it('names some of the dances by name', () => {
    const e = ev('t', {
      compulsoryDanceIds: ['tango', 'blues', 'kilian', 'quickstep'],
      splits: [{ from: 'cd:kilian', order: 1 }],
    });
    const segs = eventSegments(e, dances);
    expect(subEvents(e, segs).map((s) => s.label)).toEqual([
      'Tango & Blues',
      'Kilian, Quickstep & Free Dance',
    ]);
    expect(subEventLabel(segs, segs)).toBe('Compulsory Dances & Free Dance');
  });

  it('lists the running order with sub-events in their own places', () => {
    const a = ev('a', { order: 0, splits: [{ from: 'fd', order: 3 }] });
    const b = ev('b', { order: 1 });
    const c = ev('c', { order: 2 });
    expect(runningOrder([c, a, b]).map((s) => s.id)).toEqual(['a', 'b', 'c', 'a/fd']);
  });

  it('arranges by day, keeping each event’s sub-events in order', () => {
    // a's free dance is on day 1 before a itself, which is on day 2: it moves to day 2, after a.
    const a = ev('a', { order: 1, day: 2, splits: [{ from: 'fd', order: 0 }] });
    const b = ev('b', { order: 2 });
    const c = ev('c', { order: 3, day: 2 });
    expect(arrangeRunningOrder([a, b, c], { days: 2 }).map((s) => `${s.id}@${s.day ?? 1}`)).toEqual([
      'b@1',
      'a@2',
      'a/fd@2',
      'c@2',
    ]);
  });

  it('finds a sub-event dragged above the one it follows', () => {
    const a = ev('a', { order: 0, splits: [{ from: 'fd', order: 2 }] });
    const b = ev('b', { order: 1 });
    const slots = runningOrder([a, b]);
    expect(misplacedSubEvent(['a', 'b', 'a/fd'], slots)).toBeUndefined();
    expect(misplacedSubEvent(['a/fd', 'a', 'b'], slots)?.id).toBe('a/fd');
  });
});

describe('orderStillToCome', () => {
  const e = ev('a', {
    splits: [
      { from: 'cd:blues', order: 1 },
      { from: 'fd', order: 2 },
    ],
  });
  const subs = subEvents(e, eventSegments(e, dances));

  it('is true for a later sub-event starting with a free part, until its order is saved', () => {
    expect(subs.map((s) => orderStillToCome(e, s))).toEqual([false, false, true]);
    expect(orderStillToCome({ ...e, partOrders: { fd: ['x'] } }, subs[2]!)).toBe(false);
  });

  it('is false when the event’s later orders are not set from results', () => {
    expect(orderStillToCome({ ...e, laterOrderAfterResults: false }, subs[2]!)).toBe(false);
  });
});
