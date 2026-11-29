/** Release notes shown in the "What's New?" popup, newest first. Add an entry when bumping package.json's version. */
export interface Release {
  version: string;
  /** yyyy-mm-dd */
  date?: string;
  changes: string[];
}

export const CHANGELOG: Release[] = [
  {
    version: '1.9.1',
    date: '2026-11-29',
    changes: [
      'Split events: an event can now be split into sub-events, such as the compulsory dances on one day and the free dance the next, or later the same day with other events in between. Turn on Split into sub-events in the event’s setup and tick Split here between parts, as many times as needed. The event is still scored as one, and its page is unchanged. By default the skating order of a later free dance or programme is set from the results before it, and until it is, the programme says it will be published after them; untick Skating order set later in the setup to list the skaters as usual. Each sub-event has a day of its own, chosen at the top of its part of the list.',
      'Events tab: each sub-event has its own row, which can be dragged to its place in the running order or onto another day, though never above the sub-event it follows.',
      'PDFs for a split event: the programme, skating order and judge sheets put each sub-event at its place in the running order, and judge sheets come a set per sub-event, with no Total points or Place. Results can be made for a sub-event from its parts alone. In the competition’s PDF window, a split event’s final results and each sub-event’s results are listed under it; picking a day ticks the results of that day’s sub-events of events that finish later, and the final results of the events that finish that day. When a PDF has an event’s final results and some of its sub-events’ results, they come together, the sub-events first, with the final results subtitled Final Results.',
      'Results PDFs from some parts alone (one kind of part, or a sub-event) now say “Results for” the parts they cover, rather than “Based on”.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-11-29',
    changes: [
      'Competitions over several days: set how many days a competition runs in its details, and choose each event’s day. The Events tab lists the events under each day, and they can be dragged from one day to another. The competition’s PDF window can pick a day’s events for skating orders, judge sheets and results, and results and judge sheets show the date of the event’s day.',
      'Results with marks PDF, ready to hand out as printed: each event now has three pages, each under the event’s title: the results and officials; the table of victories, with how every tie was resolved beneath it; and all the judges’ marks in one table, in placing order. Each page is kept whole, never split onto the next, and larger events are set a little smaller so they still fit.',
      'Programme PDF, ready to print as it comes: the booklet always has a multiple of 4 pages, so it folds with no blank pages, with Notes pages to fill any gap and a back cover with the competition’s name, date and venue. Events are listed day by day, with each day starting a new page. Dance and figure names and duos’ names no longer break in awkward places, and who skates each dance or figure first is listed under the skaters. The default welcome message now reads “Welcome to the …” with the competition’s name and venue.',
      'Skating order: where a dance, figure or programme starts from a different skater, or has its own order, the scoring grid, judge sheets and skating order PDF number the skaters 1, 2, 3… in the order they skate it.',
      'Results tab: the judges’ marks are now one table, in placing order, with a column for each judge in each dance, figure or programme.',
      'PDF window: the pictures of each PDF now match it more closely, including whether it prints portrait or landscape.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-11-15',
    changes: [
      'Podium on a phone: every page now fits a phone screen without scrolling sideways. Page headers are shorter so the content starts near the top, all of an event’s tabs stay on screen, buttons are big enough to tap, and skater, judge, roster and results lists give each detail its own line.',
      'Entering marks on a phone: the Scoring tab now shows each skater as a block, with their name on one line and a box for each judge’s mark in a row beneath (two rows where judges give A and B marks), so a whole panel of up to seven judges fits across the screen. The dances, figures or programmes are a row of buttons that stays at the top as you scroll, with the options (view by, fill order, auto-advance and Clear marks) behind the button beside them. Mark final is at the end of the marks. Marks are typed with the phone’s own keyboard; the number pad is for tablets and laptops only. Larger screens are unchanged.',
      'Programme PDF: the spectators’ programme is now an A5 booklet.',
    ],
  },
  {
    version: '1.7.1',
    date: '2026-11-09',
    changes: [
      'Skating order: the free dance, short programme and free programme can now have a skating order of their own. On an event’s Entries tab, pick the part next to Start order to change its order, or to set it from the results so far with the lowest placed skating first; until you do, every part follows the start order as before. The scoring grid, judge sheets and skating order PDF follow each part’s order. This replaces the Reverse order by results button.',
      'Calculating For Windows: importing and exporting event files now keeps the skating order, including a different order for the free dance or programmes.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-11-08',
    changes: [
      'PDFs: the PDF button on an event and on a competition now opens a window to create PDFs from, with a picture of what each will look like. It stays open, so several PDFs can be made one after another. It includes a new skating order PDF, a page for each dance, figure or programme listing the skaters in the order they skate it, in the competition’s colours. Judge sheets can be printed for just the dances, figures or programmes you choose, either all on one sheet per judge or a sheet per part. An event’s results can be created from just the compulsory dances, the free dance (or the figures, short programme or free programme) as soon as those are fully marked, without waiting for the rest. The programme’s welcome message is now written and saved in the competition’s PDF window instead of the Settings tab.',
      'Rotating skating order: the scoring grid and per-dance judge sheets now list each dance or figure starting from its first skater, with the skaters’ start numbers kept, and the programme PDF names who skates each dance or figure first. The switch is also offered when you create a competition.',
      'Judges: judges can now change during an event. On an event’s Judges tab, rename a judge, change the judge for the whole event (their marks go to the new judge), or use Judges by section to have a different judge in a seat for later dances or figures. Results and PDFs show who judged what. Events can also have an assistant referee, shown on the results; Calculating For Windows files are read and written for it too, though the place in those files is a best guess that has not been checked against the old program.',
      'Entering skaters and events: paste a list of skaters straight from a spreadsheet, where first name and surname columns are joined, extra columns such as Age are ignored, and you can check or change what each column holds. Importing from Calculating For Windows can now add the events to a competition you already have. There is a warning when an event’s name is already used in the competition, and skater, judge and referee name boxes suggest names that start with what you type.',
      'Smaller changes: Skater by skater is now the first (and default) fill order when scoring, and Firefox users get an explanation before the browser asks to keep Podium’s data safe.',
    ],
  },
  {
    version: '1.6.4',
    date: '2026-11-05',
    changes: [
      'Fixes to the Calculating For Windows export: all event types can now be exported, including Figures & Free events with only a short or long programme, or figures and a long programme. Scores that have not been entered yet are now left blank rather than defaulting to 0.0.',
    ],
  },
  {
    version: '1.6.3',
    date: '2026-11-03',
    changes: [
      'Importing from the old Calculating For Windows program now asks for what the files do not say: a competition date it could not read, the names of dances it does not know, and the entry type (solo, duo, couples or team) of Solo Dance events, before anything is imported.',
      'Exporting Figures & Free events for Calculating For Windows is now enabled, following validation testing against events made in that program. Single and Pairs events with figures only, figures and a short programme, short and free programmes, or all three can be exported; other combinations are listed as not exported.',
      'Pairs events no longer offer compulsory figures when you create or edit them.',
    ],
  },
  {
    version: '1.6.2',
    date: '2026-10-31',
    changes: [
      'Import Couples Dance events from the old Calculating For Windows program: they come across as couples events, with both skaters’ names, their compulsory dances and any free dance.',
      'Judge sheets printed with a separate sheet for each dance or figure now keep events of up to 24 skaters on one page: with more than 12 skaters the extra skaters go in a second column on the right.',
      'New Reverse order by results button on the Skater tab: once some dances, figures or programmes are fully marked, it puts the lowest placed so far first and the highest placed last, for skating the free dance in reverse order of the compulsory dances. Ties keep their order.',
      'New PDF option Judge sheets, free dance only (programmes only for figures events), for events that also have compulsory dances or figures.',
    ],
  },
  {
    version: '1.6.1',
    date: '2026-10-26',
    changes: [
      'Export a competition for the old Calculating For Windows program: open the competition, click Export and choose Calculating For Windows files (.zip). Dance events (compulsory dances, a free dance, or both) are exported, one file each, with the results the old program expects; anything that cannot be exported is listed first.',
      'The Export button is now a menu: Podium file (.pod) is the same as before.',
      'Dance events with compulsory dances and a free dance now weigh the free dance as Calculating For Windows does: half the number of compulsory dances, so one dance and the free dance count 1 : ½ and two dances and the free dance 1 : 1. Results show the factors, and the old program’s own files agree.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-10-26',
    changes: [
      'Import competitions from the old Calculating For Windows program: on the Competitions page click Import legacy, choose the competition’s event (.ROL) files, check the summary and import. Solo Dance, Single and Pairs events come across with their judges, skaters and marks; anything skipped or guessed is listed before you import.',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-10-19',
    changes: [
      'Optional rotating start order: turn it on for a competition (Settings) or for a single event, and the 2nd and later compulsory dances or figures start partway down the field (8 skaters, 2 dances: #1 then #5). Judge sheets and the scoring grid keep the original order, mark who skates first, and the Entries tab lists the first skater of each dance or figure.',
      'Judge sheets can also be printed with a separate sheet for each dance or figure (no totals), from the PDF menu or an event’s Results tab.',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-10-18',
    changes: [
      'Competitions have a new Stats tab with medal tables for clubs and skaters, entries per club, and the busiest skaters. It covers the events that have every mark entered and updates as marks go in.',
    ],
  },
  {
    version: '1.3.2',
    date: '2026-10-18',
    changes: [
      'The compulsory figures list now includes figures 42 to 53 (the combined junior and senior figures from the 2026 World Skate regulations).',
    ],
  },
  {
    version: '1.3.1',
    date: '2026-10-08',
    changes: [
      'Scoring has an optional on-screen number pad for entering marks with the mouse or a finger. Turn it on with the Number pad switch; it sits beside the grid and is remembered.',
      'Typing 10 now enters 1.0, like any other two digits. For a full 10.0, turn off Auto-advance and type 100.',
      'The scoring options (direction, Auto-advance, Number pad, Clear marks, Mark final) are now in a toolbar at the top, and the dance buttons are larger with each dance’s progress along their bottom edge.',
      'Events have previous and next arrows beside their title, to move through the events without going back to the list.',
      'Opening an event, including with the View button, now lands on the most useful tab for its status: skaters, judges, scoring or results.',
      'The home page’s “Calculating an event?” box has an Import button, and the latest competition is now headed “Your latest competition”.',
      'On phones, the breadcrumb no longer repeats the page’s name above its title.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-10-06',
    changes: [
      'The table of victories has been reworked: it shows each judge’s ranking instead of their sum, and hovering a v, MV, TV or S.M.V. cell highlights the rankings it was worked out from. The results with marks PDF follows suit.',
      'Events now have a Ready status between Setup and Scoring: an event is ready once it has entries.',
      'Judges’ and referee’s sheets now print with a blank line to write the name on, instead of the assigned name.',
      'There is now an example competition file, examples/podium-demo.pod, with events decided by each tie-break rule.',
      'On iPhones and iPads, tapping an input no longer zooms the page in, and the skater form wraps on narrow screens.',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-10-03',
    changes: [
      'Open .pod files straight from your computer: double-click one, or choose Open with Podium, in the installed app (Chrome or Edge). If the competition is already on the device, you can replace it or add a copy.',
      '.pod files now show the Podium icon.',
      'In Figures & Free events, the “Long” programme is now called the “Free” programme.',
      'Each part’s table in the Results tab now lists the entries in that part’s placing order, with a Place column and each judge’s rank.',
      'Add a Randomise order button to an event’s skater list.',
      'Add several events in a row: turn on “Keep adding events” in the New event dialog to stay in it after each one is created.',
      'Event cards now fit on phone screens, and the skater and judge lists show that their names and clubs can be edited.',
      'The Scoring tab no longer shows the event result panel; the Results tab has the placings.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-09-27',
    changes: [
      'Run Figures & Free events for singles and pairs: up to four compulsory figures (each on the left, the right or unspecified), and a short and/or free programme with A and B marks.',
      'Figures & Free events are scored by the CIPA rules for figures and free skating, with factors for each part that you can change per event (by default the free programme counts three times the short).',
      'Dance events can now be for couples, as well as solos, duos and teams.',
      'The table of victories, in the Results tab and the results with marks PDF, now shows each tied entry’s separate majority victories (S.M.V.) and total B scores when those rules were used to resolve its tie.',
    ],
  },
  {
    version: '1.0.1',
    date: '2026-09-26',
    changes: [
      'Print a programme for spectators: a cover in the club colours, a welcome page listing the events, then the skaters in each event in skating order with its dances.',
      'Write the programme’s welcome message in the competition’s details, or leave it blank for a standard welcome.',
    ],
  },
  {
    version: '1.0.0',
    changes: [
      'First release of Podium.',
      'Set up competitions with events, skaters, judges and dances, including pasting in whole lists at once.',
      'Enter judges’ marks quickly in a keyboard-driven grid, with placings calculated as you go.',
      'Export judges’ sheets and results PDFs in the competition’s club colours.',
      'Save and restore competitions as .pod files.',
      'Works offline, in the browser or installed as an app.',
    ],
  },
];
