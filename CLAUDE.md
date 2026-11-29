# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Podium: an offline, client-only PWA (Vite + React + TypeScript, Mantine UI, Dexie/IndexedDB, pdfmake)
that roller skating competition **Calculators** use to set up events and key in judges' marks
(0.0–10.0, one decimal, stored as integer tenths). It scores each event by the **CIPA system of
scoring** and produces judge sheets and results PDFs. There is no server; data lives only on the
device, with `.pod` file export/import for backup and transfer.

## Commands

```bash
npm run dev                  # dev server, http://localhost:5173 (file watching uses polling — see vite.config.ts)
npm test                     # vitest run (all tests)
npx vitest run src/scoring   # one folder or file
npx vitest run -t "rule 3"   # tests whose name matches
npm run typecheck            # tsc -b
npm run format               # prettier --write src (singleQuote, printWidth 110, trailing commas)
npm run build:pages && npm run preview:pages   # the GitHub Pages build at http://localhost:4173/calculating/
```

There is no linter beyond `tsc` and Prettier. Tests default to the `node` environment; component
tests opt into jsdom with a `// @vitest-environment jsdom` first line (see `src/marks/MarkGrid.test.tsx`).
Every push to `main` type-checks, runs the tests and, if they pass, deploys to GitHub Pages
(`.github/workflows/deploy.yml`); other branches and pull requests are only checked (`test.yml`). Pages
serves the app from the `/calculating/` sub-path — build asset URLs from
`import.meta.env.BASE_URL`, never a leading `/`.

## Architecture

**Data flow.** `src/db/db.ts` is the Dexie schema (competitions → dances, events, skaters, judges;
events → entries, marks). An event's `discipline` is `dance` (compulsory dances + free dance) or
`figures` (Figures & Free: up to 4 compulsory figures from the built-in catalogue in
`src/domain/figures.ts`, each left/right/unspecified, plus short and/or long programmes, with
per-event `factors` in hundredths). Marks are keyed by `[eventId, segmentKey, judgeId, entryId]`,
where a `SegmentKey` is `cd:<danceId>`, `fd:A` / `fd:B`, `cf:<figureId>:<L|R|->`, `sp:A` / `sp:B` or
`lp:A` / `lp:B` (`src/domain/types.ts`; `src/domain/segments.ts` builds an event's segments,
`eventMarkKeys` and `eventTieBreakMarks`). All writes go through `src/db/repo.ts`,
which cascades deletes and touches the competition's `updatedAt`. Components read with
`useLiveQuery` hooks in `src/app/data.ts`, so writes re-render automatically — there is no other
state store.

**Event numbers.** `CompEvent.number` (optional text such as "2A"; blank on older data) gives an event the full title
`{number} • {name}` (`domain/eventTitle.ts`: `eventTitle`, and `sameEventTitle` for the duplicate warning). The UI and judge sheets
show the full title; the programme, skating order and results PDFs put the number in the title bar's tile, falling back to the
event's place in the running order (`EventData.number`). `.pod` files use format 5 only when an event has one
(`NUMBERS_FORMAT_VERSION`). Calculating For Windows files have no number field: the export writes "2A Name" (`legacyEventName`) and the import splits a
leading number off again (`splitEventNumber`).

**Days.** `Competition.date` is the first day and `days` how many (unset = 1); `CompEvent.day` counts from 1 (unset = day
1), so competitions and files from before days are one-day competitions unchanged. Day 1 and a single day are stored as unset.
Events' `order` is always sorted by day (`createEvent`, `updateEvent`, `arrangeEvents`, `updateCompetition` and
`importEventsInto` keep it so, via `sortEventsByDay` in `repo.ts`), so anything listing events by `order` lists them day by day
and the running-order numbers continue across days. `domain/days.ts` has the dates, labels (`dayLabel`, `formatDateRange`,
`dateTile`), grouping (`byDay`) and the Events tab's list of day headers and events (`dayList`, `placementsFromList`). Every
day control is hidden for one day. `.pod` files use format 6 only for several days (`DAYS_FORMAT_VERSION`); legacy export
keeps the first date in every file, because legacy import groups files into competitions by date.

**Split events.** (The app calls them "sections"; the code says sub-events.) `CompEvent.splits` (optional; each `{ from: segment id, day?, order }`) splits an event into
sub-events, each a run of its parts at its own place in the running order; the first sub-event is the event itself
(its `day` and `order`), and splits' `order` shares the events' numbering. `domain/splits.ts` has the places
(`Slot`, `runningOrder`, `arrangeRunningOrder`, which `sortEventsByDay` uses to keep each event's sub-events in
order), `subEvents` (parts and automatic labels) and `misplacedSubEvent` (the Events tab refuses such a drop). Scoring
never reads it. Skating order, judge sheets and the programme go by `pdf/running.ts` (`inRunningOrder`,
`subEventView`); a split event's combined judge sheets come per sub-event with no totals; `chosenResults` /
`subEventResults` in `pdf/scopedResults.ts` give a sub-event's results from its parts alone, and the competition PDF
modal lists them in a tree under each split event (`final:<eventId>`, `part:<slot id>`). `laterOrderAfterResults` (unset =
yes): a later sub-event starting with a free part has its order set from the results before it, so until its part
order is saved the programme says it will be published (`orderStillToCome`). `.pod` files use format 7
only when an event is split (`SPLITS_FORMAT_VERSION`); legacy export ignores splits.

**Judges by section.** `CompEvent.judgeIds` are *seats* (J1…Jn); `judgeSwaps` (segment id → seat → substitute,
optional) puts another judge in a seat for one dance/figure/programme (`src/domain/panels.ts`). Marks stay keyed
by the judge who gave them. The scoring engine works in seats and is unchanged: **always read marks through
`seatMark`** (as `useEventResult` and `loadEventData` do) and write them under `occupant(...)`; with no swaps
that is the plain lookup, so historic events and files are unaffected. `replaceEventJudge` /
`setSectionJudge` in `repo.ts` move or delete marks; `updateEvent` and `deleteJudge` tidy swaps and orphaned
marks. `.pod` files use format 3 only when an event has swaps (see `SWAPS_FORMAT_VERSION`).

**Scoring engine (`src/scoring/`).** Pure functions with no React or DB imports.
`calculateEvent({ entryIds, judgeIds, segments, mark, tieBreakMarks })` is the single entry point, used both by
the UI (`src/features/scoring/useEventResult.ts`) and, outside React, by the PDFs
(`src/pdf/loadEvent.ts`). It implements the 2009 CIPA manual
(`public/2009 - The CIPA System of Scoring.pdf`, rules on pages 4–13):
judge sums over the whole event (each segment × its `factor`, set by `eventSegments`: figures events' stored factors, and in a dance event with compulsory dances plus a free dance the free dance × half the number of compulsory dances, `danceFreeFactor`, as Calculating For Windows does, although the 2009 manual says dance is not factored; sums are integers in thousandths,
`SUM_PER_POINT`) → table of victories (rules 2–3, equal sums split by `tieBreakMarks` in order: the
free dance B mark; long then short programme B; none with figures) → majority victories (rule 4) →
placing (rule 5) → ties broken by 6A/6B, 7B (once per tie-break mark), 7C, 7A, then shared (8). A rule that separates tied entries places all of them in its order; only entries
still level go to the next rule. The result carries the explanation data (`steps` with each rule's
values, `judgeTies`, the victories table), and `src/scoring/rules.ts` turns it into text
(`explainStep`, `explainJudgeTie`) and labels (`ruleLabel`: 6A and 6B show as "6A (S.M.V.)" and "6B (S.M.V.)"). The README's
"Scoring rules" section is the prose version — keep the two in step.

**Where results appear.** The Results tab (`src/features/results/`) and the `standard` and
`withMarks` results PDF styles (`src/pdf/documents.ts`) must show how every tied place was
resolved: the rule number in a Rule column (blank for rule 5), with fuller explanations in the app
and in the with-marks PDF. The with-marks PDF gives each event three pages under its title bar (results and officials;
table of victories with the tie notes in columns; every judge's marks in one table), and `fittedResultsDocument` sets each
event as roomily as still keeps every section on its own page (`MAX_DENSITY` levels, measured with `measurePdf`). The `guest` style shows placings only — no scores, rules or rule key. The Scoring tab shows no event result (CIPA has no per-dance places; per-judge dance rankings in the
grid are display-only).

**Rotating start order.** Optional (`Competition.rotateStartOrder` default, `CompEvent.rotateStartOrder` override);
display-only, never read by `src/scoring/`. `src/domain/startOrder.ts` works out the first skater of each compulsory
dance/figure; judge sheets with several dances on one sheet, the by-judge grid and the Entries tab only mark them — rows stay in `startOrder`. The by-dance mark grid (Scoring tab) and per-dance/figure judge sheets (`judgeSheetPage` in `documents.ts`) list each rotating dance/figure from its first skater (`rows` rotated in `ScoringTab.tsx`), numbered 1, 2, 3… as skated rather than by start number (as is any part with its own order, and the skating order PDF).

**Skating order for later parts.** `CompEvent.partOrders` (optional; segment id `fd`/`sp`/`lp` → entry ids) gives a
free part that follows others its own order; without it the part follows `Entry.startOrder`. `domain/startOrder.ts`
(`partOrderPositions`, `inSegmentOrder`) is how the scoring grid, judge sheets and skating-order PDF read it; the Entries
tab's `PartOrderPanel` edits it (drag, randomise, "Set from results so far"). `.pod` files use format 4 only when an
event has some (`ORDERS_FORMAT_VERSION`). Legacy files keep one start-order list per kind of part (`START_ORDER_AT`).

**PDFs.** pdfmake is lazy-loaded (`src/pdf/pdfmake.ts`). `printJudgeSheets` / `printResults` /
`printSkatingOrder` in `src/pdf/actions.ts` must be called directly from a click handler so the PDF tab opens
before any `await`. An event's PDF button (beside its tabs) opens `EventPdfModal`, a launchpad that stays open
and offers skating order (`skatingOrder.ts`), judge sheets (`JudgeSheetOptions`: combined or a sheet per part,
any subset of parts) and the three results styles (for the whole event, or from one kind of part alone once those parts are marked: `domain/resultScopes.ts`, `pdf/scopedResults.ts`), each with a conceptual preview (`PdfPreviews.tsx`, drawn
CSS, not the PDF). The competition's PDFs button opens the matching `CompetitionPdfModal`: the spectators' programme (`programme.ts`; A5, where every other PDF is A4; `bookletProgramme` lays it out several times with `measurePdf` to reach a multiple of 4 pages, first moving events to new pages, then adding Notes pages before the back cover), plus
skating order, judge sheets and results for all events or the ticked ones (`eventIds` on the actions' target). The programme's welcome message is edited and saved there too (not on the Settings tab). Document builders in `documents.ts` are pure and tested by flattening the content tree
to text (`src/pdf/documents.test.ts`).

**Mark entry.** `src/marks/MarkGrid.tsx` is a keyboard-driven grid (`gridNav.ts` for movement,
`parseMark.ts` for shorthand such as `57` → 5.7, `10` → 1.0, `100` → 10.0). Entry speed is the key UX
requirement; don't add steps or confirmations to mark entry.

**Import/export.** `src/io/competitionFile.ts` defines a versioned, zod-validated file format
(`FORMAT_VERSION`). A change to the stored data model needs a matching schema (and possibly a
format version) change there, plus a Dexie version bump in `db.ts`.

**Legacy import.** `src/legacy/` (pure, no React or DB) reads Calculating For Windows event files
(`DATAnnnB.ROL`, one per event; layout in `docs/legacy-format.md`) with `readLegacyFiles`, groups them into
competitions and `convertLegacyCompetition` turns one into a `CompetitionFile` plus warnings, which
`LegacyImportModal` (Import legacy button) reviews and writes with `importCompetition`. Only Solo Dance,
Single and Pairs events convert.
`src/legacy/write.ts` / `export.ts` go the other way (`exportLegacyEvents`, via `LegacyExportModal`) for dance events
with compulsory dances or a free dance, writing every checksum and the results tables the application
expects; `src/io/zip.ts` zips the files. Figures events export too, for any non-empty combination of figures, short and long (`figuresSupported` in `profiles.ts`; a single programme and figures + long are unverified against the real app; the six phases are in `docs/legacy-format.md`). Tests build files with `src/legacy/fixtures.ts`; the real sample files are not in the repo (they hold real names).

**Offline.** `vite-plugin-pwa` precaches everything, including PDFs in `public/`
(`workbox.globPatterns` in `vite.config.ts`); updates wait for the user to click Reload.

## Conventions

- Scoring semantics follow the CIPA manual; where it is ambiguous, ask the user rather than
  choosing a rule interpretation. Add worked cases to `src/scoring/scoring.test.ts`. `src/scoring/golden.test.ts` scores 73 real events (marks in, placings out;
  names made up) against the results the legacy Calculating For Windows app printed, covering every tie-break
  rule; change its expectations only for a deliberate scoring change.
- Releasing: bump `version` in `package.json` and add an entry to `src/app/changelog.ts`
  ("What's New?" popup).
- The CIPA manual in `public/` is CIPA's document and not under Podium's 0BSD licence; link to it
  rather than copying its text into the app.
