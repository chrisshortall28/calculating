import { Input, SegmentedControl, Select } from '@mantine/core';
import { dayCount, dayLabel } from '../domain/days';
import type { Competition } from '../domain/types';

/** Buttons fit this many days; more are a drop-down. */
const MAX_BUTTONS = 4;

/**
 * Picks one of a competition's days ("Sat 17 Oct"), for a competition of several days. With `all`, it also
 * offers "All days" (value 0).
 */
export function DayChoice({
  competition,
  value,
  onChange,
  all = false,
  label = 'Day',
}: {
  competition: Pick<Competition, 'date' | 'days'>;
  value: number;
  onChange: (day: number) => void;
  all?: boolean;
  label?: string;
}) {
  const data = [
    ...(all ? [{ value: '0', label: 'All days' }] : []),
    ...Array.from({ length: dayCount(competition) }, (_, i) => ({
      value: String(i + 1),
      label: dayLabel(competition, i + 1),
    })),
  ];
  if (data.length > MAX_BUTTONS)
    return (
      <Select
        label={label}
        data={data}
        value={String(value)}
        onChange={(v) => v && onChange(Number(v))}
        allowDeselect={false}
        w={200}
      />
    );
  return (
    <Input.Wrapper label={label}>
      <SegmentedControl
        display="flex"
        w="fit-content"
        my={4}
        data={data}
        value={String(value)}
        onChange={(v) => onChange(Number(v))}
      />
    </Input.Wrapper>
  );
}
