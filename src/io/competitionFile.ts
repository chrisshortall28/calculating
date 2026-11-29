import { z } from 'zod';
import { db, newId } from '../db/db';
import { sortEventsByDay, statusForEntries } from '../db/repo';
import { dayCount, eventDay, MAX_DAYS } from '../domain/days';
import { hasPartOrders } from '../domain/startOrder';
import { hasSwaps } from '../domain/panels';
import { NO_FACTORS } from '../domain/segments';
import { MAX_COMPULSORY_DANCES, MAX_FIGURES, type Id, type SegmentKey } from '../domain/types';

/** 2: figures & free events. Version 1 files are read as having only dance events. */
export const FORMAT_VERSION = 2;
/** 3: events with different judges for some parts (`judgeSwaps`). Only written when an event has some, so other files stay readable by older versions. */
export const SWAPS_FORMAT_VERSION = 3;

/** 4: events with their own start orders for later parts (`partOrders`). Only written when an event has some. */
export const ORDERS_FORMAT_VERSION = 4;

/** 5: events with an event number (`number`). Only written when an event has one. */
export const NUMBERS_FORMAT_VERSION = 5;

/** 6: competitions over several days (`days`, and events' `day`). Only written when a competition has more than one. */
export const DAYS_FORMAT_VERSION = 6;

/** 7: events split into sub-events at other places in the running order (`splits`). Only written when an event is split. */
export const SPLITS_FORMAT_VERSION = 7;

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);

const segmentKey = z.custom<SegmentKey>(
  (v) => typeof v === 'string' && (/^(fd|sp|lp):[AB]$/.test(v) || v.startsWith('cd:') || v.startsWith('cf:')),
);

/** In hundredths: 1–100000 (0.01–1000). */
const factor = z.number().int().min(1).max(100_000);

const fileSchema = z.object({
  app: z.literal('podium'),
  formatVersion: z.union([
    z.literal(1),
    z.literal(FORMAT_VERSION),
    z.literal(SWAPS_FORMAT_VERSION),
    z.literal(ORDERS_FORMAT_VERSION),
    z.literal(NUMBERS_FORMAT_VERSION),
    z.literal(DAYS_FORMAT_VERSION),
    z.literal(SPLITS_FORMAT_VERSION),
  ]),
  exportedAt: z.string(),
  competition: z.object({
    id: z.string(),
    name: z.string(),
    date: z.string(),
    days: z.number().int().min(1).max(MAX_DAYS).optional(),
    venue: z.string(),
    primaryColor: hexColor.optional(),
    secondaryColor: hexColor.optional(),
    welcome: z.string().optional(),
    rotateStartOrder: z.boolean().optional(),
    createdAt: z.number(),
    updatedAt: z.number(),
  }),
  dances: z.array(z.object({ id: z.string(), competitionId: z.string(), name: z.string() })),
  skaters: z.array(
    z.object({ id: z.string(), competitionId: z.string(), name: z.string(), club: z.string() }),
  ),
  judges: z.array(z.object({ id: z.string(), competitionId: z.string(), name: z.string() })),
  events: z.array(
    z.object({
      id: z.string(),
      competitionId: z.string(),
      name: z.string(),
      number: z.string().optional(),
      day: z.number().int().min(1).max(MAX_DAYS).optional(),
      order: z.number(),
      entryType: z.enum(['solo', 'duo', 'couples', 'team', 'single', 'pairs']),
      compulsoryDanceIds: z.array(z.string()).max(MAX_COMPULSORY_DANCES),
      hasFreeDance: z.boolean(),
      discipline: z.enum(['dance', 'figures']).default('dance'),
      figures: z
        .array(z.object({ figureId: z.string(), side: z.enum(['L', 'R']).optional() }))
        .max(MAX_FIGURES)
        .default([]),
      hasShort: z.boolean().default(false),
      hasLong: z.boolean().default(false),
      factors: z.object({ figures: factor, short: factor, long: factor }).default(() => ({ ...NO_FACTORS })),
      judgeIds: z.array(z.string()),
      judgeSwaps: z.record(z.string(), z.record(z.string(), z.string())).optional(),
      refereeId: z.string().optional(),
      assistantRefereeId: z.string().optional(),
      rotateStartOrder: z.enum(['default', 'on', 'off']).optional(),
      partOrders: z.record(z.string(), z.array(z.string())).optional(),
      splits: z
        .array(
          z.object({
            from: z.string(),
            day: z.number().int().min(1).max(MAX_DAYS).optional(),
            order: z.number(),
          }),
        )
        .optional(),
      laterOrderAfterResults: z.boolean().optional(),
      status: z.enum(['setup', 'ready', 'scoring', 'final']),
    }),
  ),
  entries: z.array(
    z.object({
      id: z.string(),
      eventId: z.string(),
      startOrder: z.number(),
      skaterIds: z.array(z.string()),
      teamName: z.string().optional(),
      club: z.string().optional(),
    }),
  ),
  marks: z.array(
    z.object({
      eventId: z.string(),
      segmentKey,
      judgeId: z.string(),
      entryId: z.string(),
      tenths: z.number().int().min(0).max(100),
    }),
  ),
});

export type CompetitionFile = z.infer<typeof fileSchema>;

/** `partOrders` with new ids for the entries. */
function remapPartOrders(orders: Record<string, string[]> | undefined, id: (old: string) => string) {
  if (!orders) return undefined;
  return Object.fromEntries(Object.entries(orders).map(([segmentId, ids]) => [segmentId, ids.map(id)]));
}

/** A segment id with a new id for a compulsory dance's (`cd:<danceId>`). */
const remapSegmentId = (segmentId: string, id: (old: string) => string) =>
  segmentId.startsWith('cd:') ? `cd:${id(segmentId.slice(3))}` : segmentId;

/** `splits` with new dance ids in the parts they start with, and `order` moved on by `offset`. */
function remapSplits(
  splits: { from: string; day?: number; order: number }[] | undefined,
  id: (old: string) => string,
  offset = 0,
) {
  return splits?.map((s) => ({ ...s, from: remapSegmentId(s.from, id), order: s.order + offset }));
}

/** `judgeSwaps` with new ids: the segment ids of compulsory dances (`cd:<danceId>`), seats and substitutes are judge ids. */
function remapSwaps(swaps: Record<string, Record<string, string>> | undefined, id: (old: string) => string) {
  if (!swaps) return undefined;
  return Object.fromEntries(
    Object.entries(swaps).map(([segmentId, seats]) => [
      segmentId.startsWith('cd:') ? `cd:${id(segmentId.slice(3))}` : segmentId,
      Object.fromEntries(Object.entries(seats).map(([seat, sub]) => [id(seat), id(sub)])),
    ]),
  );
}

export async function exportCompetition(competitionId: Id): Promise<CompetitionFile> {
  const competition = await db.competitions.get(competitionId);
  if (!competition) throw new Error('Competition not found');
  const events = await db.events.where({ competitionId }).toArray();
  const eventIds = events.map((e) => e.id);
  return {
    app: 'podium',
    formatVersion: events.some((e) => e.splits?.length)
      ? SPLITS_FORMAT_VERSION
      : dayCount(competition) > 1 || events.some((e) => (e.day ?? 1) > 1)
        ? DAYS_FORMAT_VERSION
        : events.some((e) => e.number)
          ? NUMBERS_FORMAT_VERSION
          : events.some(hasPartOrders)
            ? ORDERS_FORMAT_VERSION
            : events.some(hasSwaps)
              ? SWAPS_FORMAT_VERSION
              : FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    competition,
    dances: await db.dances.where({ competitionId }).toArray(),
    skaters: await db.skaters.where({ competitionId }).toArray(),
    judges: await db.judges.where({ competitionId }).toArray(),
    events,
    entries: await db.entries.where('eventId').anyOf(eventIds).toArray(),
    marks: await db.marks.where('eventId').anyOf(eventIds).toArray(),
  };
}

export function parseCompetitionFile(json: unknown): CompetitionFile {
  const result = fileSchema.safeParse(json);
  if (!result.success) {
    throw new Error(`Not a valid Podium competition file: ${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/**
 * Imports a competition. `mode: 'copy'` gives everything fresh ids (safe to import
 * alongside the original); `mode: 'replace'` overwrites the competition with the same id.
 */
export async function importCompetition(file: CompetitionFile, mode: 'copy' | 'replace') {
  const map = new Map<string, string>();
  const id = (old: string) => {
    if (mode === 'replace') return old;
    let v = map.get(old);
    if (!v) map.set(old, (v = newId()));
    return v;
  };
  const compId = id(file.competition.id);
  const now = Date.now();

  await db.transaction('rw', db.tables, async () => {
    if (mode === 'replace') {
      const eventIds = await db.events.where({ competitionId: compId }).primaryKeys();
      await db.marks.where('eventId').anyOf(eventIds).delete();
      await db.entries.where('eventId').anyOf(eventIds).delete();
      await db.events.where({ competitionId: compId }).delete();
      await db.dances.where({ competitionId: compId }).delete();
      await db.skaters.where({ competitionId: compId }).delete();
      await db.judges.where({ competitionId: compId }).delete();
    }
    await db.competitions.put({
      ...file.competition,
      id: compId,
      name: mode === 'copy' ? `${file.competition.name} (imported)` : file.competition.name,
      updatedAt: now,
    });
    await db.dances.bulkPut(file.dances.map((d) => ({ ...d, id: id(d.id), competitionId: compId })));
    await db.skaters.bulkPut(file.skaters.map((s) => ({ ...s, id: id(s.id), competitionId: compId })));
    await db.judges.bulkPut(file.judges.map((j) => ({ ...j, id: id(j.id), competitionId: compId })));
    await db.events.bulkPut(
      file.events.map((e) => ({
        ...e,
        id: id(e.id),
        competitionId: compId,
        compulsoryDanceIds: e.compulsoryDanceIds.map(id),
        judgeIds: e.judgeIds.map(id),
        ...(e.judgeSwaps ? { judgeSwaps: remapSwaps(e.judgeSwaps, id) } : {}),
        ...(e.partOrders ? { partOrders: remapPartOrders(e.partOrders, id) } : {}),
        ...(e.splits ? { splits: remapSplits(e.splits, id) } : {}),
        refereeId: e.refereeId && id(e.refereeId),
        assistantRefereeId: e.assistantRefereeId && id(e.assistantRefereeId),
        // Files from before the ready status: setup events with skaters are ready.
        status: statusForEntries(e.status, file.entries.filter((en) => en.eventId === e.id).length),
      })),
    );
    await db.entries.bulkPut(
      file.entries.map((e) => ({
        ...e,
        id: id(e.id),
        eventId: id(e.eventId),
        skaterIds: e.skaterIds.map(id),
      })),
    );
    await db.marks.bulkPut(
      file.marks.map((m) => ({
        ...m,
        eventId: id(m.eventId),
        judgeId: id(m.judgeId),
        entryId: id(m.entryId),
        segmentKey: m.segmentKey.startsWith('cd:')
          ? (`cd:${id(m.segmentKey.slice(3))}` as SegmentKey)
          : m.segmentKey,
      })),
    );
  });
  return compId;
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileNameFor = (name: string, ext: string) =>
  `${
    name
      .replace(/[^\w\- ]+/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'competition'
  }.${ext}`;

/**
 * Adds a file's events to a competition that already exists, leaving that competition's own details
 * alone. Everything gets fresh ids. Dances, judges and skaters the competition already has (same name;
 * for skaters the same club too, ignoring case) are reused instead of added again. Returns the number
 * of events added.
 */
export async function importEventsInto(file: CompetitionFile, competitionId: Id) {
  const map = new Map<string, string>();
  const fresh = (old: string) => {
    let v = map.get(old);
    if (!v) map.set(old, (v = newId()));
    return v;
  };
  const key = (...parts: string[]) => parts.map((p) => p.trim().toLowerCase()).join('\u0000');

  await db.transaction('rw', db.tables, async () => {
    const target = await db.competitions.get(competitionId);
    if (!target) throw new Error('Competition not found');

    const reuse = <T extends { id: string }>(incoming: T[], existing: T[], keyOf: (x: T) => string): T[] => {
      const byKey = new Map(existing.map((x) => [keyOf(x), x.id]));
      const added: T[] = [];
      for (const x of incoming) {
        const found = byKey.get(keyOf(x));
        if (found) map.set(x.id, found);
        else {
          byKey.set(keyOf(x), fresh(x.id));
          added.push(x);
        }
      }
      return added;
    };

    const dances = reuse(file.dances, await db.dances.where({ competitionId }).toArray(), (d) => key(d.name));
    const skaters = reuse(file.skaters, await db.skaters.where({ competitionId }).toArray(), (s) =>
      key(s.name, s.club),
    );
    const judges = reuse(file.judges, await db.judges.where({ competitionId }).toArray(), (j) => key(j.name));
    await db.dances.bulkAdd(dances.map((d) => ({ ...d, id: fresh(d.id), competitionId })));
    await db.skaters.bulkAdd(skaters.map((s) => ({ ...s, id: fresh(s.id), competitionId })));
    await db.judges.bulkAdd(judges.map((j) => ({ ...j, id: fresh(j.id), competitionId })));

    // After the competition's own events and sub-events, in the file's running order (renumbered below).
    const existing = await db.events.where({ competitionId }).toArray();
    const firstOrder =
      Math.max(-1, ...existing.flatMap((e) => [e.order, ...(e.splits ?? []).map((s) => s.order)])) + 1;
    const lastDay = (d: { day?: number }) => (eventDay(d, target) > 1 ? eventDay(d, target) : undefined);
    await db.events.bulkAdd(
      file.events.map((e) => ({
        ...e,
        id: fresh(e.id),
        competitionId,
        order: firstOrder + e.order,
        // On the same day of this competition, or its last day if it has fewer.
        day: lastDay(e),
        ...(e.splits
          ? { splits: remapSplits(e.splits, fresh, firstOrder)!.map((s) => ({ ...s, day: lastDay(s) })) }
          : {}),
        compulsoryDanceIds: e.compulsoryDanceIds.map(fresh),
        judgeIds: e.judgeIds.map(fresh),
        ...(e.judgeSwaps ? { judgeSwaps: remapSwaps(e.judgeSwaps, fresh) } : {}),
        ...(e.partOrders ? { partOrders: remapPartOrders(e.partOrders, fresh) } : {}),
        refereeId: e.refereeId && fresh(e.refereeId),
        assistantRefereeId: e.assistantRefereeId && fresh(e.assistantRefereeId),
        status: statusForEntries(e.status, file.entries.filter((en) => en.eventId === e.id).length),
      })),
    );
    await db.entries.bulkAdd(
      file.entries.map((e) => ({
        ...e,
        id: fresh(e.id),
        eventId: fresh(e.eventId),
        skaterIds: e.skaterIds.map(fresh),
      })),
    );
    await db.marks.bulkAdd(
      file.marks.map((m) => ({
        ...m,
        eventId: fresh(m.eventId),
        judgeId: fresh(m.judgeId),
        entryId: fresh(m.entryId),
        segmentKey: m.segmentKey.startsWith('cd:')
          ? (`cd:${fresh(m.segmentKey.slice(3))}` as SegmentKey)
          : m.segmentKey,
      })),
    );
    await sortEventsByDay(competitionId);
    await db.competitions.update(competitionId, { updatedAt: Date.now() });
  });
  return file.events.length;
}
