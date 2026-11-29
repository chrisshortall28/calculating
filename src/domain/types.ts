export type Id = string;

export interface Competition {
  id: Id;
  name: string;
  date: string; // ISO yyyy-mm-dd, the first day
  /** How many days the competition runs (1–`MAX_DAYS`); unset = 1. See `domain/days.ts`. */
  days?: number;
  venue: string;
  /** Club colours (hex, e.g. "#0b1d3a") for the competition's card and title band; unset = defaults. */
  primaryColor?: string;
  secondaryColor?: string;
  /** The programme's welcome message (blank lines separate paragraphs); unset = a standard welcome. */
  welcome?: string;
  /** Default for the competition's events: later compulsory dances and figures start partway down the field. */
  rotateStartOrder?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Catalogue of compulsory dances, per competition so exports are self-contained. */
export interface Dance {
  id: Id;
  competitionId: Id;
  name: string;
}

/** Dance events are skated by solos, duos, couples or teams; figures & free events by singles or pairs. */
export type EntryType = 'solo' | 'duo' | 'couples' | 'team' | 'single' | 'pairs';
/** Dance: compulsory dances + free dance. Figures: compulsory figures + short/free programmes. */
export type EventDiscipline = 'dance' | 'figures';
/** Setup (no skaters yet) → ready (has skaters) → scoring (marks entered) → final (locked). */
export type EventStatus = 'setup' | 'ready' | 'scoring' | 'final';

export interface CompEvent {
  id: Id;
  competitionId: Id;
  name: string;
  /**
   * The event's number in the competition's schedule, as the organisers give it ("2A", "13"). Optional; an event
   * with one is titled "2A • Name" (see `domain/eventTitle.ts`).
   */
  number?: string;
  /**
   * The day of the competition the event is skated on, from 1; unset = day 1. Events' `order` is always sorted
   * by day, so every day 1 event comes before every day 2 event (see `domain/days.ts`).
   */
  day?: number;
  order: number;
  entryType: EntryType;
  /** Ordered list of compulsory dance ids (0–10; usually 1–2 for solo, 3–4 for team). */
  compulsoryDanceIds: Id[];
  hasFreeDance: boolean;
  discipline: EventDiscipline;
  /** Ordered compulsory figures (0–4; figures events only). */
  figures: EventFigure[];
  /** Short and free programmes (A + B marks; figures events only). */
  hasShort: boolean;
  hasLong: boolean;
  /** Factors applied to each part's marks in a judge's sum, in hundredths (300 = ×3). */
  factors: Factors;
  /** Ordered judge panel; may be empty until the day. */
  judgeIds: Id[];
  /**
   * Judges who sit in a seat instead of the panel's own judge for one part: segment id -> seat (the judge
   * in `judgeIds`) -> substitute. Absent for events whose panel never changes (see `domain/panels.ts`).
   */
  judgeSwaps?: Record<string, Record<Id, Id>>;
  /** The event's referee (a person from the judges roster; may also sit on the panel). Gives no marks. */
  refereeId?: Id;
  /** The event's assistant referee (also from the judges roster). Gives no marks. */
  assistantRefereeId?: Id;
  /** Rotating start order for this event: follow the competition's default, or force it on or off. */
  rotateStartOrder?: 'default' | 'on' | 'off';
  /**
   * Own start orders for parts that follow others: segment id (`fd`, `sp`, `lp`) -> entry ids in the order they
   * skate it. A part with none follows the entries' start order. See `domain/startOrder.ts`.
   */
  partOrders?: Record<string, Id[]>;
  /**
   * Where the event is split into sub-events skated at other places in the running order: each later sub-event,
   * in the order of its first part. The first sub-event is the event itself (its own `day` and `order`). Absent
   * for an event skated in one go (see `domain/splits.ts`).
   */
  splits?: EventSplit[];
  /**
   * A split event: whether the skating order of a later sub-event that starts with a free part is set from the
   * results of the sub-events before it (lowest placed first), so isn't known until they are scored. Unset =
   * yes; stored only as `false`.
   */
  laterOrderAfterResults?: boolean;
  status: EventStatus;
}

/**
 * A later sub-event of a split event: from part `from` (a segment id) up to the next split. Its `day` and `order`
 * work as an event's do, and its `order` shares the numbering of the competition's events.
 */
export interface EventSplit {
  from: string;
  day?: number;
  order: number;
}

export type FigureSide = 'L' | 'R';

/** A compulsory figure from the catalogue (`src/domain/figures.ts`), optionally on one side. */
export interface EventFigure {
  figureId: string;
  side?: FigureSide;
}

export interface Factors {
  figures: number;
  short: number;
  long: number;
}

export interface Skater {
  id: Id;
  competitionId: Id;
  name: string;
  club: string;
}

/** A competing unit in an event: a solo skater, a duo, or a team. */
export interface Entry {
  id: Id;
  eventId: Id;
  startOrder: number;
  skaterIds: Id[];
  /** Team name (teams) — optional display override for others. */
  teamName?: string;
  club?: string;
}

export interface Judge {
  id: Id;
  competitionId: Id;
  name: string;
}

/**
 * Segment keys identify what a mark is for:
 *  - `cd:<danceId>` compulsory dance (one mark)
 *  - `fd:A` / `fd:B` free dance A and B marks
 *  - `cf:<figureId>:<L|R|->` compulsory figure (one mark)
 *  - `sp:A` / `sp:B`, `lp:A` / `lp:B` short and free programme A and B marks
 */
export type SegmentKey =
  `cd:${string}` | 'fd:A' | 'fd:B' | `cf:${string}` | 'sp:A' | 'sp:B' | 'lp:A' | 'lp:B';

export interface Mark {
  eventId: Id;
  segmentKey: SegmentKey;
  judgeId: Id;
  entryId: Id;
  /** Integer tenths, 0–100 (57 = 5.7). */
  tenths: number;
}

export const MAX_COMPULSORY_DANCES = 10;
export const MAX_FIGURES = 4;
