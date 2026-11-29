import {
  ActionIcon,
  Box,
  Button,
  Checkbox,
  Group,
  Input,
  MultiSelect,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useRef, type ComponentProps } from 'react';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useCompetition, useDances, useEvents } from '../../app/data';
import { DayChoice } from '../../app/DayChoice';
import { dayCount } from '../../domain/days';
import { FIGURES, figureLabel } from '../../domain/figures';
import { MAX_EVENT_NUMBER_LENGTH, sameEventTitle } from '../../domain/eventTitle';
import { cfKey, danceEventDefaults, defaultFactors, eventSegments, NO_FACTORS } from '../../domain/segments';
import type { SplitChoice } from '../../db/repo';
import classes from './EventDetailsForm.module.css';
import {
  MAX_COMPULSORY_DANCES,
  MAX_FIGURES,
  type CompEvent,
  type EntryType,
  type EventDiscipline,
  type FigureSide,
} from '../../domain/types';

export type EventDetails = Pick<
  CompEvent,
  | 'name'
  | 'number'
  | 'entryType'
  | 'discipline'
  | 'compulsoryDanceIds'
  | 'hasFreeDance'
  | 'figures'
  | 'hasShort'
  | 'hasLong'
  | 'factors'
  | 'rotateStartOrder'
  | 'laterOrderAfterResults'
> & { day?: number; splits?: SplitChoice[] };

/** Factors as the Calculator types them (1.5), rather than as stored (150 hundredths). */
type Factor = number | string; // NumberInput gives a string while a number is part-typed ("1.")
type FormValues = Omit<
  EventDetails,
  'discipline' | 'factors' | 'number' | 'day' | 'splits' | 'laterOrderAfterResults'
> & {
  /** A split event's later skating orders are set from the results before them. */
  laterOrderAfterResults: boolean;
  day: number;
  /** Each later sub-event: the part it starts with and its day. Empty for an event skated in one go. */
  splits: { from: string; day: number }[];
  /** Blank for an event without a number. */
  number: string;
  /** Blank until the Calculator chooses, when creating an event. */
  discipline: EventDiscipline | '';
  factors: { figures: Factor; short: Factor; long: Factor };
};

/** How many compulsory dances an event of each entry type usually has, for the field's hint. */
const TYPICAL_DANCES: Partial<Record<EntryType, string>> = {
  solo: 'Usually 1 or 2 for solo events. ',
  duo: 'Usually 1 or 2 for duo events. ',
  couples: 'Usually 1 or 2 for couples events. ',
  team: 'Usually 3 or 4 for team events. ',
};

const ENTRY_TYPES: Record<EventDiscipline, { value: EntryType; label: string }[]> = {
  dance: [
    { value: 'solo', label: 'Solo' },
    { value: 'duo', label: 'Duo' },
    { value: 'couples', label: 'Couples' },
    { value: 'team', label: 'Team' },
  ],
  figures: [
    { value: 'single', label: 'Single' },
    { value: 'pairs', label: 'Pairs' },
  ],
};

const FIGURE_OPTIONS = FIGURES.map((f) => ({ value: f.id, label: figureLabel(f.id) }));

const toDecimal = (f: CompEvent['factors']) => ({
  figures: f.figures / 100,
  short: f.short / 100,
  long: f.long / 100,
});
const toHundredths = (f: FormValues['factors']) => ({
  figures: Math.round(Number(f.figures) * 100),
  short: Math.round(Number(f.short) * 100),
  long: Math.round(Number(f.long) * 100),
});

const positive = (f: Factor) => (Number(f) >= 0.01 ? null : 'At least 0.01');

const emptyEvent: FormValues = {
  name: '',
  number: '',
  entryType: 'solo',
  compulsoryDanceIds: [],
  hasFreeDance: false,
  ...danceEventDefaults(),
  discipline: '',
  factors: toDecimal(NO_FACTORS),
  rotateStartOrder: 'default',
  day: 1,
  splits: [],
  laterOrderAfterResults: true,
};

export function EventDetailsForm({
  competitionId,
  initial,
  submitLabel,
  onSubmit,
  keepAdding,
  eventId,
  lockedExceptName = false,
  defaultDay = 1,
}: {
  competitionId: string;
  /** The day a new event is on (a competition of several days shows a Day choice). */
  defaultDay?: number;
  /** The event being edited, so it does not count as a duplicate of itself. */
  eventId?: string;
  initial?: EventDetails;
  submitLabel: string;
  onSubmit: (values: EventDetails) => unknown;
  /**
   * Shows a switch beside the submit button. While it is on, the form stays open after a submit with
   * the same settings and a blank name, ready for the next event.
   */
  keepAdding?: { checked: boolean; onChange: (checked: boolean) => void };
  /** Everything but the number, name and day is disabled (an event marked final). */
  lockedExceptName?: boolean;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const competition = useCompetition(competitionId);
  const days = competition ? dayCount(competition) : 1;
  const dances = useDances(competitionId);
  const events = useEvents(competitionId);
  const form = useForm<FormValues>({
    initialValues: initial
      ? {
          ...initial,
          number: initial.number ?? '',
          rotateStartOrder: initial.rotateStartOrder ?? 'default',
          factors: toDecimal(initial.factors),
          day: initial.day ?? 1,
          splits: (initial.splits ?? []).map((s) => ({ from: s.from, day: s.day ?? 1 })),
          laterOrderAfterResults: initial.laterOrderAfterResults !== false,
        }
      : { ...emptyEvent, day: defaultDay },
    validate: {
      name: (v) => (v.trim() ? null : 'Name is required'),
      discipline: (v) => (v ? null : 'Choose the event type'),
      compulsoryDanceIds: (v, values) =>
        values.discipline !== 'dance'
          ? null
          : v.length > MAX_COMPULSORY_DANCES
            ? `At most ${MAX_COMPULSORY_DANCES} compulsory dances`
            : v.length === 0 && !values.hasFreeDance
              ? 'Choose at least one compulsory dance or the free dance'
              : null,
      figures: (v, values) => {
        if (values.discipline !== 'figures') return null;
        if (v.some((f) => !f.figureId)) return 'Choose each figure, or remove the empty row';
        if (new Set(v.map(cfKey)).size < v.length) return 'The same figure is chosen twice on the same side';
        if (v.length === 0 && !values.hasShort && !values.hasLong)
          return 'Choose at least one figure or programme';
        return null;
      },
      factors: {
        figures: positive,
        short: positive,
        long: positive,
      },
    },
  });
  const v = form.values;
  // Events are told apart by their full title, so the same name is fine under another number.
  const duplicateName =
    v.name.trim() !== '' && (events ?? []).some((e) => e.id !== eventId && sameEventTitle(e, v));

  /** Changes the figures or programmes, and puts the factors back to the defaults for the new mix. */
  const setParts = (next: Partial<Pick<FormValues, 'figures' | 'hasShort' | 'hasLong'>>) => {
    const parts = { figures: v.figures, hasShort: v.hasShort, hasLong: v.hasLong, ...next };
    form.setValues({
      ...parts,
      factors: toDecimal(defaultFactors(parts.figures.length, parts.hasShort, parts.hasLong)),
    });
  };
  const setFigure = (i: number, f: Partial<FormValues['figures'][number]>) =>
    form.setFieldValue(
      'figures',
      v.figures.map((x, xi) => (xi === i ? { ...x, ...f } : x)),
    );

  const pairs = v.entryType === 'pairs';
  const partTypes = (v.figures.length > 0 ? 1 : 0) + (v.hasShort ? 1 : 0) + (v.hasLong ? 1 : 0);

  // The parts as they will be skated, for splitting the event into sub-events.
  const parts = (values: FormValues) =>
    values.discipline
      ? eventSegments(
          {
            ...values,
            discipline: values.discipline,
            factors: NO_FACTORS,
            figures: values.figures.filter((f) => f.figureId),
          } as unknown as CompEvent,
          dances ?? [],
        )
      : [];
  const segments = parts(v);
  /** The splits that still apply to the parts chosen, in part order. */
  const splitsOf = (values: FormValues, segs = parts(values)) =>
    segs.flatMap((s, i) => {
      const split = i > 0 ? values.splits.find((x) => x.from === s.id) : undefined;
      return split ? [split] : [];
    });
  const splits = splitsOf(v, segments);
  const splitAt = (from: string, on: boolean, before: number) =>
    form.setFieldValue(
      'splits',
      on
        ? [...v.splits.filter((s) => s.from !== from), { from, day: before }]
        : v.splits.filter((s) => s.from !== from),
    );
  const setSplitDay = (from: string, day: number) =>
    form.setFieldValue(
      'splits',
      v.splits.map((s) => (s.from === from ? { ...s, day } : s)),
    );
  /** Splitting by default puts the free part(s) in a sub-event of their own, on the next day if there is one. */
  const startSplitting = () => {
    const at = segments.findIndex((s, i) => i > 0 && s.kind === 'free');
    const from = segments[at > 0 ? at : 1]!.id;
    form.setFieldValue('splits', [{ from, day: Math.min(v.day + 1, days) }]);
  };
  /** The day the sub-event before part `i` is on (at least the event's own day). */
  const dayBefore = (i: number) =>
    splits
      .filter((s) => segments.findIndex((g) => g.id === s.from) < i)
      .reduce((d, s) => Math.max(d, s.day), Math.min(v.day, days));

  const submit = form.onSubmit(async (values) => {
    const day = Math.min(values.day, days);
    // Each sub-event on its own day, or the one before it if that is later.
    let latest = day;
    const chosenSplits = splitsOf(values).map(({ from, day: d }) => {
      latest = Math.max(latest, Math.min(d, days));
      return { from, day: latest };
    });
    const base = {
      ...values,
      discipline: values.discipline as EventDiscipline,
      name: values.name.trim(),
      number: values.number.trim() || undefined,
      day,
      splits: chosenSplits,
      // Stored only when turned off, for a split event.
      laterOrderAfterResults: chosenSplits.length > 0 && !values.laterOrderAfterResults ? false : undefined,
    };
    await onSubmit(
      values.discipline === 'figures'
        ? {
            ...base,
            compulsoryDanceIds: [],
            hasFreeDance: false,
            figures: values.figures.map(({ figureId, side }) => (side ? { figureId, side } : { figureId })),
            factors: toHundredths(values.factors),
          }
        : { ...base, figures: [], hasShort: false, hasLong: false, factors: { ...NO_FACTORS } },
    );
    if (keepAdding?.checked) {
      form.setValues({ name: '', number: '' });
      form.clearErrors();
      nameRef.current?.focus();
    }
  });

  return (
    <form onSubmit={submit}>
      <Stack>
        <Group align="flex-start" gap="sm" wrap="nowrap">
          <TextInput
            label="Number"
            placeholder="e.g. 2A"
            w={90}
            maxLength={MAX_EVENT_NUMBER_LENGTH}
            {...form.getInputProps('number')}
          />
          <TextInput
            label="Event name"
            placeholder={
              v.discipline === 'figures'
                ? 'e.g. Novice Ladies Figures & Free'
                : 'e.g. Novice Ladies Solo Dance'
            }
            data-autofocus
            ref={nameRef}
            required
            style={{ flex: 1 }}
            {...form.getInputProps('name')}
          />
        </Group>
        {duplicateName && (
          <Text size="xs" c="orange.8" mt={-8}>
            {v.number.trim()
              ? 'Another event in this competition already has this number and name.'
              : 'Another event in this competition already has this name.'}
          </Text>
        )}
        {competition && days > 1 && (
          <DayChoice
            competition={competition}
            value={Math.min(v.day, days)}
            onChange={(day) => form.setFieldValue('day', day)}
          />
        )}
        <Box
          component="fieldset"
          disabled={lockedExceptName}
          style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
        >
          <Stack>
            <Input.Wrapper
              label="Event type"
              withAsterisk
              error={form.errors.discipline}
              inputWrapperOrder={['label', 'input', 'error']}
            >
              <SegmentedControl
                display="flex"
                w="fit-content"
                my={4}
                data={[
                  { value: 'dance', label: 'Dance' },
                  { value: 'figures', label: 'Figures & Free' },
                ]}
                value={v.discipline}
                onChange={(d) =>
                  form.setValues({
                    discipline: d as EventDiscipline,
                    entryType: ENTRY_TYPES[d as EventDiscipline][0]!.value,
                  })
                }
              />
            </Input.Wrapper>
            {v.discipline && (
              <Input.Wrapper
                label="Entry type"
                description={
                  v.discipline === 'dance'
                    ? 'Use ‘Team’ for team, super-team, quartet and show events'
                    : undefined
                }
                inputWrapperOrder={['label', 'input', 'description', 'error']}
              >
                <SegmentedControl
                  display="flex"
                  w="fit-content"
                  my={4}
                  data={ENTRY_TYPES[v.discipline]}
                  value={v.entryType}
                  onChange={(t) =>
                    // Pairs do not skate compulsory figures.
                    t === 'pairs'
                      ? form.setValues({
                          entryType: 'pairs',
                          figures: [],
                          factors: toDecimal(defaultFactors(0, v.hasShort, v.hasLong)),
                        })
                      : form.setFieldValue('entryType', t as EntryType)
                  }
                />
              </Input.Wrapper>
            )}

            {v.discipline === 'dance' && (
              <>
                <MultiSelect
                  label="Compulsory dances"
                  description={`${TYPICAL_DANCES[v.entryType] ?? ''}Up to ${MAX_COMPULSORY_DANCES}, in the order they are skated`}
                  placeholder={
                    v.compulsoryDanceIds.length < MAX_COMPULSORY_DANCES ? 'Choose dances' : undefined
                  }
                  data={(dances ?? []).map((d) => ({ value: d.id, label: d.name }))}
                  maxValues={MAX_COMPULSORY_DANCES}
                  searchable
                  selectFirstOptionOnChange
                  clearable
                  {...form.getInputProps('compulsoryDanceIds')}
                />
                {/* Labelled like the compulsory dances field above, so the two dance choices read as a pair. */}
                <Input.Wrapper
                  label="Free dance"
                  description="Marked by each judge with an A (technical) and B (artistic impression) mark"
                >
                  <Switch
                    mt={6}
                    label="Includes a free dance"
                    {...form.getInputProps('hasFreeDance', { type: 'checkbox' })}
                  />
                </Input.Wrapper>
              </>
            )}
            {v.discipline === 'figures' && (
              <>
                <Input.Wrapper
                  label="Compulsory figures"
                  description={
                    pairs
                      ? 'Pairs events have no compulsory figures'
                      : `Up to ${MAX_FIGURES}, in the order they are skated; each on the left or right, or unspecified`
                  }
                  error={form.errors.figures}
                >
                  <Stack gap="xs" mt={6}>
                    {v.figures.map((f, i) => (
                      <Group key={i} gap="xs" wrap="nowrap">
                        <Select
                          aria-label={`Figure ${i + 1}`}
                          placeholder="Choose a figure"
                          data={FIGURE_OPTIONS}
                          disabled={pairs}
                          value={f.figureId || null}
                          onChange={(id) => setFigure(i, { figureId: id ?? '' })}
                          searchable
                          selectFirstOptionOnChange
                          style={{ flex: 1 }}
                        />
                        <SegmentedControl
                          disabled={pairs}
                          aria-label={`Figure ${i + 1} side`}
                          data={[
                            { value: 'L', label: 'Left' },
                            { value: '-', label: '–' },
                            { value: 'R', label: 'Right' },
                          ]}
                          value={f.side ?? '-'}
                          onChange={(s) => setFigure(i, { side: s === '-' ? undefined : (s as FigureSide) })}
                        />
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Remove figure ${i + 1}`}
                          onClick={() => setParts({ figures: v.figures.filter((_, xi) => xi !== i) })}
                        >
                          <IconX size={16} />
                        </ActionIcon>
                      </Group>
                    ))}
                    {!pairs && v.figures.length < MAX_FIGURES && (
                      <Button
                        variant="light"
                        size="xs"
                        w="fit-content"
                        leftSection={<IconPlus size={14} />}
                        onClick={() => setParts({ figures: [...v.figures, { figureId: '' }] })}
                      >
                        Add figure
                      </Button>
                    )}
                  </Stack>
                </Input.Wrapper>
                <Input.Wrapper
                  label="Free skating"
                  description="Each programme is marked by each judge with an A (technical) and B (artistic impression) mark"
                >
                  <Group mt={6}>
                    <Switch
                      label="Short programme"
                      checked={v.hasShort}
                      onChange={(e) => setParts({ hasShort: e.currentTarget.checked })}
                    />
                    <Switch
                      label="Free programme"
                      checked={v.hasLong}
                      onChange={(e) => setParts({ hasLong: e.currentTarget.checked })}
                    />
                  </Group>
                </Input.Wrapper>
                {partTypes > 1 && (
                  <Input.Wrapper
                    label="Factors"
                    description="Each judge’s sum multiplies each part’s marks by its factor. Set to the defaults whenever the parts change."
                    inputWrapperOrder={['label', 'input', 'description', 'error']}
                  >
                    <Group gap="xs" my={4} align="flex-start">
                      {v.figures.length > 0 && (
                        <FactorInput label="Figures" {...form.getInputProps('factors.figures')} />
                      )}
                      {v.hasShort && <FactorInput label="Short" {...form.getInputProps('factors.short')} />}
                      {v.hasLong && <FactorInput label="Free" {...form.getInputProps('factors.long')} />}
                    </Group>
                  </Input.Wrapper>
                )}
              </>
            )}
            {v.discipline && (
              <Select
                label="Rotating start order"
                description="Later compulsory dances or figures start partway down the field"
                allowDeselect={false}
                data={[
                  { value: 'default', label: 'Use the competition’s setting' },
                  { value: 'on', label: 'Rotate' },
                  { value: 'off', label: 'Don’t rotate' },
                ]}
                {...form.getInputProps('rotateStartOrder')}
              />
            )}
          </Stack>
        </Box>
        {segments.length > 1 && (
          <Input.Wrapper
            label="Sub-events"
            data-sub-events
            description={`Skate some parts at another place in the running order, such as the ${v.discipline === 'figures' ? 'free programme' : 'free dance'} on another day or later in the day. The event is still scored as one.`}
            inputWrapperOrder={['label', 'description', 'input']}
          >
            <Switch
              mt={6}
              label="Split into sub-events"
              checked={splits.length > 0}
              onChange={(e) =>
                e.currentTarget.checked ? startSplitting() : form.setFieldValue('splits', [])
              }
            />
            {splits.length > 0 && (
              <Stack gap="xs" mt="xs">
                {/* A box for each sub-event: its Split here (after the first), its day, then its parts. */}
                {segments
                  .flatMap((s, i) => (i === 0 || splits.some((x) => x.from === s.id) ? [i] : []))
                  .map((start, k, starts) => {
                    const parts = segments.slice(start, starts[k + 1] ?? segments.length);
                    const split = splits.find((x) => x.from === segments[start]!.id);
                    return (
                      <Stack key={start} gap={4} className={classes.subEvent}>
                        {split && (
                          <Checkbox
                            size="xs"
                            label="Split here"
                            checked
                            onChange={() => splitAt(split.from, false, 1)}
                          />
                        )}
                        {competition && days > 1 && (
                          <DayChoice
                            competition={competition}
                            label=""
                            value={
                              split
                                ? Math.max(Math.min(split.day, days), dayBefore(start))
                                : Math.min(v.day, days)
                            }
                            onChange={(day) =>
                              split ? setSplitDay(split.from, day) : form.setFieldValue('day', day)
                            }
                          />
                        )}
                        {parts.map((s, j) => (
                          <Stack key={s.id} gap={4}>
                            {j > 0 && (
                              <Checkbox
                                size="xs"
                                className={classes.splitLine}
                                label="Split here"
                                checked={false}
                                onChange={() => splitAt(s.id, true, dayBefore(start + j))}
                              />
                            )}
                            <Text size="sm" pl="md">
                              {s.name}
                            </Text>
                          </Stack>
                        ))}
                      </Stack>
                    );
                  })}
              </Stack>
            )}
            {splits.some((s) => segments.find((g) => g.id === s.from)?.kind === 'free') && (
              <Checkbox
                mt="sm"
                label={`Set the ${v.discipline === 'figures' ? 'programmes’' : 'free dance’s'} skating order from the results before it`}
                description="The skating order of a later sub-event is decided once the sub-events before it are scored, lowest placed first (on the Entries tab, Set from results so far). Until then, the programme says it will be published after them."
                {...form.getInputProps('laterOrderAfterResults', { type: 'checkbox' })}
              />
            )}
            {splits.length > 0 && (
              <Text size="xs" c="dimmed" mt={6}>
                Each sub-event has its own place in the running order on the Events tab, where you can drag
                it.
              </Text>
            )}
          </Input.Wrapper>
        )}
        <Group justify="flex-end">
          {keepAdding && (
            <Switch
              label="Keep adding events"
              checked={keepAdding.checked}
              onChange={(e) => keepAdding.onChange(e.currentTarget.checked)}
            />
          )}
          <Button type="submit">{submitLabel}</Button>
        </Group>
      </Stack>
    </form>
  );
}

function FactorInput({ label, ...props }: { label: string } & ComponentProps<typeof NumberInput>) {
  return (
    <NumberInput
      {...props}
      aria-label={`${label} factor`}
      leftSection={
        <Text size="xs" c="dimmed" pl={6}>
          {label} ×
        </Text>
      }
      leftSectionWidth={68}
      w={140}
      min={0.01}
      step={1}
      decimalScale={2}
    />
  );
}
