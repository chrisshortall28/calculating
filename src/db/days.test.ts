import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { danceEventDefaults } from '../domain/segments';
import { runningOrder } from '../domain/splits';
import { db } from './db';
import * as repo from './repo';

const event = (name: string) => ({
  name,
  entryType: 'solo' as const,
  compulsoryDanceIds: [],
  hasFreeDance: true,
  ...danceEventDefaults(),
});

/** The competition's events as "name@day", in order. */
async function listed(competitionId: string) {
  const events = await db.events.where({ competitionId }).sortBy('order');
  return events.map((e) => `${e.name}@${e.day ?? 1}`);
}

describe('events over several days', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  async function twoDays() {
    const compId = await repo.createCompetition({ name: 'C', date: '2026-10-17', venue: '' });
    await repo.updateCompetition(compId, { days: 2 });
    const a = await repo.createEvent(compId, event('A'));
    const b = await repo.createEvent(compId, { ...event('B'), day: 2 });
    const c = await repo.createEvent(compId, event('C'));
    return { compId, a, b, c };
  }

  it('adds a new event at the end of its day', async () => {
    const { compId } = await twoDays();
    expect(await listed(compId)).toEqual(['A@1', 'C@1', 'B@2']);
    const orders = (await db.events.where({ competitionId: compId }).sortBy('order')).map((e) => e.order);
    expect(orders).toEqual([0, 1, 2]);
  });

  it('moves an event to the end of its new day when its day changes', async () => {
    const { compId, a } = await twoDays();
    await repo.updateEvent(a, { day: 2 });
    expect(await listed(compId)).toEqual(['C@1', 'B@2', 'A@2']);
    await repo.updateEvent(a, { day: 1 });
    expect(await listed(compId)).toEqual(['C@1', 'A@1', 'B@2']);
    // Day 1 is stored as no day, as in files from before days.
    expect((await db.events.get(a))!.day).toBeUndefined();
  });

  it('arranges events on days as the list was dragged', async () => {
    const { compId, a, b, c } = await twoDays();
    await repo.arrangeEvents([
      { id: b, day: 1, order: 0 },
      { id: c, day: 2, order: 1 },
      { id: a, day: 2, order: 2 },
    ]);
    expect(await listed(compId)).toEqual(['B@1', 'C@2', 'A@2']);
  });

  it('places a split event’s later sub-event at the end of its day, and keeps it there', async () => {
    const { compId, a, b } = await twoDays();
    await repo.updateEvent(a, { splits: [{ from: 'fd', day: 2 }] });
    // A dance event with only a free dance has no part to split at: the split is dropped.
    expect((await db.events.get(a))!.splits).toBeUndefined();
    await repo.updateEvent(a, { compulsoryDanceIds: ['x'], splits: [{ from: 'fd', day: 2 }] });
    const order = async () =>
      runningOrder(await db.events.where({ competitionId: compId }).toArray()).map(
        (s) => `${s.id === a ? 'A' : s.id === b ? 'B' : s.id === `${a}/fd` ? 'A/fd' : 'C'}@${s.day ?? 1}`,
      );
    expect(await order()).toEqual(['A@1', 'C@1', 'B@2', 'A/fd@2']);
    // Saving the event again with the same split keeps its place.
    await repo.arrangeEvents([
      { id: a, day: 1, order: 0 },
      {
        id: (await db.events.where({ competitionId: compId }).toArray()).find((e) => e.name === 'C')!.id,
        day: 1,
        order: 1,
      },
      { id: `${a}/fd`, day: 2, order: 2 },
      { id: b, day: 2, order: 3 },
    ]);
    expect(await order()).toEqual(['A@1', 'C@1', 'A/fd@2', 'B@2']);
    await repo.updateEvent(a, { name: 'A', splits: [{ from: 'fd', day: 2 }] });
    expect(await order()).toEqual(['A@1', 'C@1', 'A/fd@2', 'B@2']);
    // Removing the dance it follows leaves nothing to split from.
    await repo.updateEvent(a, { compulsoryDanceIds: [] });
    expect(await order()).toEqual(['A@1', 'C@1', 'B@2']);
  });

  it('moves events on removed days to the new last day', async () => {
    const compId = await repo.createCompetition({ name: 'C', date: '2026-10-17', venue: '' });
    await repo.updateCompetition(compId, { days: 3 });
    await repo.createEvent(compId, { ...event('X'), day: 3 });
    await repo.createEvent(compId, { ...event('Y'), day: 2 });
    await repo.createEvent(compId, event('Z'));
    await repo.updateCompetition(compId, { days: 2 });
    expect(await listed(compId)).toEqual(['Z@1', 'Y@2', 'X@2']);
    await repo.updateCompetition(compId, { days: 1 });
    expect(await listed(compId)).toEqual(['Z@1', 'Y@1', 'X@1']);
    const comp = await db.competitions.get(compId);
    expect(comp!.days).toBeUndefined();
  });
});
