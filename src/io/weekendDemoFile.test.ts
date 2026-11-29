import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seatMark } from '../domain/panels';
import { eventSegments, eventTieBreakMarks } from '../domain/segments';
import { arrangeRunningOrder, isSplit, orderStillToCome, subEvents } from '../domain/splits';
import type { CompEvent } from '../domain/types';
import { calculateEvent } from '../scoring';
import { parseCompetitionFile, SPLITS_FORMAT_VERSION } from './competitionFile';

const file = parseCompetitionFile(JSON.parse(readFileSync('examples/podium-weekend-demo.pod', 'utf8')));
const events = file.events as CompEvent[];

describe('examples/podium-weekend-demo.pod', () => {
  it('is a two-day competition with split events', () => {
    expect(file.formatVersion).toBe(SPLITS_FORMAT_VERSION);
    expect(file.competition.days).toBe(2);
    // Saturday's compulsory dances and figures, with the free parts on Sunday; duo and team events end Sunday.
    expect(events.filter((e) => isSplit(e)).map((e) => e.number)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
    ]);
    expect(events.filter((e) => e.day === 2).map((e) => e.entryType)).toEqual(['duo', 'duo', 'team', 'team']);
  });

  it('stores the running order as the app keeps it', () => {
    const arranged = arrangeRunningOrder(events, file.competition);
    expect(arranged.map((s) => s.order)).toEqual(arranged.map((_, i) => i));
  });

  const score = (ev: CompEvent) => {
    const marks = new Map(
      file.marks
        .filter((m) => m.eventId === ev.id)
        .map((m) => [`${m.segmentKey}|${m.judgeId}|${m.entryId}`, m.tenths]),
    );
    return calculateEvent({
      entryIds: file.entries.filter((e) => e.eventId === ev.id).map((e) => e.id),
      judgeIds: ev.judgeIds,
      segments: eventSegments(ev, file.dances),
      mark: seatMark(ev, (k, j, e) => marks.get(`${k}|${j}|${e}`)),
      tieBreakMarks: eventTieBreakMarks(ev),
    });
  };

  it('has every event fully marked, reading marks through the judges by section', () => {
    for (const ev of events) expect(score(ev).complete, ev.name).toBe(true);
  });

  it('has ties broken by each rule', () => {
    const rules = (number: string) =>
      [...new Set(score(events.find((e) => e.number === number)!).steps.map((s) => s.rule))].filter(
        (r) => r !== '5',
      );
    expect(['2', '6', '4', '7', '9', '3'].map(rules)).toEqual([
      ['6A'],
      ['6B'],
      ['7B'],
      ['7A'],
      ['7C'],
      ['8'],
    ]);
  });

  it('has the skating order of every later section saved', () => {
    for (const ev of events)
      for (const sub of subEvents(ev, eventSegments(ev, file.dances)))
        expect(orderStillToCome(ev, sub), `${ev.name} ${sub.label}`).toBe(false);
  });
});
