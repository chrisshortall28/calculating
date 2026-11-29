import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { describe, expect, it } from 'vitest';
import type { Competition, EntryType } from '../domain/types';
import { calculateEvent } from '../scoring';
import { danceEventDefaults } from '../domain/segments';
import type { EventData } from './loadEvent';
import { dayLabel, formatDateRange } from '../domain/days';
import { measurePdf, pdfBlob } from './pdfmake';
import {
  bookletProgramme,
  defaultWelcome,
  entryCount,
  nameList,
  programmeDocument,
  unbroken,
} from './programme';

const competition: Competition = {
  id: 'c',
  name: 'Autumn Open',
  date: '2026-10-17',
  venue: 'Bristol Sports Centre',
  createdAt: 0,
  updatedAt: 0,
};

function event(id: string, name: string, entryType: EntryType, skaters: string[]): EventData {
  const segments = [
    { id: 'cd:w', name: 'Glide Waltz', kind: 'compulsory' as const, markKeys: ['cd:w' as const] },
    { id: 'fd', name: 'Free Dance', kind: 'free' as const, markKeys: ['fd:A' as const, 'fd:B' as const] },
  ];
  const rows = skaters.map((s, i) => ({
    id: `${id}${i}`,
    name: s,
    club: 'Bristol RSC',
    members: '',
    skaterIds: [],
  }));
  const judges = [{ id: 'j1', competitionId: 'c', name: 'Helen Judge' }];
  const mark = () => 50;
  return {
    competition,
    event: {
      id,
      competitionId: 'c',
      name,
      order: 0,
      entryType,
      compulsoryDanceIds: ['w'],
      hasFreeDance: true,
      ...danceEventDefaults(),
      judgeIds: ['j1'],
      refereeId: 'r',
      status: 'final',
    },
    number: '1',
    segments,
    firstSkaters: new Map<string, number>(),
    rows,
    judges,
    referee: { id: 'r', competitionId: 'c', name: 'Kate Referee' },
    mark,
    result: calculateEvent({
      entryIds: rows.map((r) => r.id),
      judgeIds: ['j1'],
      segments,
      mark,
      tieBreakMarks: [],
    }),
  };
}

const events = [
  event('e1', 'Novice Solo', 'solo', ['Zoe', 'Amy', 'Mia']),
  event('e2', 'Junior Couples', 'duo', ['Ann & Bob']),
];

const rotating = {
  ...event('e3', 'Rotating Solo', 'solo', ['Zoe', 'Amy', 'Mia', 'Eve']),
  segments: [
    { id: 'cd:a', name: 'Quickstep', kind: 'compulsory' as const, markKeys: ['cd:a' as const] },
    { id: 'cd:b', name: 'Roller Samba', kind: 'compulsory' as const, markKeys: ['cd:b' as const] },
    { id: 'fd', name: 'Free Dance', kind: 'free' as const, markKeys: ['fd:A' as const, 'fd:B' as const] },
  ],
  firstSkaters: new Map([
    ['cd:a', 0],
    ['cd:b', 2],
  ]),
};

/** All text in a pdfmake content tree, flattened (excluding the cover's SVG). */
function texts(node: unknown): string[] {
  if (typeof node === 'string') return node.startsWith('<svg') ? [] : [node];
  if (Array.isArray(node)) return node.flatMap(texts);
  if (node && typeof node === 'object') return Object.values(node).flatMap(texts);
  return [];
}

const lastPage = (doc: TDocumentDefinitions) => (doc.content as Content[]).at(-1);
const notesPages = (doc: TDocumentDefinitions) => texts(doc.content).filter((s) => s === 'Notes').length;

describe('programmeDocument', () => {
  it('has the cover, the welcome with its list of events, then each event in skating order with its dances', () => {
    const t = texts(programmeDocument(competition, events).content);
    expect(t).toEqual(
      expect.arrayContaining(['PROGRAMME', 'Autumn Open', 'Bristol Sports Centre', 'Welcome', 'Events']),
    );
    expect(t).toContain(defaultWelcome(competition).split('\n\n')[0]);
    expect(t).toEqual(expect.arrayContaining(['3 skaters', '1 duo', 'Glide Waltz ·', 'Free Dance']));
    // Skaters in start order, not alphabetical.
    const order = ['Novice Solo', 'Zoe', 'Amy', 'Mia', 'Junior Couples', 'Ann & Bob'];
    const at = order.map((s) => t.lastIndexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('says under the skaters who skates each dance first when the order rotates, and not otherwise', () => {
    const t = texts(programmeDocument(competition, [rotating]).content);
    // Zoe (no. 1) starts the Quickstep, Mia (no. 3) the Roller Samba; no column for it.
    expect(t).toEqual(
      expect.arrayContaining(['Skates first  ', 'Quickstep: Zoe (no. 1)  ·', 'Roller Samba: Mia (no. 3)']),
    );
    expect(t.indexOf('Skates first  ')).toBeGreaterThan(t.lastIndexOf('Eve'));
    expect(t.some((s) => s.startsWith('Skates first') && s !== 'Skates first  ')).toBe(false);
    const plain = texts(programmeDocument(competition, events).content);
    expect(plain.some((s) => s.startsWith('Skates first'))).toBe(false);
  });

  it('says nothing about who skates first when there is only one entry', () => {
    const one = { ...rotating, rows: rotating.rows.slice(0, 1) };
    const t = texts(programmeDocument(competition, [one]).content);
    expect(t.some((s) => s.startsWith('Skates first'))).toBe(false);
  });

  it('never names the judges or referee, or shows marks or places', () => {
    const t = texts(programmeDocument(competition, events).content).join('\n');
    expect(t).not.toMatch(/Judge|Referee|Place|Points|5\.0/);
  });

  it('uses the competition’s own welcome, a paragraph per blank-line-separated block', () => {
    const t = texts(
      programmeDocument({ ...competition, welcome: 'Hello all!\n\nEnjoy the day.' }, events).content,
    );
    expect(t).toEqual(expect.arrayContaining(['Hello all!', 'Enjoy the day.']));
    expect(t).not.toContain(defaultWelcome(competition).split('\n\n')[0]);
  });

  it('says so when there are no events yet', () => {
    expect(texts(programmeDocument(competition, []).content)).toContain(
      'The events will be announced on the day.',
    );
  });

  it('is an A5 booklet, unlike the A4 judge sheets and results', () => {
    expect(programmeDocument(competition, events).pageSize).toBe('A5');
  });

  it('ends with a back cover, and has Notes pages only when the layout asks for them', () => {
    const doc = programmeDocument(competition, events);
    const back = texts(lastPage(doc));
    expect(back).toEqual(expect.arrayContaining(['Autumn Open', 'Created with Podium']));
    expect(back.join('\n')).toMatch(/2026 .* Bristol Sports Centre/);
    expect(texts(doc.content)).not.toContain('Notes');
    const notes = programmeDocument(competition, events, { breaks: new Set(), notes: 2 });
    expect(notesPages(notes)).toBe(2);
    expect(texts(lastPage(notes))).toContain('Created with Podium');
  });

  it('links each event’s name in the list of events as one link, not a link per word', async () => {
    const named = [
      event('e1', 'Junior Ladies Solo Dance', 'solo', ['Zoe']),
      event('e2', 'Senior Couples Dance', 'duo', ['Ann & Bob']),
    ];
    const pdf = await (await pdfBlob(programmeDocument(competition, named))).text();
    // The name and the page number of each event.
    expect(pdf.match(/\/Subtype \/Link/g)).toHaveLength(2 * named.length);
  }, 30_000);

  it('renders to a PDF', async () => {
    const blob = await pdfBlob(
      programmeDocument({ ...competition, secondaryColor: '#ffffff' }, [...events, rotating]),
    );
    expect(blob.size).toBeGreaterThan(1000);
  }, 30_000);
});

describe('a programme over several days', () => {
  const twoDays = { ...competition, days: 2 };
  // Novice Solo on day 1; Junior Couples and Senior Solo on day 2.
  const onDays = [
    event('e1', 'Novice Solo', 'solo', ['Zoe']),
    event('e2', 'Junior Couples', 'duo', ['Ann & Bob']),
    event('e3', 'Senior Solo', 'solo', ['Mia']),
  ].map((d, i) => ({ ...d, competition: twoDays, event: { ...d.event, day: i === 0 ? 1 : 2 } }));

  it('heads each day in the list of events and over its first event, which starts a page', () => {
    const doc = programmeDocument(twoDays, onDays);
    const t = texts(doc.content);
    const day1 = t.filter((s) => s === dayLabel(twoDays, 1, true));
    const day2 = t.filter((s) => s === dayLabel(twoDays, 2, true));
    // Once in the list of events, once over the day's first event.
    expect(day1).toHaveLength(2);
    expect(day2).toHaveLength(2);
    expect(t.filter((s) => s === 'DAY 2')).toHaveLength(1);
    const pages = (doc.content as { pageBreak?: string; stack?: unknown }[]).filter(
      (n) => n.pageBreak === 'before' && texts(n.stack).some((s) => s.startsWith('DAY ')),
    );
    expect(pages).toHaveLength(2);
    // The cover shows the range of dates.
    expect(t).toContain(formatDateRange(twoDays));
  });

  it('has no day headings for a competition of one day', () => {
    const t = texts(programmeDocument(competition, events).content);
    expect(t.some((s) => s.startsWith('DAY '))).toBe(false);
  });

  it('still comes to a multiple of 4 pages', async () => {
    const doc = await bookletProgramme(twoDays, onDays, measurePdf);
    expect((await measurePdf(doc)).pages % 4).toBe(0);
  }, 60_000);
});

describe('bookletProgramme', () => {
  const skaters = (n: number) => Array.from({ length: n }, (_, i) => `Skater ${i + 1}`);
  const many = (sizes: number[]) =>
    sizes.map((n, i) => ({ ...event(`e${i}`, `Event ${i + 1}`, 'solo', skaters(n)), number: String(i + 1) }));

  it.each([
    ['no events', []],
    ['two small events', [3, 1]],
    ['a mix of sizes', [8, 3, 12, 5, 2, 9, 4]],
    ['many events', [6, 10, 3, 14, 7, 2, 8, 11, 5, 4, 9, 6]],
  ])(
    'comes to a multiple of 4 pages: %s',
    async (_, sizes) => {
      const doc = await bookletProgramme(competition, many(sizes as number[]), measurePdf);
      expect(texts(lastPage(doc))).toContain('Created with Podium');
      expect((await measurePdf(doc)).pages % 4).toBe(0);
    },
    60_000,
  );

  it('spaces events out rather than adding Notes pages where it can', async () => {
    // These flow on to 7 pages; moving an event to a new page makes 8.
    const list = many([8, 3, 12, 5, 2, 9, 4]);
    expect((await measurePdf(programmeDocument(competition, list))).pages).toBe(7);
    const doc = await bookletProgramme(competition, list, measurePdf);
    expect(notesPages(doc)).toBe(0);
    expect((await measurePdf(doc)).pages).toBe(8);
  }, 60_000);

  it('makes up the rest with Notes pages before the back cover', async () => {
    // These flow on to 5 pages, and spacing them out reaches only 6.
    const list = many([5, 5, 5]);
    const doc = await bookletProgramme(competition, list, measurePdf);
    expect(notesPages(doc)).toBe(2);
    expect((await measurePdf(doc)).pages).toBe(8);
  }, 60_000);

  it('gives the list of events a page of its own when that is what fills the booklet', async () => {
    // Cover, welcome and back cover are 3 pages; the list of events moving to a page of its own makes 4.
    const doc = await bookletProgramme(competition, [], measurePdf);
    expect(notesPages(doc)).toBe(0);
    expect((await measurePdf(doc)).pages).toBe(4);
  }, 60_000);
});

const NBSP = String.fromCharCode(0xa0);

describe('unbroken', () => {
  it('joins words with non-breaking spaces, in runs short enough for a line', () => {
    expect(unbroken('Junior  Ladies Solo ')).toBe(['Junior', 'Ladies', 'Solo'].join(NBSP));
    const long = 'Advanced Senior Ladies Solo Dance Championship of the Western Region';
    const runs = unbroken(long).split(' ');
    expect(runs.length).toBeGreaterThan(1);
    expect(runs.every((r) => r.length <= 40)).toBe(true);
    expect(runs.join(' ').replaceAll(NBSP, ' ')).toBe(long);
  });
});

describe('nameList', () => {
  it('keeps each name whole, so a line breaks only after a separator', () => {
    expect(nameList(['Change Double Threes BOI - BIO (Left)', 'Change of Edge', 'Long Programme'])).toEqual([
      { text: 'Change Double Threes BOI - BIO (Left) ·', noWrap: true },
      ' ',
      { text: 'Change of Edge ·', noWrap: true },
      ' ',
      { text: 'Long Programme', noWrap: true },
    ]);
    expect(nameList(['Glide Waltz', 'Free Dance'], 2)).toEqual([
      { text: 'Glide Waltz  ·', noWrap: true },
      '  ',
      { text: 'Free Dance', noWrap: true },
    ]);
  });
});

describe('entryCount', () => {
  it('counts entries by type', () => {
    expect(entryCount('solo', 1)).toBe('1 skater');
    expect(entryCount('duo', 2)).toBe('2 duos');
    expect(entryCount('team', 3)).toBe('3 teams');
  });
});
