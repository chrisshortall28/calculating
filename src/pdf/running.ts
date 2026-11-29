import { orderStillToCome, subEvents, type SubEvent } from '../domain/splits';
import { inSegmentOrder } from '../domain/startOrder';
import type { EventData } from './loadEvent';

/** A place in the running order: an event, or one sub-event of a split event, with the event's data. */
export interface RunningItem {
  d: EventData;
  sub: SubEvent;
}

/**
 * The events' sub-events in running order (an event that isn't split is one sub-event, at the event's place).
 * `only` keeps just those places (`Slot` ids).
 */
export function inRunningOrder(events: readonly EventData[], only?: ReadonlySet<string>): RunningItem[] {
  return events
    .flatMap((d) => subEvents(d.event, d.segments).map((sub) => ({ d, sub })))
    .filter(({ sub }) => !only || only.has(sub.id))
    .sort((a, b) => a.sub.order - b.sub.order || a.sub.index - b.sub.index);
}

/** Whether the sub-event is the event's last, where its final results belong. */
export const isLastSubEvent = (sub: Pick<SubEvent, 'index' | 'count'>) => sub.index === sub.count - 1;

/**
 * The event as one sub-event of it is skated, for the programme: only that sub-event's parts, its skaters in
 * the order they skate its first part, and its label. The event itself when it isn't split.
 */
export function subEventView(d: EventData, sub: SubEvent): EventData {
  if (sub.count < 2) return d;
  const first = sub.segments[0];
  const order = first ? inSegmentOrder(d.rows, first.id, 0, d.partOrders) : d.rows;
  // A rotating start is given by start-order position, so keep the rows' positions for those parts.
  const reordered = order.some((r, i) => r !== d.rows[i]);
  return {
    ...d,
    // On the sub-event's own day.
    event: { ...d.event, day: sub.day },
    segments: sub.segments,
    rows: order,
    firstSkaters: reordered ? new Map() : d.firstSkaters,
    subEvent: {
      id: sub.id,
      label: sub.label,
      index: sub.index,
      count: sub.count,
      ...(orderStillToCome(d.event, sub) && {
        orderAfter: subEvents(d.event, d.segments)[sub.index - 1]!.label,
      }),
    },
  };
}
