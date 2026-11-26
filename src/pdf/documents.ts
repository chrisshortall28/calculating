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
  /** Unnamed judges' sheets when an event has no judges yet. */
  blankCount?: number;
}

/**
 * One sheet per judge on the panel (or `blankCount` unnamed sheets if no judges are assigned
 * yet), followed by a sheet for the referee (unnamed if no referee is assigned yet).
 */
export function judgeSheets(events: EventData[], options: JudgeSheetOptions = {}): Content[] {
  const { layout = 'combined', segmentIds, blankCount = 3 } = options;
  const wanted = (s: { id: string }) => !segmentIds || segmentIds.has(s.id);
  const pages: Content[][] = [];
  for (const d of events) {
    if (d.segments.length === 0) continue;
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
    // Totals add up every part, so they are left off when only some parts are printed.
    const partial = chosen.length < d.segments.length;
    for (const o of officials)
      parts.forEach((segments, index) =>
        pages.push(
          judgeSheetPage(d, o, segments, { index, count: parts.length, ...(partial && { totals: false }) }),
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
 * - `withMarks`: standard plus the summary of scores and table of victories, how each tie was
 *   resolved, and every judge's marks for each dance
 * - `guest`: for events with guest judges — placings only, no scores or tie-break rules
 */
export type ResultsStyle = 'standard' | 'withMarks' | 'guest';

function resultsTable(d: EventData, placingsOnly: boolean): Content {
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
        { text: `${o.place}${o.tied ? '=' : ''}`, bold: true, alignment: center, fontSize: 12, color: ink },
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
    layout,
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

const VICTORY_FILL = '#e8f0fb';
const VICTORY_SELF_FILL = '#6b6b6b';

/** CIPA master chart: judges' rankings, then each entry's judge victories over every other entry. */
function victoriesTable(d: EventData, newPage = false): Content[] {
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
  // Kept whole: moved to the next page rather than split (only a table taller than a page still breaks).
  const parts: Content[] = [
    { text: 'Table of Victories', style: 'h2' },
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
        widths: [12, '*', ...d.judges.map(() => 26), 30, ...d.rows.map(() => 16), 20, 26, 42, 20, 30, 18],
        body: [head, ...rows],
      },
      layout,
      fontSize: d.rows.length > 12 ? 6.5 : 8,
    } as Content,
    {
      text: `Each judge’s ranking of the entry, then its judge victories over every other (v1 = entry 1…). Bold: majority victory (${result.majority} of ${judgeCount} judges). MV majority victories · TV total victories.`,
      style: 'small',
      margin: [0, 3, 0, 0],
    },
  ];
  return [{ stack: parts, unbreakable: true, ...(newPage && { pageBreak: 'before' as const }) }];
}

/** How each tie on majority victories was resolved, and any equal sums from one judge (rule 3). */
function tieNotes(d: EventData): Content[] {
  const name = (id: string) => d.rows.find((r) => r.id === id)?.name ?? '?';
  const judge = (id: string) => `J${d.judges.findIndex((j) => j.id === id) + 1}`;
  const ties = d.result.steps.filter((s) => s.rule !== '5');
  const out: Content[] = [];
  if (ties.length)
    out.push(
      { text: 'How ties were resolved', style: 'h2' },
      ...ties.map((s) => ({
        stack: [
          {
            text: [
              {
                text: `${ordinalLabel(s.place)}${s.entryIds.length > 1 ? '=' : ''} ${s.entryIds.map(name).join(', ')}`,
                bold: true,
              },
              ` — rule ${ruleLabel(s.rule)}`,
            ],
            fontSize: 9,
          },
          ...explainStep(s, name).map((line) => ({ text: line, style: 'small' })),
        ],
        margin: [0, 0, 0, 3] as [number, number, number, number],
      })),
    );
  if (d.result.judgeTies.length)
    out.push(
      { text: 'Equal sums from one judge (rule 3)', style: 'h2' },
      ...d.result.judgeTies.map((t) => ({ text: explainJudgeTie(t, name, judge), style: 'small' })),
    );
  return out;
}

function detailTables(d: EventData): Content[] {
  return d.segments.flatMap((seg) => {
    const multi = seg.markKeys.length > 1;
    const { th, layout } = clubTable(d);
    const head: TableCell[] = [
      th(entryHeading[d.event.entryType], { alignment: 'left' }),
      ...d.judges.flatMap((_, ji) =>
        seg.markKeys.map((k) => th(`J${ji + 1}${multi ? ` ${markKeyLabel(k)}` : ''}`)),
      ),
    ];
    const rows: TableCell[][] = d.rows.map((r) => [
      { text: entryNameText(r) },
      ...d.judges.flatMap((j) =>
        seg.markKeys.map((k) => ({
          text: formatTenths(d.mark(k, j.id, r.id)),
          alignment: 'center' as const,
        })),
      ),
    ]);
    return [
      { text: seg.name, style: 'h2' },
      {
        table: {
          headerRows: 1,
          widths: ['*', ...d.judges.flatMap(() => seg.markKeys.map(() => 34))],
          body: [head, ...rows],
        },
        layout,
        fontSize: 9,
      } as Content,
    ];
  });
}

/** Standard and guest results fit several events per page; with-marks gets a page per event. */
const sharesPages = (style: ResultsStyle) => style !== 'withMarks';

/** `victoriesOnNewPage` starts a with-marks event's table of victories on a fresh page. */
export function resultsPages(
  events: EventData[],
  style: ResultsStyle,
  victoriesOnNewPage = false,
): Content[] {
  const pages = events
    .filter((d) => d.result.complete)
    .map((d): Content[] => [
      ...eventHeader(
        d,
        d.event.name + (d.scope ? ` — ${d.scope.label}` : ''),
        d.scope && `Based on ${d.scope.basedOn.join(', ')}`,
        !sharesPages(style),
      ),
      resultsTable(d, style === 'guest'),
      ...(style === 'guest' ? [] : ruleKey(d)),
      officialsBlock(d),
      ...(style === 'withMarks'
        ? [...tieNotes(d), ...victoriesTable(d, victoriesOnNewPage), ...detailTables(d)]
        : []),
    ]);
  if (!sharesPages(style)) return withPageBreaks(pages);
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
 * results in any style (stapled to its landscape judge sheets); there the table of victories starts its
 * own page. Other results for several events are portrait. */
export function resultsDocument(
  events: EventData[],
  style: ResultsStyle,
  singleEvent = false,
): TDocumentDefinitions {
  const first = events[0];
  return document(
    resultsPages(events, style, singleEvent),
    singleEvent || style === 'withMarks',
    sharesPages(style) && first ? sharedCompLine(events) : undefined,
    true,
    first?.competition,
  );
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
