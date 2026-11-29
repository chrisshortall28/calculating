import { eventNumberLabel, eventTitle } from '../../domain/eventTitle';
import {
  Alert,
  Anchor,
  Button,
  Checkbox,
  Group,
  Modal,
  ScrollArea,
  Radio,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconFileTypePdf } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { clubColors } from '../../app/clubColors';
import { useDances, useEvents } from '../../app/data';
import { DayChoice } from '../../app/DayChoice';
import { dayCount, dayLabel, eventDay } from '../../domain/days';
import { runningOrder, subEvents, subEventTitle } from '../../domain/splits';
import { updateCompetition } from '../../db/repo';
import { eventSegments, type Segment } from '../../domain/segments';
import type { Competition } from '../../domain/types';
import { printJudgeSheets, printProgramme, printResults, printSkatingOrder } from '../../pdf/actions';
import type { ResultsStyle } from '../../pdf/documents';
import { finalResultsId, subEventResultsId } from '../../pdf/scopedResults';
import { RESULTS } from '../events/EventPdfModal';
import {
  JudgeSheetsPreview,
  ProgrammePreview,
  ResultsPreview,
  SkatingOrderPreview,
} from '../events/PdfPreviews';

type Section = 'programme' | 'order' | 'sheets' | 'results';
type Layout = 'combined' | 'perPart';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// The previews are illustrations, so they assume a typical field rather than counting skaters.
const SAMPLE_ENTRIES = 6;
/** A tick box in the list: an event or sub-event, or some results. */
interface Item {
  id: string;
  eventId: string;
  label: string;
  /** The day it is listed under. */
  day: number;
  segments: Segment[];
  /** Ticked by default. */
  ticked: boolean;
  /** Ticked when day `d` is picked. */
  onDay: (d: number) => boolean;
}

/** An event's results: its final results, and for a split event each sub-event's. */
interface ResultsGroup {
  eventId: string;
  title: string;
  day: number;
  items: Item[];
}

/** Ticks that differ from the default: id -> ticked. */
type Ticks = ReadonlyMap<string, boolean>;
const NO_TICKS: Ticks = new Map();

/**
 * Launchpad for a competition's PDFs: the spectators' programme, and skating order, judge sheets and results
 * for all events or the ticked ones. It stays open until dismissed.
 */
export function CompetitionPdfModal({
  competition,
  opened,
  onClose,
}: {
  competition: Competition;
  opened: boolean;
  onClose: () => void;
}) {
  const events = useEvents(competition.id) ?? [];
  const dances = useDances(competition.id);
  const [section, setSection] = useState<Section>('programme');
  /**
   * Each tab's ticks that differ from its default (so events added later start as the default has them); the tabs
   * are ticked separately. By default every event and sub-event is ticked, and for results every event's final
   * results but no sub-event's.
   */
  const [ticksBySection, setTicksBySection] = useState<Partial<Record<Section, Ticks>>>({});
  const ticks = ticksBySection[section] ?? NO_TICKS;
  const setTicks = (next: Ticks) => setTicksBySection((prev) => ({ ...prev, [section]: next }));
  const [layout, setLayout] = useState<Layout>('combined');
  const [style, setStyle] = useState<ResultsStyle>('standard');
  const [busy, setBusy] = useState(false);
  const saved = competition.welcome ?? '';
  const [welcome, setWelcome] = useState(saved);
  const welcomeDirty = welcome.trim() !== saved.trim();
  const [savingWelcome, setSavingWelcome] = useState(false);
  const saveWelcome = async () => {
    setSavingWelcome(true);
    try {
      await updateCompetition(competition.id, { welcome: welcome.trim() || undefined });
      setWelcome(welcome.trim());
      notifications.show({ color: 'green', message: 'Welcome message saved' });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Could not save', message: (e as Error).message });
    } finally {
      setSavingWelcome(false);
    }
  };
  const close = () => {
    setWelcome(saved); // unsaved changes are dropped
    onClose();
  };

  // What can be ticked. Skating order and judge sheets: each event, or each sub-event of a split event, at its
  // place in the running order. Results: each event's final results, and for a split event each sub-event's too.
  const days = dayCount(competition);
  const subs = events.flatMap((e) => subEvents(e, eventSegments(e, dances ?? [])));
  const anySplit = subs.some((s) => s.count > 1);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const places: Item[] = runningOrder(events).map((slot) => {
    const sub = subs.find((s) => s.id === slot.id)!;
    return {
      id: sub.id,
      eventId: sub.eventId,
      label: subEventTitle(eventById.get(sub.eventId)!, sub),
      day: eventDay(sub, competition),
      segments: sub.segments,
      ticked: true,
      onDay: (d) => eventDay(sub, competition) === d,
    };
  });
  const results: ResultsGroup[] = places
    .filter((p) => {
      const sub = subs.find((s) => s.id === p.id)!;
      return sub.index === sub.count - 1;
    })
    .map((last) => {
      const ev = eventById.get(last.eventId)!;
      const parts = subs.filter((s) => s.eventId === ev.id);
      const final: Item = {
        ...last,
        id: finalResultsId(ev.id),
        label: parts.length > 1 ? 'Final results' : eventTitle(ev),
        onDay: (d) => last.day === d,
      };
      return {
        eventId: ev.id,
        title: eventTitle(ev),
        day: last.day,
        items: [
          final,
          ...(parts.length > 1
            ? parts.map((s): Item => {
                const d = eventDay(s, competition);
                return {
                  id: subEventResultsId(s.id),
                  eventId: ev.id,
                  label: days > 1 ? `${s.label} · ${dayLabel(competition, d)}` : s.label,
                  day: d,
                  segments: s.segments,
                  ticked: false,
                  // The event's last sub-event is skated the day its final results are made, so isn't ticked.
                  onDay: (x) => d === x && s.index < s.count - 1,
                };
              })
            : []),
        ],
      };
    });
  const items = section === 'results' ? results.flatMap((g) => g.items) : places;
  const isOn = (i: Item) => ticks.get(i.id) ?? i.ticked;

  // Several days: a day picked on a tab ticks just that day's events (0 = all days); the ticks can still change.
  // For results, a day ticks the final results of the events that finish that day, and the results of
  // the sub-events skated that day of events that finish later.
  const [dayBySection, setDayBySection] = useState<Partial<Record<Section, number>>>({});
  const day = dayBySection[section] ?? 0;
  const pickDay = (d: number) => {
    setDayBySection((prev) => ({ ...prev, [section]: d }));
    setTicks(d ? new Map(items.map((i) => [i.id, i.onDay(d)])) : NO_TICKS);
  };
  const tickAll = (on: boolean) => setTicks(new Map(items.map((i) => [i.id, on])));
  const tick = (ids: string[], on: boolean) =>
    setTicks(new Map([...ticks, ...ids.map((id) => [id, on] as const)]));

  const chosen = items.filter(isOn);
  const chosenIds = new Set(chosen.map((i) => i.id));
  const target = {
    competitionId: competition.id,
    eventIds: new Set(chosen.map((i) => i.eventId)),
    ...(anySplit && (section === 'results' ? { results: chosenIds } : { parts: chosenIds })),
  };
  const allChosen = chosen.length === items.length;
  // Exactly one day's events: the file is named after the day.
  const dayChosen = day > 0 && items.every((i) => isOn(i) === i.onDay(day));
  const fileName = dayChosen ? `${competition.name} (${dayLabel(competition, day)})` : competition.name;
  const pageCount = chosen.reduce((n, i) => n + i.segments.length, 0);
  const chosenEvents = new Set(chosen.map((i) => i.eventId)).size;
  const previewParts = (chosen[0]?.segments ?? []).map((s) => s.name);

  // The PDF tab opens synchronously inside the click, before anything is awaited (see src/pdf/pdfmake.ts).
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notifications.show({ color: 'red', title: 'PDF failed', message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const createResults = async () => {
    const { complete, total } = (await printResults(target, fileName, style)) as {
      complete: number;
      total: number;
    };
    if (complete < total)
      notifications.show({ message: `${complete} of ${total} events are complete and included.` });
  };

  const checkbox = (i: Item) => (
    <Checkbox
      key={i.id}
      label={i.label}
      checked={isOn(i)}
      onChange={(ev) => tick([i.id], ev.currentTarget.checked)}
    />
  );

  /** A split event's results: the event, ticking all or none, over its final and sub-event results. */
  const resultsRow = (g: ResultsGroup) => {
    if (g.items.length === 1) return checkbox(g.items[0]!);
    const on = g.items.filter(isOn).length;
    return (
      <Stack key={g.eventId} gap={4}>
        <Checkbox
          label={g.title}
          checked={on === g.items.length}
          indeterminate={on > 0 && on < g.items.length}
          onChange={() =>
            tick(
              g.items.map((i) => i.id),
              on < g.items.length,
            )
          }
        />
        <Stack gap={4} pl={28}>
          {g.items.map(checkbox)}
        </Stack>
      </Stack>
    );
  };

  /** The rows of the list, under each day's heading when there are several days. */
  const rows = <T extends { day: number }>(list: T[], row: (x: T) => ReactNode) =>
    days > 1
      ? Array.from({ length: days }, (_, k) => k + 1).map((d) => {
          const on = list.filter((x) => x.day === d);
          return on.length ? (
            <Stack key={d} gap={6}>
              <Text size="xs" fw={700} c="dimmed" tt="uppercase">
                {dayLabel(competition, d)}
              </Text>
              {on.map(row)}
            </Stack>
          ) : null;
        })
      : list.map(row);

  const eventsPicker = (
    <Stack gap={6}>
      {days > 1 && <DayChoice competition={competition} value={day} onChange={pickDay} all />}
      <Group justify="space-between">
        <Text size="sm" fw={600}>
          Which {section === 'results' && anySplit ? 'results' : 'events'} ({chosen.length}/{items.length})
        </Text>
        <Group gap="sm">
          <Anchor component="button" type="button" size="xs" onClick={() => tickAll(true)}>
            All
          </Anchor>
          <Anchor component="button" type="button" size="xs" onClick={() => tickAll(false)}>
            None
          </Anchor>
        </Group>
      </Group>
      {/* Scrolls on its own, so a long list of events doesn't make the modal taller. */}
      <ScrollArea.Autosize
        mah={168}
        type="auto"
        offsetScrollbars
        p={8}
        style={{
          border: '1px solid var(--mantine-color-default-border)',
          borderRadius: 'var(--mantine-radius-sm)',
        }}
      >
        <Stack gap={6}>{section === 'results' ? rows(results, resultsRow) : rows(places, checkbox)}</Stack>
      </ScrollArea.Autosize>
    </Stack>
  );

  const create = (label: string, onClick: () => Promise<unknown>, disabled = false) => (
    <Button
      leftSection={<IconFileTypePdf size={16} />}
      loading={busy}
      disabled={disabled}
      onClick={() => run(onClick)}
    >
      {label}
    </Button>
  );

  const noEvents = (
    <Text size="xs" c="dimmed" ta="center">
      Tick at least one event.
    </Text>
  );

  return (
    <Modal
      opened={opened}
      onClose={close}
      size="xl"
      centered
      title={
        <Group gap="xs">
          <IconFileTypePdf size={20} />
          <Text fw={700}>PDFs for {competition.name}</Text>
        </Group>
      }
    >
      <Stack>
        <SegmentedControl
          fullWidth
          className="toggle-fit"
          value={section}
          onChange={(v) => setSection(v as Section)}
          data={[
            { value: 'programme', label: 'Programme' },
            { value: 'order', label: 'Skating order' },
            { value: 'sheets', label: 'Judge sheets' },
            { value: 'results', label: 'Results' },
          ]}
        />

        {section === 'programme' && (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
            <Stack>
              <Text size="sm">
                A programme for spectators: a cover in the club colours, a welcome page listing the events,
                then the skaters in each event in skating order and any dances/figures, and a back cover. Its
                pages are A5, half the size of the other PDFs, and come to a multiple of 4 so it prints as a
                folded booklet with no blank pages: events are spaced out to fill the pages, with Notes pages
                if they still fall short.
              </Text>
              <Textarea
                label="Welcome message"
                description="Opens the programme; leave blank lines between paragraphs. Leave empty for a standard welcome."
                autosize
                minRows={4}
                maxRows={10}
                value={welcome}
                onChange={(e) => setWelcome(e.currentTarget.value)}
              />
              <Group justify="space-between">
                <Text size="xs" c="dimmed">
                  {welcomeDirty
                    ? 'Save the message to use it in the programme.'
                    : 'The programme covers every event.'}
                </Text>
                <Button
                  variant="light"
                  size="xs"
                  loading={savingWelcome}
                  disabled={!welcomeDirty}
                  onClick={saveWelcome}
                >
                  Save message
                </Button>
              </Group>
            </Stack>
            <ProgrammePreview
              title={competition.name}
              events={events.map((e, i) => ({ number: eventNumberLabel(e, i + 1), name: e.name }))}
              colors={clubColors(competition)}
            />
          </SimpleGrid>
        )}

        {section === 'order' && (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
            <Stack>
              <Text size="sm">
                A page for each dance, figure or programme of the chosen events, listing the skaters in the
                order they skate it, to display at the rink.
              </Text>
              {eventsPicker}
            </Stack>
            <Stack>
              <SkatingOrderPreview entries={SAMPLE_ENTRIES} parts={chosen[0]?.segments ?? []} />
              <Text size="xs" c="dimmed" ta="center">
                {chosen.length === 0
                  ? 'Tick at least one event.'
                  : `${plural(pageCount, 'page')} for ${plural(chosenEvents, 'event')}`}
              </Text>
            </Stack>
          </SimpleGrid>
        )}

        {section === 'sheets' && (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
            <Stack>
              <Radio.Group value={layout} onChange={(v) => setLayout(v as Layout)} label="Layout">
                <Stack gap={6} mt={6}>
                  <Radio
                    value="combined"
                    label="All parts on one sheet per judge"
                    description="Up to four parts on each landscape sheet, with Total points and Place."
                  />
                  <Radio
                    value="perPart"
                    label="A sheet per dance or figure"
                    description="Separate sheets to hand out one part at a time. No totals."
                  />
                </Stack>
              </Radio.Group>
              {eventsPicker}
            </Stack>
            <Stack>
              <JudgeSheetsPreview parts={previewParts} layout={layout} entries={SAMPLE_ENTRIES} totals />
              <Text size="xs" c="dimmed" ta="center">
                {chosen.length === 0
                  ? 'Tick at least one event.'
                  : `Sheets for each judge and the referee of ${plural(chosenEvents, 'event')}`}
              </Text>
            </Stack>
          </SimpleGrid>
        )}

        {section === 'results' && (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
            <Stack>
              <Radio.Group value={style} onChange={(v) => setStyle(v as ResultsStyle)} label="Style">
                <Stack gap={6} mt={6}>
                  {RESULTS.map((r) => (
                    <Radio key={r.value} value={r.value} label={r.label} description={r.description} />
                  ))}
                </Stack>
              </Radio.Group>
              {eventsPicker}
              <Alert color="blue" variant="light">
                Only events with every mark entered are included. To create results from just the compulsory
                dances, the free dance, or the figures and programmes that are marked so far, open the event
                and use its PDFs button.
              </Alert>
            </Stack>
            <ResultsPreview style={style} entries={SAMPLE_ENTRIES} />
          </SimpleGrid>
        )}

        {section === 'results' && chosen.length === 0 && noEvents}

        <Group justify="flex-end">
          <Button variant="default" onClick={close}>
            Close
          </Button>
          {section === 'programme' &&
            create('Create programme', () => printProgramme(competition.id, competition.name), welcomeDirty)}
          {section === 'order' &&
            create(
              'Create skating order',
              () => printSkatingOrder(allChosen ? { competitionId: competition.id } : target, fileName),
              chosen.length === 0,
            )}
          {section === 'sheets' &&
            create(
              'Create judge sheets',
              () =>
                printJudgeSheets(allChosen ? { competitionId: competition.id } : target, fileName, {
                  layout,
                }),
              chosen.length === 0,
            )}
          {section === 'results' && create('Create results', createResults, chosen.length === 0)}
        </Group>
      </Stack>
    </Modal>
  );
}
