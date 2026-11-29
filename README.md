# Podium

<p align="center">
  <img src="docs/images/banner.jpg" alt="Podium: artistic roller skating scoring" width="100%">
</p>

<p align="center">
  <a href="https://chrisshortall28.github.io/calculating/"><strong>🚀 Open Podium</strong></a> ·
  <a href="#deployment-and-installing">📲 Install it</a> ·
  <a href="#scoring-rules-cipa-system-of-scoring">🏆 Scoring rules</a> ·
  <a href="#development">🛠️ Develop</a>
</p>

**Podium is the Calculator's companion for artistic roller skating competitions.** Set up the
events, skaters, dances and judges, then key in the judges' marks as the skaters come off the
floor. Podium works out the placings by the **CIPA system of scoring** and has the judge sheets
and results PDFs ready to print.

## ✨ Highlights

- ⚡ **Fast mark entry.** A keyboard-driven grid built for speed: type `57` for 5.7 or `10`
  for 1.0 (a full 10.0 is `100` with auto-advance off), and the cursor moves on by itself. Enter marks judge by judge or entry by entry.
- 🏆 **CIPA majority scoring.** The table of victories, majority victories and every tie-break
  rule (6A/6B, 7B, 7C, 7A, 8) are applied automatically.
- 🔍 **Every tie explained.** The Results tab shows which rule decided each tied place and the
  numbers behind it, with a link to the CIPA manual.
- 🖨️ **PDFs in one click.** Judge sheets; standard, with-marks and guest-judges results; and a
  programme for spectators (an A5 booklet that comes to a multiple of 4 pages, ready to fold) with
  club-coloured covers and each event's skating order.
- 📅 **One day or several.** A competition can run over several days: put each event on its day, and
  the programme is laid out by day, with results, skating order and judge sheets printable a day at a time.
  An event can be split into sections, such as the compulsory dances on one day and the free dance the
  next, each at its own place in the running order, and still scored as one event.
- 📴 **Works offline.** Podium is an installable app that runs entirely in the browser, with no
  server and no sign-in. Your data stays on your device.
- 💾 **Backup and transfer.** Export a competition to a `.pod` file and import it on another
  device (older `.json` backups still import). [`examples/podium-demo.pod`](examples/podium-demo.pod) is a
  fictional competition to try: it has events with no ties and events showing each tie-break rule.
  [`examples/podium-weekend-demo.pod`](examples/podium-weekend-demo.pod) is a fully marked two-day
  competition: compulsory dances and figures on the Saturday, the free skating on the Sunday, and
  duo and team events to close, with some ties.
  Competitions from the old Calculating For Windows program can be imported from its event files,
  and dance events exported back for it.
- 🌙 **Light and dark themes**, and competitions can take their club colours.

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/scoring.png" alt="Scoring tab: the mark-entry grid "><br><sub><b>Scoring:</b> key in marks.</sub></td>
    <td width="50%"><img src="docs/images/results.png" alt="Results tab: final placings with the tie-break rules used"><br><sub><b>Results:</b> placings, with each tie-break rule explained.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/events.png" alt="A competition's events with their progress"><br><sub><b>Events:</b> every event's progress at a glance.</sub></td>
    <td width="50%"><img src="docs/images/results-dark.png" alt="Results tab in the dark theme"><br><sub><b>Dark theme:</b> easy on the eyes at the calculator's table.</sub></td>
  </tr>
</table>

<sub>The screenshots use a made-up competition, and every name in them is fictional.</sub>

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # scoring engine, mark parser, grid navigation, import/export
npm run typecheck
npm run build      # production build + service worker in dist/
npm run build:pages && npm run preview:pages   # the GitHub Pages build, at http://localhost:4173/calculating/
npm run generate-icons                         # regenerate PNG icons after changing public/favicon.svg
```

## Deployment and installing

Every push to `main` type-checks, runs the tests and, only if they pass, deploys to GitHub Pages
(`.github/workflows/deploy.yml`): **https://chrisshortall28.github.io/calculating/**
Pushes to other branches and pull requests are type-checked and tested without deploying
(`.github/workflows/test.yml`).

One-time setup: repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.

To install on the competition laptop, open the URL while online in Chrome or Edge and use
**Install Podium** (the install icon in the address bar). The app then works fully offline.
When a new version is deployed, the app shows "Update available" the next time it starts
online; nothing changes unless the Calculator clicks Reload.

To release a new version, bump `version` in `package.json` (shown in the status bar) and add an
entry to `src/app/changelog.ts` (shown in the "What's New?" popup when the version is clicked).

## Layout

| Path            | What                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/scoring/`  | **Pure scoring engine**, with no React or DB code. `calculateEvent()` turns marks into placings and explanations.                           |
| `src/marks/`    | Mark parsing (`57` → 5.7) and the keyboard-driven mark-entry grid.                                                                          |
| `src/domain/`   | Types, segments (compulsory dances or figures, and the A/B-marked free dance and programmes), the figures catalogue, entry display helpers. |
| `src/db/`       | Dexie schema and repository functions, which cascade deletes of marks.                                                                      |
| `src/io/`       | Competition file export/import (versioned, validated with zod).                                                                             |
| `src/legacy/`   | Reader and converter for Calculating For Windows event files (see [`docs/legacy-format.md`](docs/legacy-format.md)).                        |
| `src/pdf/`      | Judge sheets, results and programme PDFs (pdfmake, lazy-loaded).                                                                            |
| `src/features/` | Screens: home, competitions, events, rosters, scoring, results.                                                                             |
| `public/`       | Icons, and the CIPA scoring manual (`2009 - The CIPA System of Scoring.pdf`) linked from the results.                                       |

## Scoring rules (CIPA system of scoring)

Implemented in `src/scoring/index.ts` from the 2009 CIPA scoring manual (pages 4–13 are the rules;
the worked examples C-1 to D-4 are on pages 24–31). Rule numbers are the manual's.

Events are **Dance** (compulsory dances and a free dance) or **Figures & Free** (up to four
compulsory figures, and a short and/or free programme). Compulsory dances and figures get one mark
per judge; the free dance and each programme an A and a B (artistic impression) mark.

1. **Sums**: each judge's sum for an entry is the total of all their marks in the event (A+B for
   the free dance and programmes). Compulsory dances are not factored, and nor is a free dance on its
   own. In a dance event with compulsory dances and a free dance, the free dance (its A and B marks)
   is multiplied by half the number of compulsory dances, as in Calculating For Windows, so the
   dances together and the free dance each make up half the total: 1 dance + free dance is 1 : ½,
   2 dances + free dance 1 : 1. In a Figures & Free event each
   part's marks are multiplied by the event's factor for it (to two decimal places, editable in
   Setup). The defaults: short and free programmes 1 : 3; figures with both programmes one per
   figure, 1, 3 (two figures: 2 : 1 : 3); any other mix, all 1.
2. **Table of victories** (rules 2–3): every pair of entries is compared judge by judge; the
   higher sum wins that judge's victory. Equal sums go to the higher B mark — the free dance's;
   in singles and pairs free skating, the free then the short programme's; with figures, none —
   and are still equal, half a victory each.
3. **Majority victories** (rule 4): an entry has a majority victory over another when more than
   half the judges' victories are its own (exactly half: half a majority victory each).
4. **Placing** (rule 5): most majority victories takes the highest open place.
5. **Ties on majority victories**, in order:
   - **6A / 6B** separate victories — judges' victories between the tied entries only
     (6A three or more tied, 6B two tied)
   - **7B** total of all judges' B marks: the free dance's (dance events with a free dance); the
     free, then the short programme's (Figures & Free events without figures, one 7B step each).
     Events with figures skip 7B.
   - **7C** total victories against every entry
   - **7A** total sums (factored)
   - **8** still equal: the entries share the place, and the places below are used up.

   A rule that separates the tied entries places them all in its order; entries still level on
   it go on to the next rule. Only once every tied entry is placed does rule 5 resume.

### Where the working is shown

- **Results tab**: a Rule column on tied places (e.g. `7A`; hover for the rule), "How ties were
  resolved" with the values compared at each rule and a link to the manual, the judges' equal
  sums (rule 3), and the Table of Victories.
- **Results PDFs**: a short Rule column with a key to the rules used; "Results with marks" adds
  the tie explanations and the table of victories. The guest judges PDF shows placings only (tied
  places marked `=`), with no rules.

Rules 6A and 6B are shown as "6A (S.M.V.)" and "6B (S.M.V.)" (separate majority victories); labels come from `ruleLabel()`
in `src/scoring/rules.ts`.

The manual (`public/2009 - The CIPA System of Scoring.pdf`) is linked from "How ties were
resolved", opening at page 4, and is precached so it opens offline. If it is renamed, update
`CIPA_MANUAL_URL` in `src/features/results/PlacementRule.tsx`.

### Not modelled

No such events in Podium, so not implemented: original dance (rules 3 and 7B's O.D. steps).
Worked examples live in `src/scoring/scoring.test.ts`.

### Changing judges during an event

The panel's places are **seats** (J1, J2, …). A wrong name can be renamed, a wrong judge changed for the whole
event (their marks go to the new judge), or a different judge can take a seat for some dances or figures
(*Judges by section* on the event's Judges tab). Scoring treats a seat as one judge across the whole event: its
sums, victories and rankings add up the marks of whoever sat in it, so the panel size stays the same.

### Rotating start order

The CIPA manual says nothing about skating order, so this is Podium's own optional feature and never
affects scoring. With it on (a competition default in Settings, overridable per event), the field is
split into one group per compulsory dance or figure, the bigger groups first, and each part starts with
the first skater of its group: 8 skaters and 2 dances start with #1 and #5; 13 skaters and 3 dances
with #1, #6 and #10 (`src/domain/startOrder.ts`). The judge sheets and the scoring grid keep the
entries' order and mark who skates first.

### Skating order for later parts

Every part is skated in the event's start order (the Entries tab) unless it comes after other parts: the
free dance after the compulsory dances, the short or free programme after the figures. Those can be given
an order of their own (`CompEvent.partOrders`, entry ids per part), on the Entries tab: dragged,
randomised, or set from the placings after the parts before it, lowest placed first. A part without one
follows the start order, so older events and files are unchanged. Display only: it is never read by scoring.

### Split events

An event can be split, between any two of its parts and as often as needed, into sections skated at
their own places in the running order: the compulsory dances on day 1 and the free dance on day 2, or later
the same day with other events in between (`CompEvent.splits`, `src/domain/splits.ts`). The event is
still scored and placed as one; only the Events tab, the programme, skating order and judge sheets follow
the sections, and a split event's judge sheets have no Total points or Place. Each section can also
have results of its own, from its parts alone at face value, as the results from one kind of part are.
By default a later section that starts with a free part has its skating order set from the results before it
(`laterOrderAfterResults`), and until that order is saved the programme says it will be published after them.

### Compulsory figures

The 53 figures are built in (`src/domain/figures.ts`), shown as e.g. "39. Paragraph Loops BOI -
BIO" — the edges without the starting foot. Figures 42–53 combine several turns, so they are
named by those turns and show only the edge they start on, e.g. "42. Counter, Bracket & Counter FO". Each figure in an event is on the left, the right,
or unspecified. A figure's number is stored in its marks' keys, so numbers must never be reused.

## Licence

Podium is free to use, copy, modify and share for any purpose, under the [BSD Zero Clause
License](LICENSE). The open-source packages it is built on keep their own (permissive) licences;
see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The CIPA scoring manual in `public/` is CIPA's document and is not covered by Podium's licence.
