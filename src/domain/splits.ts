import { eventDay } from './days';
import { eventTitle } from './eventTitle';
import { eventSegments, type Segment } from './segments';
import type { CompEvent, Competition, EventSplit, Id } from './types';

// Split events. An event can be split into sub-events, each a run of its parts (in the order they are skated)
// that is skated at its own place in the competition's running order: the compulsory dances on day 1 and the
// free dance on day 2, say. The event is still one event, scored and placed as a whole; only where its parts
// sit in the running order changes. The first sub-event is the event itself (its `day` and `order`); each later
// one is an `EventSplit` naming the part it starts with, with its own `day` and `order` in the same numbering
// as the events'.

/** A place in the running order: an event (or its first sub-event), or a later sub-event of a split event. */
export interface Slot {
  /** The event's id for its first sub-event; `<eventId>/<first part>` for a later one. */
  id: string;
  eventId: Id;
  /** 0 for the event itself, 1… for its later sub-events. */
  index: number;
  /** The part a later sub-event starts with. */
  from?: string;
  day?: number;
  order: number;
}

export const slotId = (eventId: Id, from?: string) => (from ? `${eventId}/${from}` : eventId);

type SplitParts = Pick<
  CompEvent,
  'discipline' | 'compulsoryDanceIds' | 'hasFreeDance' | 'figures' | 'hasShort' | 'hasLong' | 'factors'
> & { splits?: EventSplit[] };

/** The ids of the event's parts, in the order they are skated (names aren't needed). */
const partIds = (ev: SplitParts) => eventSegments(ev as CompEvent, []).map((s) => s.id);

/**
 * The event's splits that still apply, in the order of their parts: each starts at a part of the event other
 * than its first, and no two at the same part.
 */
export function validSplits(ev: SplitParts): EventSplit[] {
  if (!ev.splits?.length) return [];
  const ids = partIds(ev);
  const at = (s: EventSplit) => ids.indexOf(s.from);
  const seen = new Set<string>();
  return ev.splits
    .filter((s) => at(s) > 0 && !seen.has(s.from) && seen.add(s.from))
    .sort((a, b) => at(a) - at(b));
}

/** Whether the event is split into sub-events. */
export const isSplit = (ev: SplitParts) => validSplits(ev).length > 0;

/** The event's places in the running order: itself, then each later sub-event. */
export function eventSlots(ev: CompEvent): Slot[] {
  return [
    { id: ev.id, eventId: ev.id, index: 0, day: ev.day, order: ev.order },
    ...validSplits(ev).map((s, i) => ({
      id: slotId(ev.id, s.from),
      eventId: ev.id,
      index: i + 1,
      from: s.from,
      day: s.day,
      order: s.order,
    })),
  ];
}

/** Every place in the competition's running order, in order. */
export function runningOrder(events: readonly CompEvent[]): Slot[] {
  return events.flatMap(eventSlots).sort((a, b) => a.order - b.order || a.index - b.index);
}

/** A sub-event: a run of an event's parts, skated at one place in the running order. */
export interface SubEvent extends Slot {
  /** How many sub-events the event has (1: it isn't split). */
  count: number;
  segments: Segment[];
  /** "Compulsory Dances", "Free Dance", "Quickstep & Blues"…; blank for an event that isn't split. */
  label: string;
}

/** "a", "a & b", "a, b & c". */
const andList = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;

/**
 * A sub-event's name, from its parts: a single part's own name; "Compulsory Dances" or "Figures" for all of the
 * event's (when there are several); otherwise the parts' names.
 */
export function subEventLabel(part: readonly Segment[], all: readonly Segment[]): string {
  if (part.length === 1) return part[0]!.name;
  const names: string[] = [];
  for (const [prefix, group] of [
    ['cd:', 'Compulsory Dances'],
    ['cf:', 'Figures'],
  ] as const) {
    const mine = part.filter((s) => s.id.startsWith(prefix));
    const theirs = all.filter((s) => s.id.startsWith(prefix));
    if (mine.length > 1 && mine.length === theirs.length) names.push(group);
    else names.push(...mine.map((s) => s.name));
  }
  names.push(...part.filter((s) => s.kind === 'free').map((s) => s.name));
  return andList(names);
}

/** The event's sub-events, in order, with their parts (`segments`: the event's, from `eventSegments`). */
export function subEvents(ev: CompEvent, segments: readonly Segment[]): SubEvent[] {
  const slots = eventSlots(ev);
  const starts = slots.map((s) => (s.from ? segments.findIndex((g) => g.id === s.from) : 0));
  return slots.map((slot, i) => {
    const parts = segments.slice(starts[i], starts[i + 1] ?? segments.length);
    return {
      ...slot,
      count: slots.length,
      segments: parts,
      label: slots.length > 1 ? subEventLabel(parts, segments) : '',
    };
  });
}

/**
 * Whether the sub-event's skating order is still to come: the event's later skating orders are set from the
 * results before them (`laterOrderAfterResults`, unset = yes), this sub-event starts with a free part that
 * follows others (the parts that can have an order of their own), and no order is saved for that part yet.
 */
export function orderStillToCome(
  ev: Pick<CompEvent, 'laterOrderAfterResults' | 'partOrders'>,
  sub: Pick<SubEvent, 'index' | 'segments'>,
): boolean {
  const first = sub.segments[0];
  return (
    sub.index > 0 &&
    ev.laterOrderAfterResults !== false &&
    first?.kind === 'free' &&
    !ev.partOrders?.[first.id]?.length
  );
}

/** The sub-event's full title: "2A • Novice Solo Dance – Free Dance"; the event's own title when not split. */
export const subEventTitle = (ev: Pick<CompEvent, 'name' | 'number'>, sub: Pick<SubEvent, 'label'>) =>
  sub.label ? `${eventTitle(ev)} – ${sub.label}` : eventTitle(ev);

/**
 * The running order as it should be stored: places sorted by day, keeping their order within each day, with
 * each event's sub-events in order (a later sub-event is never on an earlier day than the one before it, and on
 * the same day comes after it). Returns the places in order with the day each is on, unset for day 1.
 */
export function arrangeRunningOrder(
  events: readonly CompEvent[],
  c: Pick<Competition, 'days'>,
): (Slot & { day?: number })[] {
  // A sub-event is on its own day, or the day before it if that is later.
  const slots = events.flatMap((ev) => {
    let day = 1;
    return eventSlots(ev).map((s) => {
      day = Math.max(day, eventDay(s, c));
      return { ...s, day: day > 1 ? day : undefined };
    });
  });
  slots.sort((a, b) => (a.day ?? 1) - (b.day ?? 1) || a.order - b.order || a.index - b.index);
  // A sub-event that sorted before the one it follows waits until that one is placed.
  const out: typeof slots = [];
  const next = new Map<Id, number>();
  const waiting = new Map<Id, typeof slots>();
  const place = (s: (typeof slots)[number]) => {
    out.push(s);
    next.set(s.eventId, s.index + 1);
    const w = waiting.get(s.eventId);
    const after = w?.find((x) => x.index === s.index + 1);
    if (after) place(after);
  };
  for (const s of slots) {
    if ((next.get(s.eventId) ?? 0) === s.index) place(s);
    else waiting.set(s.eventId, [...(waiting.get(s.eventId) ?? []), s]);
  }
  return out;
}

/**
 * The first later sub-event that a running order, as arranged (each place's id, in list order), puts before the
 * sub-event it follows; undefined when every split event's sub-events are in order.
 */
export function misplacedSubEvent(arranged: readonly string[], slots: readonly Slot[]): Slot | undefined {
  const byId = new Map(slots.map((s) => [s.id, s]));
  const seen = new Map<Id, Slot>();
  for (const id of arranged) {
    const s = byId.get(id);
    if (!s) continue;
    const before = seen.get(s.eventId);
    if (before && before.index > s.index) return before;
    if (!before || before.index < s.index) seen.set(s.eventId, s);
  }
  return undefined;
}
