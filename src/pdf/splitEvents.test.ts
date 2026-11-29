import { describe, expect, it } from 'vitest';
import type { SegmentKey } from '../domain/types';
import { calculateEvent } from '../scoring';
import { judgeSheets, resultsPages } from './documents';
import type { EventData } from './loadEvent';
import { programmeDocument } from './programme';
import { chosenResults, finalResultsId, subEventResultsId } from './scopedResults';
import { skatingOrderPages } from './skatingOrder';
import { sampleEvent } from './testEvent';

const texts = (node: unknown): string[] =>
  typeof node === 'string'
    ? [node]
    : Array.isArray(node)
      ? node.flatMap(texts)
      : node && typeof node === 'object'
        ? Object.values(node).flatMap(texts)
        : [];

/**
 * "Split" (two compulsory dances, then a free dance at its own place, later in the running order) and "Other"
 * (one dance) skated in between. Every mark is in.
 */
function events(): [EventData, EventData] {
  const base = sampleEvent();
  const segments = [
    {
      id: 'cd:a',
      name: 'Dance A',
      kind: 'compulsory' as const,
      markKeys: ['cd:a' as SegmentKey],
      factor: 100,
    },
    {
      id: 'cd:b',
      name: 'Dance B',
      kind: 'compulsory' as const,
      markKeys: ['cd:b' as SegmentKey],
      factor: 100,
    },
    {
      id: 'fd',
      name: 'Free Dance',
      kind: 'free' as const,
      markKeys: ['fd:A', 'fd:B'] as SegmentKey[],
      factor: 100,
    },
  ];
  const mark = (k: SegmentKey, _j: string, e: string) =>
    k === 'cd:a' || k === 'cd:b' ? (e === 'e0' ? 60 : 50) : e === 'e0' ? 40 : 70;
  const split: EventData = {
    ...base,
    event: {
      ...base.event,
      id: 'split',
      name: 'Split',
      order: 0,
      compulsoryDanceIds: ['a', 'b'],
      hasFreeDance: true,
      splits: [{ from: 'fd', order: 2 }],
    },
    segments,
    mark,
    result: calculateEvent({
      entryIds: ['e0', 'e1'],
      judgeIds: base.event.judgeIds,
      segments,
      mark,
      tieBreakMarks: [{ key: 'fd:B', label: 'free dance' }],
    }),
  };
  const other: EventData = {
    ...sampleEvent(),
    event: { ...sampleEvent().event, id: 'other', name: 'Other', order: 1 },
    number: '2',
  };
  return [split, other];
}

describe('split events in the PDFs', () => {
  it('puts the skating order of a later sub-event at its place in the running order', () => {
    const pages = skatingOrderPages(events()).map((p) => texts(p).find((t) => t.includes(' — '))!);
    expect(pages).toEqual([
      'Split — Dance A (Dance 1 of 2)',
      'Split — Dance B (Dance 2 of 2)',
      'Other — Waltz (Dance 1 of 1)',
      'Split — Free Dance',
    ]);
    // Just one sub-event.
    expect(skatingOrderPages(events(), undefined, new Set(['split/fd'])).length).toBe(1);
  });

  it('gives each sub-event its own judge sheets, with no totals', () => {
    const all = texts(judgeSheets(events()));
    // Sheet headings, in order, for J1: the compulsory dances, then Other, then the free dance.
    const headings = all.filter(
      (t) => /^Split|^Other/.test(t) || t.startsWith('Compulsory') || t === 'Free Dance',
    );
    expect(headings.join('|')).toMatch(/Compulsory Dances.*Other.*Free Dance/);
    expect(all.filter((t) => t === 'Total points')).toHaveLength(4); // Other's sheets only (3 judges + referee)
  });

  it('lists each sub-event in the programme at its place', () => {
    const [split, other] = events();
    const c = split.competition;
    const doc = texts(programmeDocument(c, [split, other]).content);
    const at = (t: string) => doc.lastIndexOf(t);
    expect(at('Split – Compulsory Dances')).toBeGreaterThan(-1);
    expect(at('Split – Compulsory Dances')).toBeLessThan(at('Other'));
    expect(at('Other')).toBeLessThan(at('Split – Free Dance'));
    // The free dance's skating order comes from the results of the compulsory dances.
    expect(doc).toContain('The skating order will be published after the Compulsory Dances.');
    expect(doc.filter((t) => t === 'Amy')).toHaveLength(2); // the compulsory dances' and Other's lists
  });

  it('lists a later sub-event’s skaters when its order is not set from results, or once it is saved', () => {
    const [split, other] = events();
    for (const event of [
      { ...split.event, laterOrderAfterResults: false },
      { ...split.event, partOrders: { fd: ['e1', 'e0'] } },
    ]) {
      const doc = texts(programmeDocument(split.competition, [{ ...split, event }, other]).content);
      expect(doc.some((t) => t.startsWith('The skating order will be published'))).toBe(false);
      expect(doc.filter((t) => t === 'Amy')).toHaveLength(3);
    }
  });

  it('chooses final and sub-event results, in running order', () => {
    const names = (chosen?: Set<string>) =>
      chosenResults(events(), chosen).map((d) => `${d.event.name}${d.scope ? `: ${d.scope.label}` : ''}`);
    expect(names()).toEqual(['Other', 'Split']);
    expect(
      names(new Set([subEventResultsId('split'), finalResultsId('other'), subEventResultsId('split/fd')])),
    ).toEqual(['Split: Compulsory Dances', 'Other', 'Split: Free Dance']);
    // With the final results too, the event's results are grouped at the final results' place.
    expect(
      names(
        new Set([
          subEventResultsId('split'),
          finalResultsId('other'),
          subEventResultsId('split/fd'),
          finalResultsId('split'),
        ]),
      ),
    ).toEqual(['Other', 'Split: Compulsory Dances', 'Split: Free Dance', 'Split']);
    // The final results are subtitled when some of the event's sub-events' results are in the PDF too.
    const subtitles = (chosen: Set<string>) =>
      texts(resultsPages(chosenResults(events(), chosen), 'standard')).filter((t) => t === 'Final Results')
        .length;
    expect(subtitles(new Set([finalResultsId('split'), subEventResultsId('split/fd')]))).toBe(1);
    expect(subtitles(new Set([finalResultsId('split'), finalResultsId('other')]))).toBe(0);
    const fd = chosenResults(events(), new Set([subEventResultsId('split/fd')]))[0]!;
    // The free dance alone: Beth wins it.
    expect(fd.result.complete).toBe(true);
    expect(fd.result.overall[0]?.entryId).toBe('e1');
  });
});
