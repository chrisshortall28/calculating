import {
  Anchor,
  Button,
  ColorInput,
  Group,
  NumberInput,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { clubColors, clubVars, DEFAULT_PRIMARY, DEFAULT_SECONDARY } from '../../app/clubColors';
import { dayCount, MAX_DAYS } from '../../domain/days';
import type { Competition } from '../../domain/types';
import classes from './CompetitionDetailsForm.module.css';

export type CompetitionDetails = Pick<
  Competition,
  'name' | 'date' | 'days' | 'venue' | 'primaryColor' | 'secondaryColor' | 'rotateStartOrder'
>;

export const emptyCompetitionDetails = (): CompetitionDetails => ({
  name: '',
  date: new Date().toISOString().slice(0, 10),
  venue: '',
});

/** The editable details of an existing competition. */
export const detailsOf = (c: Competition): CompetitionDetails => ({
  name: c.name,
  date: c.date,
  days: c.days,
  venue: c.venue,
  primaryColor: c.primaryColor,
  secondaryColor: c.secondaryColor,
});

const HEX = /^#[0-9a-f]{6}$/i;

/** Common club colours to pick from quickly. */
const SWATCHES = [
  DEFAULT_PRIMARY,
  DEFAULT_SECONDARY,
  '#c8102e',
  '#7a0019',
  '#e35205',
  '#ffd100',
  '#00843d',
  '#004225',
  '#00a3e0',
  '#003da5',
  '#582c83',
  '#d6006f',
  '#000000',
  '#ffffff',
];

interface FormValues {
  name: string;
  date: string;
  days: number;
  venue: string;
  primaryColor: string;
  secondaryColor: string;
  rotateStartOrder: boolean;
}

/** Name / date / venue / club colours form, for creating a competition and editing its details. */
export function CompetitionDetailsForm({
  initial,
  submitLabel,
  onSubmit,
  creating = false,
  eventDays,
}: {
  initial: CompetitionDetails;
  /** The day of each of the competition's events, to warn when fewer days would move some. */
  eventDays?: number[];
  submitLabel: string;
  onSubmit: (values: CompetitionDetails) => Promise<unknown>;
  /** When creating, the form also offers the rotating start order switch (changed later on the Settings tab). */
  creating?: boolean;
}) {
  const form = useForm<FormValues>({
    initialValues: {
      name: initial.name,
      date: initial.date,
      days: dayCount(initial),
      venue: initial.venue,
      primaryColor: clubColors(initial).primary,
      secondaryColor: clubColors(initial).secondary,
      rotateStartOrder: !!initial.rotateStartOrder,
    },
    validate: {
      name: (v) => (v.trim() ? null : 'Name is required'),
      primaryColor: (v) => (HEX.test(v) ? null : 'Use a colour like #0b1d3a'),
      secondaryColor: (v) => (HEX.test(v) ? null : 'Use a colour like #ffb018'),
    },
  });

  // Colours equal to the defaults are stored as unset, so they keep following the app's defaults.
  const stored = (v: string, fallback: string) =>
    v.toLowerCase() === fallback.toLowerCase() ? undefined : v.toLowerCase();

  const { values } = form;
  const days = Number(values.days) || 1;
  const moving = (eventDays ?? []).filter((d) => d > days).length;
  const previewColors = {
    primary: HEX.test(values.primaryColor) ? values.primaryColor : DEFAULT_PRIMARY,
    secondary: HEX.test(values.secondaryColor) ? values.secondaryColor : DEFAULT_SECONDARY,
  };
  const isDefault =
    previewColors.primary.toLowerCase() === DEFAULT_PRIMARY &&
    previewColors.secondary.toLowerCase() === DEFAULT_SECONDARY;

  return (
    <form
      onSubmit={form.onSubmit(async (v) => {
        await onSubmit({
          name: v.name.trim(),
          date: v.date,
          days: dayCount({ days: Number(v.days) || 1 }),
          venue: v.venue.trim(),
          primaryColor: stored(v.primaryColor, DEFAULT_PRIMARY),
          secondaryColor: stored(v.secondaryColor, DEFAULT_SECONDARY),
          ...(creating ? { rotateStartOrder: v.rotateStartOrder } : {}),
        });
        form.resetDirty();
      })}
    >
      <Stack>
        <TextInput label="Name" data-autofocus required {...form.getInputProps('name')} />
        <div>
          <Group align="flex-start" wrap="nowrap">
            <TextInput
              label={days > 1 ? 'First day' : 'Date'}
              type="date"
              style={{ flex: 1 }}
              {...form.getInputProps('date')}
            />
            <NumberInput
              label="Days"
              w={96}
              min={1}
              max={MAX_DAYS}
              allowDecimal={false}
              allowNegative={false}
              clampBehavior="strict"
              {...form.getInputProps('days')}
            />
          </Group>
          {moving > 0 && (
            <Text size="xs" c="orange.8" mt={4}>
              {moving === 1 ? '1 event' : `${moving} events`} on later days will move to day {days}.
            </Text>
          )}
        </div>
        <TextInput label="Venue" {...form.getInputProps('venue')} />

        {creating && (
          <div>
            <Text size="sm" fw={500} mb={4}>
              Skating order
            </Text>
            <Switch
              label="Rotate the start order between compulsory dances and figures"
              description="Each dance or figure starts with the first skater of its own group of the field. Each event can override this."
              {...form.getInputProps('rotateStartOrder', { type: 'checkbox' })}
            />
          </div>
        )}

        <div>
          <Group justify="space-between" mb={4}>
            <Text size="sm" fw={500}>
              Club colours
            </Text>
            {!isDefault && (
              <Anchor
                component="button"
                type="button"
                size="xs"
                onClick={() =>
                  form.setValues({ primaryColor: DEFAULT_PRIMARY, secondaryColor: DEFAULT_SECONDARY })
                }
              >
                Reset to default colours
              </Anchor>
            )}
          </Group>
          <Group grow align="flex-start">
            <ColorInput
              label="Primary"
              description="Title band and card"
              format="hex"
              swatches={SWATCHES}
              swatchesPerRow={7}
              {...form.getInputProps('primaryColor')}
            />
            <ColorInput
              label="Secondary"
              description="Accents and highlights"
              format="hex"
              swatches={SWATCHES}
              swatchesPerRow={7}
              {...form.getInputProps('secondaryColor')}
            />
          </Group>
          <div className={classes.preview} style={clubVars(previewColors)} aria-hidden="true">
            <span className={classes.previewTile}>26</span>
            <span className={classes.previewName}>{values.name.trim() || 'Competition name'}</span>
          </div>
        </div>

        <Group justify="flex-end">
          <Button type="submit">{submitLabel}</Button>
        </Group>
      </Stack>
    </form>
  );
}
