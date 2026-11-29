import { eventTieBreakMarks, type Segment } from '../domain/segments';
import { scopeLabel, scopeOfSegment, type ResultsScope } from '../domain/resultScopes';
import { calculateEvent } from '../scoring';
import type { EventData } from './loadEvent';
import { inRunningOrder, isLastSubEvent } from './running';

/**
 * The event as scored from some of its parts alone: only those which are fully marked count, and they count at
 * face value (the event's factors weigh the parts against each other, so they have no place when the parts
 * stand alone). Undefined when none of them is fully marked yet.
 */
function fromParts(d: EventData, parts: Segment[], label: string): EventData | undefined {
  const input = {
    entryIds: d.rows.map((r) => r.id),
    judgeIds: d.event.judgeIds,
    mark: d.mark,
    tieBreakMarks: eventTieBreakMarks(d.event),
  };
  const marked = parts.filter((s) => calculateEvent({ ...input, segments: [s] }).complete);
  if (marked.length === 0) return undefined;
  const segments = marked.map((s) => ({ ...s, factor: 100 }));
  return {
    ...d,
    segments,
    result: calculateEvent({ ...input, segments }),
    scope: {
      label,
      basedOn: marked.map((s) => s.name),
      notMarked: parts.filter((s) => !marked.includes(s)).map((s) => s.name),
    },
  };
}

/**
 * The event as scored from one kind of part alone (see `fromParts`), once some of those parts are marked. The
 * final scope is the event itself.
 */
export function scopedEventData(d: EventData, scope: ResultsScope): EventData | undefined {
  if (scope === 'final') return d;
  return fromParts(
    d,
    d.segments.filter((s) => scopeOfSegment(s.id) === scope),
    scopeLabel[scope],
  );
}

/** The results of one sub-event of a split event (by its place id), from its parts alone (see `fromParts`). */
export function subEventResults(d: EventData, subEventId: string): EventData | undefined {
  const sub = inRunningOrder([d]).find((i) => i.sub.id === subEventId)?.sub;
  return sub && fromParts(d, sub.segments, sub.label);
}

/** Which results to create: an event's final results (`final:<eventId>`), or a sub-event's (`part:<place id>`). */
export const finalResultsId = (eventId: string) => `final:${eventId}`;
export const subEventResultsId = (slotId: string) => `part:${slotId}`;

/**
 * The results chosen (default: every event's final results), in running order: a sub-event's results at its
 * place, and an event's final results at its last sub-event's.
 */
export function chosenResults(events: EventData[], chosen?: ReadonlySet<string>): EventData[] {
  const list = inRunningOrder(events).flatMap(({ d, sub }) => [
    ...(sub.count > 1 && chosen?.has(subEventResultsId(sub.id))
      ? [subEventResults(d, sub.id)].filter((x) => x !== undefined)
      : []),
    ...(isLastSubEvent(sub) && (!chosen || chosen.has(finalResultsId(d.event.id))) ? [d] : []),
  ]);
  // A split event's final results with some of its sub-events' are grouped: the sub-events in order, then the
  // final results (subtitled, to tell them apart), at the final results' place.
  const withFinal = new Set(list.filter((d) => !d.scope).map((d) => d.event.id));
  return list.flatMap((d) => {
    if (!withFinal.has(d.event.id)) return [d];
    if (d.scope) return [];
    const subs = list.filter((x) => x.scope && x.event.id === d.event.id);
    return subs.length ? [...subs, { ...d, finalResults: true }] : [d];
  });
}
