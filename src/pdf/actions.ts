import { db } from '../db/db';
import type { Id } from '../domain/types';
import { fileNameFor } from '../io/competitionFile';
import {
  fittedResultsDocument,
  judgeSheetsDocument,
  type JudgeSheetOptions,
  type ResultsStyle,
} from './documents';
import { loadCompetitionEvents, loadEventData, type EventData } from './loadEvent';
import { measurePdf, openPdf } from './pdfmake';
import { bookletProgramme } from './programme';
import { scopeLabel, type ResultsScope } from '../domain/resultScopes';
import { chosenResults, scopedEventData } from './scopedResults';
import { skatingOrderDocument } from './skatingOrder';

/**
 * One event, or a competition's events (`eventIds`: only those, default all). `parts` keeps only those places in
 * the running order (events and sub-events, by `Slot` id), for skating order and judge sheets; `results` picks
 * which results (see `chosenResults`).
 */
type Target =
  | { eventId: Id; results?: ReadonlySet<string> }
  | {
      competitionId: Id;
      eventIds?: ReadonlySet<Id>;
      parts?: ReadonlySet<string>;
      results?: ReadonlySet<string>;
    };

const load = async (target: Target): Promise<EventData[]> =>
  'eventId' in target
    ? [await loadEventData(target.eventId)]
    : (await loadCompetitionEvents(target.competitionId)).filter(
        (d) => !target.eventIds || target.eventIds.has(d.event.id),
      );

const partsOf = (target: Target) => ('parts' in target ? target.parts : undefined);

/** Call directly from a click handler (the PDF tab must open before any await). */
export function printJudgeSheets(target: Target, name: string, options: JudgeSheetOptions = {}) {
  const { layout, segmentIds } = options;
  return openPdf(
    load(target).then((events) => judgeSheetsDocument(events, { ...options, parts: partsOf(target) })),
    fileNameFor(
      `${name} judge sheets${segmentIds ? ' (some parts)' : layout === 'perPart' ? ' (sheet per part)' : ''}`,
      'pdf',
    ),
  );
}

const resultsFileSuffix: Record<ResultsStyle, string> = {
  standard: 'results',
  withMarks: 'results with marks',
  guest: 'results (guest judges)',
};

/** Call directly from a click handler. Resolves with how many of the results chosen were complete (and printed). */
export async function printResults(
  target: Target,
  name: string,
  style: ResultsStyle,
  /** Results from one kind of part alone, for an event whose other parts are not marked yet. */
  scope: ResultsScope = 'final',
) {
  const loaded = load(target);
  const results = 'results' in target ? target.results : undefined;
  const events = loaded.then((all) =>
    scope === 'final' ? chosenResults(all, results) : all.flatMap((e) => scopedEventData(e, scope) ?? []),
  );
  await openPdf(
    events.then((e) => fittedResultsDocument(e, style, 'eventId' in target, measurePdf)),
    fileNameFor(
      `${name} ${resultsFileSuffix[style]}${scope === 'final' ? '' : ` - ${scopeLabel[scope].toLowerCase()}`}`,
      'pdf',
    ),
  );
  const all = await events;
  return { complete: all.filter((e) => e.result.complete).length, total: all.length };
}

/** The spectators' programme for a whole competition. Call directly from a click handler. */
export function printProgramme(competitionId: Id, name: string) {
  const doc = Promise.all([db.competitions.get(competitionId), loadCompetitionEvents(competitionId)]).then(
    ([competition, events]) => bookletProgramme(competition!, events, measurePdf),
  );
  return openPdf(doc, fileNameFor(`${name} programme`, 'pdf'));
}

/** The skating order of an event's (or several events') dances, figures or programmes (`segmentIds` picks which, for one event). Call directly from a click handler. */
export function printSkatingOrder(target: Target, name: string, segmentIds?: ReadonlySet<string>) {
  return openPdf(
    load(target).then((events) => skatingOrderDocument(events, segmentIds, partsOf(target))),
    fileNameFor(`${name} skating order`, 'pdf'),
  );
}
