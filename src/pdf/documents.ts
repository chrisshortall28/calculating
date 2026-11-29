import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { dayDate, eventDay, formatDateRange, parseDate } from '../domain/days';
import { entryHeading } from '../domain/entryName';
import { eventTitle } from '../domain/eventTitle';
import { factorSummary, markKeyLabel } from '../domain/segments';
import { swapsText, type SeatSwap } from '../domain/panels';
import { inSegmentOrder } from '../domain/startOrder';
import { formatTenths } from '../marks/parseMark';
import {
  bTotalsUsed,
  explainJudgeTie,
  smvUsed,
  explainStep,
  formatRuleValue,
  formatSum,
  formatVictories,
  ordinalLabel,
  RULES,
  ruleLabel,
  type PlacementRule,
} from '../scoring';
import type { Competition } from '../domain/types';
import type { EventData } from './loadEvent';
import { inRunningOrder } from './running';
import { colourBand, entryNameText, eventBand, palette, ruledTable, tableHeadingStyle } from './theme';

const styles: TDocumentDefinitions['styles'] = {
  comp: { fontSize: 10, color: '#555' },
  title: { fontSize: 16, bold: true, margin: [0, 2, 0, 8] },
  h2: { fontSize: 12, bold: true, margin: [0, 10, 0, 4] },
  th: { bold: true, fontSize: 9, fillColor: '#eeeeee', alignment: 'center' },
  small: { fontSize: 8, color: '#555' },
  progTh: tableHeadingStyle,
};

/** Results and skating order tables: the programme's lightly ruled tables, in the competition's colours. */
export function clubTable(d: Pick<EventData, 'competition'>) {
  return ruledTable(d.competition);
}

/** Competition name, the date the event is skated (its day's) and venue. */
export function compLine(d: Pick<EventData, 'competition' | 'event'>) {
  return sharedCompLine([d]);
}

/**
 * Competition line for pages shared by several events: the date of their day if they are all on one, or the
 * competition's range of dates.
 */
function sharedCompLine(events: Pick<EventData, 'competition' | 'event'>[]) {
  const c = events[0]!.competition;
  const days = new Set(events.map((d) => eventDay(d.event, c)));
  const date =
    days.size === 1 ? parseDate(dayDate(c, [...days][0]!))?.toLocaleDateString() : formatDateRange(c);
  return [c.name, date, c.venue].filter(Boolean).join(' · ');
}

/** Competition line and event title, for the judge sheets. */
function header(d: EventData, subtitle?: string): Content[] {
  return [
    { text: compLine(d), style: 'comp' },
    { text: eventTitle(d.event) + (subtitle ? ` — ${subtitle}` : ''), style: 'title' },
  ];
}

/**
 * Competition line, then the event's title bar (its number and title, with an optional line under the title);
 * pages that share several events show the competition once, in the page header.
 */
export function eventHeader(
  d: EventData,
  title: string,
  subtitle?: string,
  withCompetition = true,
): Content[] {
  return [
    ...(withCompetition ? [{ text: compLine(d), style: 'comp', margin: [0, 0, 0, 5] } as Content] : []),
    { stack: [eventBand(d.competition, { number: d.number, title, subtitle })], margin: [0, 0, 0, 8] },
  ];
}

// ---------------------------------------------------------------------------
// Judge sheets: one page per judge with empty boxes for handwritten marks.
// ---------------------------------------------------------------------------

interface Official {
  role: 'Judge' | 'Referee';
  label: string; // "J1"… for judges, "" for the referee
  name: string; // always blank: the name is written in by hand
}

/** Most dances one landscape sheet can hold while leaving the Comments columns room to write in. */
const DANCES_PER_SHEET = 4;

/** Entries one landscape sheet lists in a column; a single dance's sheet with more takes a second column. */
export const ROWS_PER_COLUMN = 12;

/** Splits the dances into as few sheets as fit, sharing them out evenly (5 dances → 3 + 2). */
function sheetParts<T>(segments: T[]): T[][] {
  const count = Math.ceil(segments.length / DANCES_PER_SHEET);
  const size = Math.ceil(segments.length / count);
  return Array.from({ length: count }, (_, i) => segments.slice(i * size, (i + 1) * size));
}

/** Landscape sheet: each dance gets a wide Comments column followed by its mark column(s) — Mark
 * for a compulsory dance, A and B for the free dance; Total points and Place sit on the far right.
 * An event with more dances than fit takes several sheets per official, with the totals on the last. */
function judgeSheetPage(
  d: EventData,
  { role, label, name }: Official,
  segments: EventData['segments'],
  part: {
    index: number;
    count: number;
    /** Heading subtitle; defaults to "Sheet 1 of 2" when the event takes several sheets. */ label?: string;
    /** Show Total points and Place (default: on the last sheet). */ totals?: boolean;
    /** The entries this sheet lists (default: all); the rest of a long event continues on another sheet. */
    rows?: [from: number, to: number];
    /** Lay a long list out as two side-by-side tables, the overflow on the right. */
    twoColumns?: boolean;
  },
): Content[] {
  const MARK_WIDTH = 38;
  const isLast = part.totals ?? part.index === part.count - 1;
  const partLabel = part.label ?? (part.count > 1 ? `Sheet ${part.index + 1} of ${part.count}` : undefined);
  const columns = segments.map((s) => ({
    name: s.name,
    subs: [
      { label: 'Comments', width: '*' as const, segmentId: s.id },
      ...s.markKeys.map((k) => ({
        label: markKeyLabel(k) || 'Mark',
        width: MARK_WIDTH,
        segmentId: undefined,
      })),
    ],
  }));
  const subCols = columns.flatMap((c) => c.subs);

  const headRow1 = (): TableCell[] => [
    { text: '#', style: 'th', rowSpan: 2 },
    { text: entryHeading[d.event.entryType], style: 'th', rowSpan: 2, alignment: 'left' },
    ...columns.flatMap((c) => {
      const cells: TableCell[] = [{ text: c.name, style: 'th', colSpan: c.subs.length }];
      for (let i = 1; i < c.subs.length; i++) cells.push({});
      return cells;
    }),
    ...(isLast
      ? [
          { text: 'Total points', style: 'th', rowSpan: 2 },
          { text: 'Place', style: 'th', rowSpan: 2 },
        ]
      : []),
  ];
  const headRow2 = (): TableCell[] => [
    {},
    {},
    ...subCols.map((s) => ({ text: s.label, style: 'th' })),
    ...(isLast ? [{}, {}] : []),
  ];
  const [from, to] = part.rows ?? [0, d.rows.length];
  // A sheet for one dance or figure of a rotating event lists the skaters from that part's first skater,
  // numbered 1, 2, 3… as skated; a sheet with several parts keeps the start order and marks each first skater.
  const firstIndex = segments.length === 1 ? (d.firstSkaters.get(segments[0]!.id) ?? 0) : 0;
  const ordered = inSegmentOrder(
    d.rows.map((row, index) => ({ row, index })),
    segments.length === 1 ? segments[0]!.id : '',
    firstIndex,
    d.partOrders,
  );
  const entryRow = (r: EventData['rows'][number], i: number, position: number): TableCell[] => [
    {
      text: String(position),
      alignment: 'center' as const,
      margin: [0, 9, 0, 9] as [number, number, number, number],
    },
    {
      stack: [
        { text: entryNameText(r), bold: true },
        { text: [r.club, r.members].filter(Boolean).join(' · '), style: 'small' },
      ],
    },
    // With a rotating start order the first skater's Comments box says so.
    ...subCols.map((c) =>
      c.segmentId !== undefined && d.firstSkaters.get(c.segmentId) === i
        ? { text: 'Skates First', style: 'small', bold: true }
        : { text: '' },
    ),
    ...(isLast ? [{ text: '' }, { text: '' }] : []),
  ];
  const entryTable = (start: number, end: number, nameWidth: number): Content => ({
    table: {
      headerRows: 2,
      dontBreakRows: true,
      // The Comments columns share the spare width.
      widths: [18, nameWidth, ...subCols.map((s) => s.width), ...(isLast ? [44, 34] : [])],
      body: [
        headRow1(),
        headRow2(),
        ...ordered.slice(start, end).map((o, k) => entryRow(o.row, o.index, start + k + 1)),
      ],
    },
  });
  const split = part.twoColumns && to - from > ROWS_PER_COLUMN ? from + ROWS_PER_COLUMN : undefined;

  return [
    ...header(d, partLabel),
    {
      columns: [
        {
          text: [
            { text: `${role}: `, bold: true },
            [label, name || '______________________________'].filter(Boolean).join('  '),
          ],
        },
        {
          text: `Marks out of 10.0, one decimal place · ${d.rows.length} entries`,
          alignment: 'right',
          style: 'comp',
        },
      ],
      margin: [0, 0, 0, 8],
    },
    split === undefined
      ? entryTable(from, to, 130)
      : {
          columns: [entryTable(from, split, 130), entryTable(split, to, 130)],
          columnGap: 14,
        },
  ];
}

export interface JudgeSheetOptions {
  /** `combined` (default): as many parts as fit on each sheet; `perPart`: a sheet for each dance, figure or programme. */
  layout?: 'combined' | 'perPart';
  /** Only these parts (segment ids), for a single event; default all. A combined sheet then has no totals. */
  segmentIds?: ReadonlySet<string>;
  /** Only these places in the running order (`Slot` ids: events and sub-events); default all. */
  parts?: ReadonlySet<string>;
  /** Unnamed judges' sheets when an event has no judges yet. */
  blankCount?: number;
}

/**
 * One sheet per judge on the panel (or `blankCount` unnamed sheets if no judges are assigned
 * yet), followed by a sheet for the referee (unnamed if no referee is assigned yet).
 */
export function judgeSheets(events: EventData[], options: JudgeSheetOptions = {}): Content[] {
  const { layout = 'combined', segmentIds, parts: places, blankCount = 3 } = options;
  const pages: Content[][] = [];
  // In running order: a split event's later sub-events have their sheets at their own places.
  for (const { d, sub } of inRunningOrder(events, places)) {
    if (sub.segments.length === 0) continue;
    const wanted = (s: { id: string }) =>
      sub.segments.some((g) => g.id === s.id) && (!segmentIds || segmentIds.has(s.id));
    const officials: Official[] = d.judges.length
      ? d.judges.map((_, i) => ({ role: 'Judge', label: `J${i + 1}`, name: '' }))
      : Array.from({ length: blankCount }, (_, i) => ({ role: 'Judge', label: `J${i + 1}`, name: '' }));
    officials.push({ role: 'Referee', label: '', name: '' });
    const compulsory = d.segments.filter((s) => s.kind === 'compulsory').length;
    if (layout === 'perPart') {
      // One sheet per dance, figure or programme, with no totals (CIPA places only the whole event).
      for (const o of officials)
        d.segments.forEach((seg, i) => {
          if (!wanted(seg)) return;
          // Compulsory parts say which one they are of the event, so the judge can't mix the sheets up.
          const noun = d.event.discipline === 'figures' ? 'Figure' : 'Dance';
          const number = seg.kind === 'compulsory' ? ` (${noun} ${i + 1} of ${compulsory})` : '';
          // Two columns hold twice as many entries; a longer event carries on to another sheet.
          const sheets = Math.ceil(d.rows.length / (2 * ROWS_PER_COLUMN)) || 1;
          for (let s = 0; s < sheets; s++)
            pages.push(
              judgeSheetPage(d, o, [seg], {
                index: 0,
                count: 1,
                label: `${seg.name}${number}${sheets > 1 ? ` · Sheet ${s + 1} of ${sheets}` : ''}`,
                totals: false,
                rows: [s * 2 * ROWS_PER_COLUMN, Math.min(d.rows.length, (s + 1) * 2 * ROWS_PER_COLUMN)],
                twoColumns: true,
              }),
            );
        });
      continue;
    }
    const chosen = d.segments.filter(wanted);
    if (chosen.length === 0) continue;
    const parts = sheetParts(chosen);
    // Totals add up every part, so they are left off when only some parts are printed, and a split event's
    // sheets (one set per sub-event) have none.
    const partial = chosen.length < d.segments.length;
    const sheet = (index: number) =>
      sub.count < 2
        ? undefined
        : `${sub.label}${parts.length > 1 ? ` · Sheet ${index + 1} of ${parts.length}` : ''}`;
    for (const o of officials)
      parts.forEach((segments, index) =>
        pages.push(
          judgeSheetPage(d, o, segments, {
            index,
            count: parts.length,
            ...(partial && { totals: false }),
            ...(sub.count > 1 && { label: sheet(index) }),
          }),
        ),
      );
  }
  return withPageBreaks(pages);
}

type Officials = Pick<EventData, 'judges' | 'referee'> & {
  assistantReferee?: EventData['assistantReferee'];
  /** Judges who sit in a seat for only some parts. */
  swaps?: SeatSwap[];
};

const judgesText = (d: Officials) =>
  d.judges
    .map((j, i) => {
      const others = swapsText(d.swaps, i + 1);
      return `J${i + 1} ${j.name}${others ? ` (${others})` : ''}`;
    })
    .join(', ') || '—';
const refereeText = (d: Officials) => d.referee?.name ?? '—';

/** "Judges: J1 A, J2 B, J3 C · Referee: D" (referee shown as "—" if not assigned), then "· Assistant referee: E" when there is one */
export function officialsLine(d: Officials): string {
  return `Judges: ${judgesText(d)} · Referee: ${refereeText(d)}${d.assistantReferee ? ` · Assistant referee: ${d.assistantReferee.name}` : ''}`;
}

/** The event's officials as labelled lines, under the results table. */
function officialsBlock(d: Officials): Content {
  const row = (label: string, value: string) => [{ text: label, bold: true }, { text: value }];
  return {
    table: {
      widths: [88, '*'],
      body: [
        row('Judges', judgesText(d)),
        row('Referee', refereeText(d)),
        ...(d.assistantReferee ? [row('Assistant referee', d.assistantReferee.name)] : []),
      ],
    },
    layout: 'noBorders',
    margin: [0, 8, 0, 0],
  };
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

/**
 * - `standard`: placings with points (total sums), majority victories, the tie-break rule and each judge's ranking
 * - `withMarks`: three pages per event: the standard results; the table of victories and how each tie was
 *   resolved; every judge's marks in one table
 * - `guest`: for events with guest judges — placings only, no scores or tie-break rules
 */
export type ResultsStyle = 'standard' | 'withMarks' | 'guest';

/**
 * How tightly a with-marks event is set, 0 (roomiest) to `MAX_DENSITY`: smaller type and padding, so a
 * large event's results, table of victories and marks each still fit on one page. `printResults` picks
 * the roomiest that fits each event.
 */
export const MAX_DENSITY = 3;
const at = (level: number, values: number[]) => values[Math.min(level, values.length - 1)]!;

/** A table layout with its cell padding set to `v` (top and bottom) and `h` (left and right). */
const padded = <L extends object>(layout: L, v: number, h = 4) => ({
  ...layout,
  paddingTop: () => v,
  paddingBottom: () => v,
  paddingLeft: () => h,
  paddingRight: () => h,
});

function resultsTable(d: EventData, placingsOnly: boolean, density = 0): Content {
  const { result } = d;
  const name = new Map(d.rows.map((r) => [r.id, r]));
  const center = 'center' as const;
  const { th, layout } = clubTable(d);
  const { ink } = palette(d.competition);
  // Place, Entry, Club, then Points, Majority victories, Rule and each judge's ranking (the
  // guest style has none of those).
  const body: TableCell[][] = [
    [
      th('Place'),
      th(entryHeading[d.event.entryType], { alignment: 'left' }),
      th('Club', { alignment: 'left' }),
      ...(placingsOnly
        ? []
        : [th('Points'), th('Majority victories'), th('Rule'), ...d.judges.map((_, i) => th(`J${i + 1}`))]),
    ],
    ...result.overall.map((o) => {
      const r = name.get(o.entryId)!;
      return [
        {
          text: `${o.place}${o.tied ? '=' : ''}`,
          bold: true,
          alignment: center,
          fontSize: at(density, [12, 11, 10, 9]),
          color: ink,
        },
        {
          stack: [
            { text: entryNameText(r), bold: true },
            ...(r.members ? [{ text: r.members, style: 'small' }] : []),
          ],
        },
        r.club,
        ...(placingsOnly
          ? []
          : [
              { text: formatSum(o.totalSum), alignment: center },
              { text: formatVictories(o.majorityVictories), bold: true, alignment: center },
              { text: o.rule === '5' ? '' : ruleLabel(o.rule), alignment: center, color: '#555' },
              ...o.judgeRanks.map((rank) => ({ text: String(rank), alignment: center, color: '#555' })),
            ]),
      ];
    }),
  ];
  return {
    table: {
      headerRows: 1,
      widths: placingsOnly ? [34, '*', 180] : [34, '*', 90, 44, 52, 58, ...d.judges.map(() => 22)],
      body,
    },
    layout: density ? padded(layout, at(density, [4, 2.5, 1.5, 1])) : layout,
    ...(density ? { fontSize: at(density, [10, 9, 8, 7]) } : {}),
  };
}

/** Key to the rule numbers used in an event's Rule column, e.g. "Tie-break rules: 6B separate victories · 8 tie". */
function ruleKey(d: EventData): Content[] {
  const used = [...new Set(d.result.overall.map((o) => o.rule))].filter((r) => r !== '5');
  if (used.length === 0) return [];
  const order: PlacementRule[] = ['6A', '6B', '7B', '7C', '7A', '8'];
  used.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  // 7B names whose B marks: "free dance B marks", "free programme, then short programme B marks".
  const keyName = (r: PlacementRule) =>
    r === '7B'
      ? `${d.result.tieBreakMarks.map((t) => t.label).join(', then ')} B marks`
      : RULES[r].name.toLowerCase();
  return [
    {
      text: `CIPA tie-break rules: ${used.map((r) => `${ruleLabel(r)} ${keyName(r)}`).join(' · ')}`,
      style: 'small',
      margin: [0, 3, 0, 0],
    },
  ];
}

/** The table of victories' MV, S.M.V., Total B scores, TV, Total and Pl columns. */
const TOTALS_WIDTHS = [20, 26, 42, 20, 30, 18];

/** Usable width of a landscape A4 page between the margins. */
const LANDSCAPE_WIDTH = 842 - 72;

const VICTORY_FILL = '#e8f0fb';
const VICTORY_SELF_FILL = '#6b6b6b';

/** CIPA master chart: judges' rankings, then each entry's judge victories over every other entry. */
function victoriesTable(d: EventData, density = 0): Content[] {
  const { result } = d;
  const rowOf = new Map(result.overall.map((o) => [o.entryId, o]));
  const judgeCount = d.judges.length;
  const bTotals = bTotalsUsed(result.steps);
  const smv = smvUsed(result.steps);
  const { th: spacedTh, layout } = clubTable(d);
  // The columns are narrow, so their headings are not letter-spaced.
  const th = (text: string, extra: Record<string, unknown> = {}) =>
    spacedTh(text, { characterSpacing: 0, ...extra });
  const center = 'center' as const;
  // Rows and columns run in placing order; the # and v labels keep each entry's number (skating order).
  const numbered = d.rows.map((r, i) => ({ r, n: i + 1 }));
  const byPlace = result.overall.map((o) => numbered.find((x) => x.r.id === o.entryId)!);
  const head: TableCell[] = [
    th('#'),
    th(entryHeading[d.event.entryType], { alignment: 'left' }),
    ...d.judges.map((_, i) => th(`J${i + 1}`)),
    ...byPlace.map(({ n }) => th(`v${n}`, { fillColor: VICTORY_FILL })),
    th('MV'),
    th('S.M.V.'),
    th('Total B scores'),
    th('TV'),
    th('Total'),
    th('Pl'),
  ];
  const rows: TableCell[][] = byPlace.map(({ r, n }) => {
    const o = rowOf.get(r.id)!;
    return [
      { text: String(n), alignment: center, color: '#555' },
      { text: entryNameText(r) },
      ...o.judgeRanks.map((rank) => ({ text: String(rank), alignment: center })),
      ...byPlace.map(({ r: other }) => {
        const v = result.victories.get(r.id)!.get(other.id);
        return v === undefined
          ? { text: '', fillColor: VICTORY_SELF_FILL }
          : {
              text: formatVictories(v),
              fillColor: VICTORY_FILL,
              alignment: center,
              bold: v * 2 > judgeCount,
              color: v * 2 > judgeCount ? '#000' : '#777',
            };
      }),
      { text: formatVictories(o.majorityVictories), alignment: center, bold: true },
      { text: smv.has(r.id) ? formatVictories(smv.get(r.id)!) : '', alignment: center },
      {
        text: (bTotals.get(r.id) ?? []).map((b) => formatRuleValue('7B', b.value)).join(' / '),
        alignment: center,
      },
      { text: formatVictories(o.totalVictories), alignment: center },
      { text: formatSum(o.totalSum), alignment: center, bold: true },
      { text: `${o.place}${o.tied ? '=' : ''}`, alignment: center, bold: true },
    ];
  });
  const factors = factorSummary(d.event);
  // The victory columns share what the page has left once the name column has room for a name.
  const pad = at(density, [4, 3, 2, 1.5]);
  const judgeWidth = d.judges.length > 5 ? 18 : 26;
  const columns = 2 + d.judges.length + d.rows.length + TOTALS_WIDTHS.length;
  const left =
    LANDSCAPE_WIDTH -
    12 -
    110 -
    d.judges.length * judgeWidth -
    TOTALS_WIDTHS.reduce((a, b) => a + b, 0) -
    columns * 2 * pad;
  const vWidth = Math.max(9, Math.min(16, Math.floor(left / Math.max(d.rows.length, 1))));
  return [
    { text: 'Table of Victories', style: 'h2', margin: [0, 0, 0, 4] },
    ...(factors
      ? [
          {
            text: `Each judge’s sum multiplies each part’s marks by its factor: ${factors}.`,
            style: 'small',
            margin: [0, 0, 0, 3],
          } as Content,
        ]
      : []),
    {
      table: {
        headerRows: 1,
        widths: [12, '*', ...d.judges.map(() => judgeWidth), ...d.rows.map(() => vWidth), ...TOTALS_WIDTHS],
        body: [head, ...rows],
      },
      layout: padded(layout, at(density, [4, 2.5, 1.5, 1]), pad),
      fontSize: Math.max(5, (d.rows.length > 20 ? 6 : d.rows.length > 12 ? 7 : 8) - density * 0.5),
    } as Content,
    {
      text: `Each judge’s ranking of the entry, then its judge victories over every other (v1 = entry 1…). Bold: majority victory (${result.majority} of ${judgeCount} judges). MV majority victories · TV total victories.`,
      style: 'small',
      margin: [0, 3, 0, 0],
    },
  ];
}

/** Where a landscape page's content ends: its height less the bottom margin. */
const LANDSCAPE_BOTTOM = 595 - 40;
const NOTES_GAP = 18;
/** The tie notes' block, which `fittedResultsDocument` finds on the page to learn the room left for it. */
const NOTES_ID = 'tie-notes';

/**
 * Rough room left under an event's table of victories when it has not been measured: the page less the
 * title bar, the table's rows and the notes under it.
 */
function estimatedNotesSpace(d: EventData, density: number) {
  const size = Math.max(5, (d.rows.length > 20 ? 6 : d.rows.length > 12 ? 7 : 8) - density * 0.5);
  const row = size * 1.17 + 2 * at(density, [4, 2.5, 1.5, 1]);
  const top = 36 + 75 + 18 + (factorSummary(d.event) ? 13 : 0);
  return LANDSCAPE_BOTTOM - top - (d.rows.length + 2) * row - 26;
}

/**
 * How each tie on majority victories was resolved, and any equal sums from one judge (rule 3), in
 * columns under the table of victories: the first filled down to the foot of the page (`space`, in
 * points) before the next is begun. `heights` are the blocks' measured heights (`notesMeasureDocument`);
 * without them they are estimated.
 */
function tieNotes(
  d: EventData,
  density = 0,
  space = estimatedNotesSpace(d, density),
  heights?: number[],
): Content[] {
  const { blocks, count } = noteBlocks(d, density);
  if (blocks.length === 0) return [];
  // Fill each column down the page before starting the next; the last takes whatever is left. Estimated
  // heights keep some room in hand.
  const room = Math.max(space - 4, 0) * (heights ? 1 : 0.92);
  const columns: Content[][] = Array.from({ length: count }, () => []);
  let column = 0;
  let used = 0;
  blocks.forEach((b, i) => {
    const height = heights?.[i] ?? b.height;
    if (used > 0 && used + height > room && column < count - 1) {
      column++;
      used = 0;
    }
    columns[column]!.push(b.content);
    used += height;
  });
  return [
    {
      id: NOTES_ID,
      columns: columns.map((stack) => (stack.length ? { stack } : { text: '' })),
      columnGap: NOTES_GAP,
      margin: [0, 4, 0, 0],
    } as Content,
  ];
}

/** The tie notes one after another in a single column on a very tall page, for measuring each one's height. */
function notesMeasureDocument(d: EventData, density: number): TDocumentDefinitions | undefined {
  const { blocks, columnWidth } = noteBlocks(d, density);
  if (blocks.length === 0) return undefined;
  return {
    ...document([
      ...blocks.map((b, i) => ({ stack: [b.content], id: `note-${i}` })),
      { text: ' ', id: `note-${blocks.length}` },
    ]),
    pageSize: { width: columnWidth + 72, height: 14400 },
    pageOrientation: 'portrait',
  };
}

/** The tie notes' blocks, each with an estimate of its height, and the columns they go in. */
function noteBlocks(d: EventData, density: number) {
  const name = (id: string) => d.rows.find((r) => r.id === id)?.name ?? '?';
  const judge = (id: string) => `J${d.judges.findIndex((j) => j.id === id) + 1}`;
  const ties = d.result.steps.filter((s) => s.rule !== '5');
  // Two columns, three when the event is set tightest.
  const count = density >= 2 ? 3 : 2;
  const columnWidth = (LANDSCAPE_WIDTH - NOTES_GAP * (count - 1)) / count;
  const headingSize = at(density, [12, 11, 10, 9]);
  const titleSize = at(density, [9, 8, 7.5, 7]);
  const smallSize = at(density, [8, 7.5, 7, 6.5]);
  const gap = at(density, [3, 2, 1.5, 1]);
  // A text's height in points, wrapped to the column (Roboto averages about half an em a character).
  const tall = (text: string, size: number) =>
    Math.ceil((text.length * size * 0.52) / columnWidth) * size * 1.17;
  const headingHeight = headingSize * 1.17 + 9;
  // Each block with its height, roughly, to fill the columns in turn.
  const blocks: { content: Content; height: number }[] = [];
  const heading = (text: string) =>
    ({ text, style: 'h2', fontSize: headingSize, margin: [0, 6, 0, 3] }) as Content;
  const small = (text: string) => ({ text, style: 'small', fontSize: smallSize });
  ties.forEach((s, i) => {
    const lines = explainStep(s, name);
    const title = `${ordinalLabel(s.place)}${s.entryIds.length > 1 ? '=' : ''} ${s.entryIds.map(name).join(', ')}`;
    blocks.push({
      height:
        (i === 0 ? headingHeight : 0) +
        tall(`${title} — rule ${ruleLabel(s.rule)}`, titleSize) +
        lines.reduce((h, line) => h + tall(line, smallSize), 0) +
        gap,
      content: {
        stack: [
          ...(i === 0 ? [heading('How ties were resolved')] : []),
          {
            text: [{ text: title, bold: true }, ` — rule ${ruleLabel(s.rule)}`],
            fontSize: titleSize,
          },
          ...lines.map(small),
        ],
        margin: [0, 0, 0, gap],
      },
    });
  });
  d.result.judgeTies.forEach((t, i) => {
    const text = explainJudgeTie(t, name, judge);
    blocks.push({
      height: (i === 0 ? headingHeight : 0) + tall(text, smallSize),
      content: {
        stack: [...(i === 0 ? [heading('Equal sums from one judge (rule 3)')] : []), small(text)],
      },
    });
  });
  return { blocks, count, columnWidth };
}

/** Width of the marks table's Place column ("10=" fits). */
const MARKS_PLACE_WIDTH = 22;

/**
 * Every judge's marks in one table: a row per entry in placing order, with its place, and a group of
 * columns per part with a column per judge (and per A/B mark).
 */
function marksTable(d: EventData, density = 0): Content[] {
  const { th: spacedTh, layout } = clubTable(d);
  const th = (text: string, extra: Record<string, unknown> = {}) =>
    spacedTh(text, { characterSpacing: 0, ...extra });
  const anyMulti = d.segments.some((s) => s.markKeys.length > 1);
  const headerRows = anyMulti ? 3 : 2;
  const perSeg = (s: EventData['segments'][number]) => d.judges.length * s.markKeys.length;
  const markCols = d.segments.reduce((n, s) => n + perSeg(s), 0);
  // Narrow the padding and type as the columns multiply, leaving the name column at least 120pt.
  const pad = markCols > 24 ? 1.5 : markCols > 14 ? 2.5 : 4;
  const fontSize = markCols > 30 ? 6.5 : markCols > 20 ? 7.5 : 9;
  const markWidth = Math.min(
    32,
    Math.floor((LANDSCAPE_WIDTH - MARKS_PLACE_WIDTH - 120 - 4 * pad) / markCols) - 2 * pad,
  );
  const center = 'center' as const;
  const blank = {};
  const row1: TableCell[] = [
    th('Place', { rowSpan: headerRows }),
    th(entryHeading[d.event.entryType], { rowSpan: headerRows, alignment: 'left' }),
    ...d.segments.flatMap((s) => [
      th(s.name, { colSpan: perSeg(s) }),
      ...Array.from({ length: perSeg(s) - 1 }, () => blank),
    ]),
  ];
  const row2: TableCell[] = [
    blank,
    blank,
    ...d.segments.flatMap((s) =>
      d.judges.flatMap((_, ji) => [
        th(`J${ji + 1}`, {
          colSpan: s.markKeys.length,
          ...(anyMulti && s.markKeys.length === 1 ? { rowSpan: 2 } : {}),
        }),
        ...Array.from({ length: s.markKeys.length - 1 }, () => blank),
      ]),
    ),
  ];
  const row3: TableCell[] = [
    blank,
    blank,
    ...d.segments.flatMap((s) =>
      d.judges.flatMap(() =>
        s.markKeys.length === 1 ? [blank] : s.markKeys.map((k) => th(markKeyLabel(k))),
      ),
    ),
  ];
  const rowOf = new Map(d.rows.map((r) => [r.id, r]));
  const rows: TableCell[][] = d.result.overall.map((o) => [
    { text: `${o.place}${o.tied ? '=' : ''}`, alignment: center, bold: true },
    { text: entryNameText(rowOf.get(o.entryId)!) },
    ...d.segments.flatMap((s) =>
      d.judges.flatMap((j) =>
        s.markKeys.map((k) => ({ text: formatTenths(d.mark(k, j.id, o.entryId)), alignment: center })),
      ),
    ),
  ]);
  // A line before each part's group of columns.
  const starts = new Set<number>();
  let col = 2;
  for (const s of d.segments) {
    starts.add(col);
    col += perSeg(s);
  }
  return [
    { text: 'Judges’ Marks', style: 'h2', margin: [0, 0, 0, 4] },
    {
      table: {
        headerRows,
        widths: [MARKS_PLACE_WIDTH, '*', ...Array.from({ length: markCols }, () => markWidth)],
        body: [row1, row2, ...(anyMulti ? [row3] : []), ...rows],
      },
      layout: {
        ...layout,
        vLineWidth: (i: number) => (starts.has(i) ? 0.75 : 0),
        vLineColor: () => '#bbbbbb',
        paddingLeft: () => pad,
        paddingRight: () => pad,
        paddingTop: () => at(density, [4, 2.5, 1.5, 1]),
        paddingBottom: () => at(density, [4, 2.5, 1.5, 1]),
      },
      fontSize: fontSize - density * 0.5,
    } as Content,
  ];
}

/** Standard and guest results fit several events per page; with-marks gets three pages per event. */
const sharesPages = (style: ResultsStyle) => style !== 'withMarks';

/**
 * Each complete event's results. With marks, an event has three pages, each under its title bar: the
 * results and officials; the table of victories with how each tie was resolved; every judge's marks.
 * `fit` sets how tightly each with-marks event is set (see `EventFit`).
 */
export function resultsPages(
  events: EventData[],
  style: ResultsStyle,
  fit: (d: EventData) => EventFit = () => ({ density: 0 }),
): Content[] {
  const complete = events.filter((d) => d.result.complete);
  const header = (d: EventData, page?: string) =>
    eventHeader(
      d,
      d.event.name + (d.scope ? ` — ${d.scope.label}` : ''),
      [d.scope && `Results for ${d.scope.basedOn.join(', ')}`, d.finalResults && 'Final Results', page]
        .filter(Boolean)
        .join(' · ') || undefined,
      !sharesPages(style),
    );
  const results = (d: EventData, level = 0): Content[] => [
    resultsTable(d, style === 'guest', level),
    ...(style === 'guest' ? [] : ruleKey(d)),
    officialsBlock(d),
  ];
  if (style === 'withMarks')
    return withPageBreaks(
      complete.flatMap((d) => {
        const { density: level, notesSpace, noteHeights } = fit(d);
        return [
          [...header(d), ...results(d, level)],
          [
            ...header(d, 'Table of victories'),
            ...victoriesTable(d, level),
            ...tieNotes(d, level, notesSpace, noteHeights),
          ],
          [...header(d, 'Judges’ marks'), ...marksTable(d, level)],
        ];
      }),
    );
  const pages = complete.map((d): Content[] => [...header(d), ...results(d)]);
  // Shorter results share pages: events follow on in order, each kept whole (moved to the next page
  // rather than split). An event taller than a whole page still has to break.
  return pages.map((content, i) => ({
    stack: content,
    unbreakable: true,
    ...(i > 0 ? { margin: [0, 24, 0, 0] as [number, number, number, number] } : {}),
  }));
}

function withPageBreaks(pages: Content[][]): Content[] {
  return pages.map((content, i) => ({
    stack: content,
    ...(i > 0 ? { pageBreak: 'before' as const } : {}),
  }));
}

/** Results with marks are landscape, to give the table of victories room, and so are a single event's
 * results in any style (stapled to its landscape judge sheets). Other results for several events are portrait. */
export function resultsDocument(
  events: EventData[],
  style: ResultsStyle,
  singleEvent = false,
  fit?: (d: EventData) => EventFit,
): TDocumentDefinitions {
  const first = events[0];
  return document(
    resultsPages(events, style, fit),
    singleEvent || style === 'withMarks',
    sharesPages(style) && first ? sharedCompLine(events) : undefined,
    true,
    first?.competition,
  );
}

/**
 * How a with-marks event is set: its `density`, the room in points under its table of victories for the
 * tie notes, and each note's height (both estimated when not given).
 */
export type EventFit = { density: number; notesSpace?: number; noteHeights?: number[] };

/**
 * `resultsDocument`, with each with-marks event set as roomily as still keeps it to its three pages, by
 * laying it out with `measure` (`measurePdf`): to find where its tie notes start and how tall each is,
 * so they fill one column down the page before the next, then to check it fits. An event too large
 * even at `MAX_DENSITY` is set at that.
 */
export async function fittedResultsDocument(
  events: EventData[],
  style: ResultsStyle,
  singleEvent: boolean,
  measure: (
    doc: TDocumentDefinitions,
  ) => Promise<{ pages: number; starts?: Map<string, { page: number; top: number }> }>,
): Promise<TDocumentDefinitions> {
  if (style !== 'withMarks') return resultsDocument(events, style, singleEvent);
  const fits = new Map<EventData, EventFit>();
  for (const d of events.filter((e) => e.result.complete)) {
    let fit: EventFit = { density: 0 };
    for (let density = 0; density <= MAX_DENSITY; density++) {
      const layout = await measure(resultsDocument([d], style, singleEvent, () => ({ density })));
      const notes = layout.starts?.get(NOTES_ID);
      // The notes start on the table of victories' page, the event's second, if the table fits there.
      fit = { density };
      if (!notes || notes.page !== 2) {
        if (!notes && layout.pages <= 3) break; // no ties to note
        continue;
      }
      const tops = (await measure(notesMeasureDocument(d, density)!)).starts;
      const top = (id: string) => tops?.get(id)?.top;
      const noteHeights = noteBlocks(d, density).blocks.map((_, i) => {
        // Each block ends where the next starts; the last where the marker after it does.
        const [from, to] = [top(`note-${i}`), top(`note-${i + 1}`)];
        return from !== undefined && to !== undefined ? to - from : NaN;
      });
      fit = {
        density,
        notesSpace: LANDSCAPE_BOTTOM - notes.top,
        ...(noteHeights.every(Number.isFinite) && { noteHeights }),
      };
      if ((await measure(resultsDocument([d], style, singleEvent, () => fit))).pages <= 3) break;
    }
    fits.set(d, fit);
  }
  return resultsDocument(events, style, singleEvent, (d) => fits.get(d) ?? { density: 0 });
}

/** Judges' sheets are handed out loose, one or more per official, so they carry no page numbers. */
export function judgeSheetsDocument(
  events: EventData[],
  options: JudgeSheetOptions = {},
): TDocumentDefinitions {
  return document(judgeSheets(events, options), true, undefined, false);
}

/** `pageHeader` is repeated at the top of every page; `colours` puts that competition's colours across the top of each. */
export function document(
  content: Content[],
  landscape = false,
  pageHeader?: string,
  pageNumbers = true,
  colours?: Competition,
): TDocumentDefinitions {
  return {
    pageSize: 'A4',
    pageOrientation: landscape ? 'landscape' : 'portrait',
    pageMargins: [36, pageHeader ? 52 : 36, 36, 40],
    ...(colours && { background: (_page, pageSize) => colourBand(colours, pageSize.width) }),
    ...(pageHeader && {
      header: {
        text: pageHeader,
        style: 'comp',
        margin: [36, 24, 36, 0] as [number, number, number, number],
      },
    }),
    defaultStyle: { fontSize: 10 },
    styles,
    content: content.length ? content : [{ text: 'Nothing to print.' }],
    footer: (page, pages) => ({
      text: 'Created with Podium' + (pageNumbers ? ` · page ${page} of ${pages}` : ''),
      alignment: 'center',
      fontSize: 8,
      color: '#888',
    }),
  };
}
