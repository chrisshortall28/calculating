import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { entryHeading } from '../domain/entryName';
import { inSegmentOrder } from '../domain/startOrder';
import { clubTable, document, eventHeader, ROWS_PER_COLUMN } from './documents';
import { entryNameText, palette } from './theme';
import type { EventData } from './loadEvent';
import { inRunningOrder } from './running';

/**
 * The skaters of one dance, figure or programme in the order they skate it, starting from its first skater, numbered
 * 1, 2, 3… in that order (not by start number).
 */
export function skatingOrderOf(d: EventData, segmentId: string) {
  const first = d.firstSkaters.get(segmentId) ?? 0;
  return inSegmentOrder(d.rows, segmentId, first, d.partOrders).map((row, i) => ({ row, number: i + 1 }));
}

function orderTable(d: EventData, order: ReturnType<typeof skatingOrderOf>): Content {
  const entry = d.event.entryType;
  const { th, layout } = clubTable(d);
  const { ink } = palette(d.competition);
  const rows: TableCell[][] = order.map(({ row, number }) => [
    { text: String(number), alignment: 'center', bold: true, color: ink },
    {
      stack: [
        { text: entryNameText(row), bold: true },
        { text: [row.club, row.members].filter(Boolean).join(' · '), style: 'small' },
      ],
    },
  ]);
  return {
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [24, '*'],
      body: [[th('#'), th(entryHeading[entry], { alignment: 'left' })], ...rows],
    },
    layout,
  };
}

/**
 * One page per dance, figure or programme (`segmentIds` picks which; default all), in running order: a split
 * event's later sub-events come at their own places. `parts` keeps only those places (`Slot` ids).
 */
export function skatingOrderPages(
  events: EventData[],
  segmentIds?: ReadonlySet<string>,
  parts?: ReadonlySet<string>,
): Content[][] {
  const pages: Content[][] = [];
  for (const { d, sub } of inRunningOrder(events, parts)) {
    const compulsory = d.segments.filter((s) => s.kind === 'compulsory').length;
    const noun = d.event.discipline === 'figures' ? 'Figure' : 'Dance';
    d.segments.forEach((seg, i) => {
      if (!sub.segments.includes(seg)) return;
      if (segmentIds && !segmentIds.has(seg.id)) return;
      const order = skatingOrderOf(d, seg.id);
      const number = seg.kind === 'compulsory' ? ` (${noun} ${i + 1} of ${compulsory})` : '';
      const split = order.length > ROWS_PER_COLUMN * 2 ? Math.ceil(order.length / 2) : undefined;
      pages.push([
        ...eventHeader(
          d,
          `${d.event.name} — ${seg.name}${number}`,
          `Skating order · ${order.length} ${order.length === 1 ? 'entry' : 'entries'}`,
        ),
        split === undefined
          ? orderTable(d, order)
          : {
              columns: [orderTable(d, order.slice(0, split)), orderTable(d, order.slice(split))],
              columnGap: 14,
            },
      ]);
    });
  }
  return pages;
}

export function skatingOrderDocument(
  events: EventData[],
  segmentIds?: ReadonlySet<string>,
  parts?: ReadonlySet<string>,
): TDocumentDefinitions {
  const pages = skatingOrderPages(events, segmentIds, parts).map((content, i) => ({
    stack: content,
    ...(i > 0 ? { pageBreak: 'before' as const } : {}),
  }));
  return document(pages, false, undefined, false, events[0]?.competition);
}
