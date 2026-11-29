import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { dayCount, dayLabel, eventDay, formatDateRange } from '../domain/days';
import { entryHeading, entryNoun } from '../domain/entryName';
import type { Competition, EntryType } from '../domain/types';
import type { EventData } from './loadEvent';
import { inRunningOrder, subEventView } from './running';
import { coverSwooshes } from './coverSwooshes';
import { colourBand, entryNameText, eventBand, palette, ruledTable, tableHeadingStyle } from './theme';

// A spectators' programme: a club-coloured cover, a welcome page listing the events, then each
// event's skaters in skating order with its dances, and a back cover. It never names the judges or shows marks.
// It is an A5 booklet (the other PDFs are A4), so its type and spacing are set for the smaller page, and
// `bookletProgramme` brings it to a multiple of 4 pages (one folded A4 sheet holds four), so it prints as a
// booklet with no blank pages.

const PAGE = { width: 419.53, height: 595.28 }; // A5 in points
/** The cover artwork is drawn on an A4 page and scaled to fit: the two sizes have the same shape. */
const ART = { width: 595.28, height: 841.89 };
const MARGIN = 32;
const TOP_MARGIN = 44;

type Margins = [number, number, number, number];

/**
 * How the programme fills a booklet: the items (`EVENTS_LIST` or an event's anchor) moved to the top of a new
 * page, and how many Notes pages go before the back cover.
 */
export interface BookletLayout {
  breaks: ReadonlySet<string>;
  notes: number;
}

const FLOWING: BookletLayout = { breaks: new Set(), notes: 0 };

/** Destination id of the list of events, which may start a page of its own. */
export const EVENTS_LIST = 'events-list';

/** The standard welcome, used when the competition has none of its own. */
export function defaultWelcome(c: Competition): string {
  const at = c.venue ? `, ${c.venue}` : '';
  return [
    `Welcome to the ${c.name}${at}, and thank you for coming along to support our skaters.`,
    'The events are listed below in the order they will be skated. The pages that follow show the skaters in each event in their skating order.',
    'Please give every skater a warm round of applause, and enjoy the competition!',
  ].join('\n\n');
}

/** "8 skaters", "1 duo", "3 teams" */
export function entryCount(type: EntryType, count: number): string {
  return `${count} ${entryNoun[type][count === 1 ? 0 : 1]}`;
}

const danceNames = (d: EventData) => d.segments.map((s) => s.name);

/** Longest run of words kept together by `unbroken`; a name in the list of events this long fits on one line. */
const UNBROKEN_CHARS = 40;
const NBSP = String.fromCharCode(0xa0);

/**
 * Joins the words of `text` with non-breaking spaces, in runs of up to `UNBROKEN_CHARS`, so pdfmake draws each run
 * as one piece of text with one link (it adds a link per word otherwise, which Firefox shows as separate links).
 * A longer name can still wrap between runs.
 */
export function unbroken(text: string): string {
  const runs: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const last = runs.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= UNBROKEN_CHARS) {
      runs[runs.length - 1] = last + NBSP + word;
    } else runs.push(word);
  }
  return runs.join(' ');
}

/**
 * "Glide Waltz · Free Dance" as pdfmake text pieces, with each name (and the "·" after it) a piece that never wraps,
 * so a long list of dances or figures wraps a name at a time, even at a hyphen as in "BOI - BIO". `gap` spaces go
 * either side of each "·".
 */
export function nameList(names: string[], gap = 1): Content[] {
  const space = ' '.repeat(gap);
  return names.flatMap((n, i) => {
    const name = n.trim().replace(/\s+/g, ' ');
    return i < names.length - 1
      ? [{ text: `${name}${space}·`, noWrap: true }, space]
      : [{ text: name, noWrap: true }];
  });
}

/** In place of a later sub-event's skating order, when it is set from the results of the one before. */
export const orderToComeText = (before: string) => `The skating order will be published after the ${before}.`;

/** "Quickstep: Mia Lee (no. 3)": who skates a rotating dance or figure first, and their place in the order. */
export const skatesFirstText = (part: string, name: string, number: number) =>
  `${part}: ${name} (no. ${number})`;

/** Destination id of an event's section, for the page numbers and links in the list of events. */
const anchor = (d: EventData) => `event-${d.subEvent?.id ?? d.event.id}`;

/** The event's name, and a sub-event's label after it: "Novice Solo Dance – Free Dance". */
const programmeName = (d: EventData) => (d.subEvent ? `${d.event.name} – ${d.subEvent.label}` : d.event.name);

/** Each event, or each sub-event of a split event, at its place in the running order. */
const programmeEvents = (events: EventData[]) =>
  inRunningOrder(events).map(({ d, sub }) => subEventView(d, sub));

// ---------------------------------------------------------------------------
// Cover
// ---------------------------------------------------------------------------

function coverBackground(c: Competition): Content {
  const { primary, secondary, onPrimary } = palette(c);
  return {
    svg: coverSwooshes(ART.width, ART.height, {
      background: primary,
      accent: secondary,
      contrast: onPrimary,
    }),
    width: PAGE.width,
    absolutePosition: { x: 0, y: 0 },
  };
}

function cover(c: Competition): Content[] {
  const { secondary, onPrimary } = palette(c);
  const date = formatDateRange(c);
  return [
    {
      stack: [
        { text: 'PROGRAMME', fontSize: 10, bold: true, characterSpacing: 4.5, color: secondary },
        {
          text: c.name,
          fontSize: c.name.length > 40 ? 20 : 26,
          bold: true,
          color: onPrimary,
          lineHeight: 1.05,
          margin: [0, 6, 0, 10],
        },
        ...(date ? [{ text: date, fontSize: 11, color: onPrimary }] : []),
        ...(c.venue
          ? [{ text: c.venue, fontSize: 11, color: onPrimary, margin: [0, 2, 0, 0] as Margins }]
          : []),
      ],
      absolutePosition: { x: MARGIN, y: 396 },
    },
  ];
}

// ---------------------------------------------------------------------------
// Welcome and the list of events
// ---------------------------------------------------------------------------

/** A short, thick rule in the accent colour under a heading. */
const accentRule = (color: string, margin: Margins = [0, 5, 0, 12]): Content => ({
  canvas: [{ type: 'line', x1: 0, y1: 0, x2: 44, y2: 0, lineWidth: 2.5, lineColor: color }],
  margin,
});

function welcomePage(c: Competition, events: EventData[], listOnNewPage: boolean): Content[] {
  const { primary, onPrimary, ink, accent } = palette(c);
  const message = (c.welcome?.trim() || defaultWelcome(c)).split(/\n\s*\n/);
  const cellPad = (i: number) => (i === 0 ? 0 : 4);
  // Several days: a row naming each day above its events.
  const severalDays = dayCount(c) > 1;
  const eventListRow = (d: EventData): TableCell[] => [
    { text: d.number, bold: true, color: ink, alignment: 'right' },
    {
      stack: [
        { text: unbroken(programmeName(d)), bold: true, linkToDestination: anchor(d) },
        ...(d.segments.length ? [{ text: nameList(danceNames(d)), fontSize: 8, color: '#555' }] : []),
      ],
    },
    { text: entryCount(d.event.entryType, d.rows.length), color: '#555', noWrap: true },
    { pageReference: anchor(d), alignment: 'right', color: ink },
  ];
  return [
    { text: 'Welcome', fontSize: 24, bold: true, color: ink },
    accentRule(accent),
    ...message.map((p) => ({
      text: p.trim(),
      fontSize: 10.5,
      lineHeight: 1.35,
      margin: [0, 0, 0, 8] as Margins,
    })),
    {
      text: 'Events',
      id: EVENTS_LIST,
      fontSize: 16,
      bold: true,
      color: ink,
      margin: [0, listOnNewPage ? 0 : 12, 0, 0],
      ...(listOnNewPage ? { pageBreak: 'before' as const } : {}),
    },
    accentRule(accent, [0, 5, 0, 8]),
    events.length === 0
      ? { text: 'The events will be announced on the day.', italics: true, color: '#555' }
      : {
          table: {
            headerRows: 1,
            // An event's name and its dances stay together when the list runs on to another page.
            dontBreakRows: true,
            widths: ['auto', '*', 50, 26],
            body: [
              [
                { text: '', fillColor: primary },
                { text: 'Event', bold: true, color: onPrimary, fillColor: primary },
                { text: 'Entries', bold: true, color: onPrimary, fillColor: primary },
                { text: 'Page', bold: true, color: onPrimary, fillColor: primary, alignment: 'right' },
              ],
              ...events.flatMap((d, i): TableCell[][] => [
                ...(severalDays && (i === 0 || eventDay(events[i - 1]!.event, c) !== eventDay(d.event, c))
                  ? [
                      [
                        {
                          text: dayLabel(c, eventDay(d.event, c), true),
                          colSpan: 4,
                          bold: true,
                          fontSize: 11,
                          color: ink,
                          margin: [0, i === 0 ? 2 : 8, 0, 0] as Margins,
                        },
                        {},
                        {},
                        {},
                      ],
                    ]
                  : []),
                eventListRow(d),
              ]),
            ],
          },
          layout: {
            hLineWidth: (i: number) => (i === 0 ? 0 : i === 1 ? 2 : 0.5),
            hLineColor: (i: number) => (i === 1 ? accent : '#dddddd'),
            vLineWidth: () => 0,
            paddingLeft: cellPad,
            paddingRight: () => 4,
            paddingTop: () => 4,
            paddingBottom: () => 4,
          },
        },
  ];
}

// ---------------------------------------------------------------------------
// Events: the skating order
// ---------------------------------------------------------------------------

function eventSection(c: Competition, d: EventData): Content {
  const { ink } = palette(c);
  const type = d.event.entryType;
  const band = eventBand(c, {
    number: d.number,
    title: programmeName(d),
    subtitle: entryCount(type, d.rows.length),
    id: anchor(d),
  });
  const dances: Content = d.segments.length
    ? { text: nameList(danceNames(d), 2), margin: [0, 8, 0, 6] }
    : { text: '', margin: [0, 4, 0, 0] };
  // A rotating start order: each compulsory dance or figure begins with a different skater, said under the table.
  const firsts =
    d.rows.length > 1
      ? d.segments.flatMap((seg) => {
          const at = d.firstSkaters.get(seg.id);
          const row = at === undefined ? undefined : d.rows[at];
          return row ? [skatesFirstText(seg.name, row.name, at! + 1)] : [];
        })
      : [];
  const order: Content =
    d.rows.length === 0
      ? { text: 'Entries to be confirmed.', italics: true, color: '#555' }
      : d.subEvent?.orderAfter
        ? {
            text: orderToComeText(d.subEvent.orderAfter),
            italics: true,
            color: '#555',
          }
        : {
            table: {
              headerRows: 1,
              widths: [28, '*', '*'],
              body: [
                [
                  { text: 'Order', style: 'progTh', alignment: 'center' },
                  { text: entryHeading[type], style: 'progTh' },
                  { text: 'Club', style: 'progTh' },
                ],
                ...d.rows.map((r, i): TableCell[] => [
                  { text: String(i + 1), bold: true, color: ink, alignment: 'center', fontSize: 11 },
                  {
                    stack: [
                      { text: entryNameText(r), bold: true, fontSize: 10 },
                      ...(r.members ? [{ text: r.members, fontSize: 8, color: '#555' }] : []),
                    ],
                  },
                  { text: r.club, color: '#444' },
                ]),
              ],
            },
            layout: ruledTable(c).layout,
          };
  const skatesFirst: Content[] = firsts.length
    ? [
        {
          text: [{ text: 'Skates first  ', bold: true, color: ink }, ...nameList(firsts, 2)],
          fontSize: 8,
          color: '#444',
          margin: [0, 6, 0, 0],
        },
      ]
    : [];
  return { stack: [band, dances, order, ...skatesFirst] };
}

/** The heading over a day's first event, in a competition of several days. */
function dayHeading(c: Competition, day: number): Content[] {
  const { ink, accent } = palette(c);
  return [
    { text: `DAY ${day}`, fontSize: 8, bold: true, characterSpacing: 2, color: '#666' },
    { text: dayLabel(c, day, true), fontSize: 20, bold: true, color: ink, margin: [0, 1, 0, 0] },
    accentRule(accent, [0, 5, 0, 12]),
  ];
}

/**
 * Events follow on down the page, each kept whole where it fits (moved to the next page rather than split);
 * those in `breaks` start a new page. With several days, each day starts a new page under its heading.
 */
function eventPages(c: Competition, events: EventData[], breaks: ReadonlySet<string>): Content[] {
  const severalDays = dayCount(c) > 1;
  return events.map((d, i) => {
    const day = eventDay(d.event, c);
    const firstOfDay = severalDays && (i === 0 || eventDay(events[i - 1]!.event, c) !== day);
    const newPage = i === 0 || firstOfDay || breaks.has(anchor(d));
    return {
      stack: [...(firstOfDay ? dayHeading(c, day) : []), eventSection(c, d)],
      unbreakable: true,
      margin: [0, newPage ? 0 : 18, 0, 0] as Margins,
      ...(newPage ? { pageBreak: 'before' as const } : {}),
    };
  });
}

// ---------------------------------------------------------------------------
// Notes pages and the back cover
// ---------------------------------------------------------------------------

const NOTE_LINES = 17;
const NOTE_SPACING = 24;

/** A page of ruled lines for spectators' notes, used to bring the booklet to a multiple of 4 pages. */
function notesPage(c: Competition): Content {
  const { ink, accent } = palette(c);
  const width = PAGE.width - 2 * MARGIN;
  return {
    stack: [
      { text: 'Notes', fontSize: 24, bold: true, color: ink },
      accentRule(accent),
      {
        canvas: Array.from({ length: NOTE_LINES }, (_, i) => ({
          type: 'line' as const,
          x1: 0,
          y1: (i + 1) * NOTE_SPACING,
          x2: width,
          y2: (i + 1) * NOTE_SPACING,
          lineWidth: 0.5,
          lineColor: '#cccccc',
        })),
      },
    ],
    pageBreak: 'before',
  };
}

/** The last page: the cover's artwork turned upside down, with the competition's name, date and venue. */
function backCover(c: Competition): Content {
  const { primary, secondary, onPrimary } = palette(c);
  const date = formatDateRange(c);
  const details = [date, c.venue].filter(Boolean).join('  ·  ');
  return {
    stack: [
      {
        svg: coverSwooshes(
          ART.width,
          ART.height,
          { background: primary, accent: secondary, contrast: onPrimary },
          true,
        ),
        width: PAGE.width,
        absolutePosition: { x: 0, y: 0 },
      },
      {
        stack: [
          { text: c.name, fontSize: 14, bold: true, color: onPrimary, lineHeight: 1.05 },
          ...(details
            ? [{ text: details, fontSize: 9, color: onPrimary, margin: [0, 4, 0, 0] as Margins }]
            : []),
          { text: 'Created with Podium', fontSize: 7, color: secondary, margin: [0, 10, 0, 0] as Margins },
        ],
        absolutePosition: { x: MARGIN, y: 96 },
      },
    ],
    pageBreak: 'before',
  };
}

// ---------------------------------------------------------------------------
// The document
// ---------------------------------------------------------------------------

/** The programme laid out as `layout` says; `bookletProgramme` chooses the layout. */
export function programmeDocument(
  c: Competition,
  events: EventData[],
  layout: BookletLayout = FLOWING,
): TDocumentDefinitions {
  const { ink } = palette(c);
  events = programmeEvents(events);
  return {
    pageSize: 'A5',
    pageMargins: [MARGIN, TOP_MARGIN, MARGIN, 40],
    // Inner pages carry a thin band of the club colours across the top (the back cover's artwork covers it).
    background: (page) => (page === 1 ? coverBackground(c) : colourBand(c, PAGE.width)),
    header: (page, pages) =>
      page <= 2 || page === pages
        ? null
        : {
            text: c.name,
            fontSize: 8,
            color: ink,
            bold: true,
            margin: [MARGIN, 20, MARGIN, 0] as Margins,
          },
    footer: (page, pages) =>
      page === 1 || page === pages
        ? null
        : {
            columns: [
              { text: 'Created with Podium', fontSize: 7, color: '#888' },
              { text: String(page), fontSize: 8, color: ink, bold: true, alignment: 'right' },
            ],
            margin: [MARGIN, 10, MARGIN, 0] as Margins,
          },
    defaultStyle: { fontSize: 9 },
    styles: { progTh: tableHeadingStyle },
    content: [
      ...cover(c),
      { stack: welcomePage(c, events, layout.breaks.has(EVENTS_LIST)), pageBreak: 'before' },
      ...eventPages(c, events, layout.breaks),
      ...Array.from({ length: layout.notes }, () => notesPage(c)),
      backCover(c),
    ],
  };
}

// ---------------------------------------------------------------------------
// Filling the booklet
// ---------------------------------------------------------------------------

/** Lays a document out: its page count, and the page and height (points down the page) each `id` starts at. */
export type MeasurePdf = (doc: TDocumentDefinitions) => Promise<{
  pages: number;
  starts: ReadonlyMap<string, { page: number; top: number }>;
}>;

/** Layouts tried at most, so a long programme still opens promptly. */
const MAX_LAYOUTS = 8;
/** An item starting this near the top of its page gains nothing from a page break. */
const NEAR_TOP = TOP_MARGIN + 40;

/**
 * The programme brought up to a multiple of 4 pages for printing as a folded booklet. Items low on their page
 * (the list of events, or an event) move to the top of the next page, lowest first, as long as each adds pages
 * without passing the next multiple of 4; Notes pages before the back cover make up whatever is left.
 */
export async function bookletProgramme(
  c: Competition,
  events: EventData[],
  measure: MeasurePdf,
): Promise<TDocumentDefinitions> {
  let layout = FLOWING;
  let laid = await measure(programmeDocument(c, events, layout));
  const target = Math.ceil(laid.pages / 4) * 4;
  const candidates = [EVENTS_LIST, ...programmeEvents(events).slice(1).map(anchor)];
  const tried = new Set<string>();
  for (let n = 1; laid.pages < target && n < MAX_LAYOUTS; n++) {
    const lowest = candidates
      .filter((id) => !tried.has(id) && (laid.starts.get(id)?.top ?? 0) > NEAR_TOP)
      .sort((a, b) => laid.starts.get(b)!.top - laid.starts.get(a)!.top)[0];
    if (!lowest) break;
    tried.add(lowest);
    const next = { ...layout, breaks: new Set([...layout.breaks, lowest]) };
    const result = await measure(programmeDocument(c, events, next));
    if (result.pages > laid.pages && result.pages <= target) [layout, laid] = [next, result];
  }
  return programmeDocument(c, events, { ...layout, notes: target - laid.pages });
}
