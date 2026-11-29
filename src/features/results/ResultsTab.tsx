import { Accordion, Alert, Badge, Card, Group, Stack, Table, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { useJudges, useSkaters } from '../../app/data';
import { byId, entryClub, entryHeading, entryName } from '../../domain/entryName';
import { factorSummary, markKeyLabel } from '../../domain/segments';
import type { Segment } from '../../domain/segments';
import type { CompEvent, Competition, Entry, SegmentKey } from '../../domain/types';
import { formatTenths } from '../../marks/parseMark';
import { officialsLine } from '../../pdf/documents';
import {
  bTotalsUsed,
  explainJudgeTie,
  smvUsed,
  formatRuleValue,
  formatSum,
  formatVictories,
  type EventResult,
} from '../../scoring';
import { occupant, seatSwaps, swapsText } from '../../domain/panels';
import { markKey, useEventResult } from '../scoring/useEventResult';
import { RuleBadge, TieExplanations } from './PlacementRule';

export function ResultsTab({ event }: { event: CompEvent; competition: Competition }) {
  const { loading, segments, entries, markMap, result } = useEventResult(event);
  const skaters = byId(useSkaters(event.competitionId));
  const judgeMap = byId(useJudges(event.competitionId));
  if (loading) return null;

  const entryMap = byId(entries);
  const label = (id: string) => (entryMap.get(id) ? entryName(entryMap.get(id)!, skaters) : '?');
  const judgeLabel = (id: string) => `J${event.judgeIds.indexOf(id) + 1}`;
  const swaps = seatSwaps(event, segments, (id) => judgeMap.get(id));

  return (
    <Stack>
      {!result.complete && (
        <Alert color="yellow" variant="light">
          {event.judgeIds.length === 0
            ? 'No judges assigned yet.'
            : `${result.missingMarks} of ${result.totalMarks} marks still to enter.`}{' '}
          Final results appear when every mark is in.
        </Alert>
      )}

      {result.complete && (
        <Card withBorder>
          <Title order={4}>Final placings</Title>
          <Text size="sm" c="dimmed" mb="sm">
            {officialsLine({
              judges: event.judgeIds.map((j) => judgeMap.get(j)).filter((j) => !!j),
              referee: event.refereeId ? judgeMap.get(event.refereeId) : undefined,
              assistantReferee: event.assistantRefereeId ? judgeMap.get(event.assistantRefereeId) : undefined,
              swaps,
            })}
          </Text>
          <Table.ScrollContainer minWidth={620}>
            <Table striped>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={60}>Place</Table.Th>
                  <Table.Th>{entryHeading[event.entryType]}</Table.Th>
                  <Table.Th>Club</Table.Th>
                  <Table.Th ta="center" title="The CIPA rule that decided a tied place">
                    Rule
                  </Table.Th>
                  <Table.Th ta="center">Majority victories</Table.Th>
                  <Table.Th ta="right">Total sums</Table.Th>
                  {event.judgeIds.map((j, ji) => (
                    <Table.Th
                      key={j}
                      ta="center"
                      title={`${judgeMap.get(j)?.name ?? ''}${swapsText(swaps, ji + 1) ? ` (${swapsText(swaps, ji + 1)})` : ''} — ranking by sum`}
                    >
                      J{ji + 1}
                    </Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {result.overall.map((o) => {
                  const entry = entryMap.get(o.entryId)!;
                  return (
                    <Table.Tr key={o.entryId}>
                      <Table.Td fw={700} fz="lg">
                        {o.place}
                        {o.tied && '='}
                      </Table.Td>
                      <Table.Td fw={500}>{entryName(entry, skaters)}</Table.Td>
                      <Table.Td c="dimmed">{entryClub(entry, skaters)}</Table.Td>
                      <Table.Td ta="center">
                        <RuleBadge rule={o.rule} />
                      </Table.Td>
                      <Table.Td ta="center" fw={600}>
                        {formatVictories(o.majorityVictories)}
                      </Table.Td>
                      <Table.Td ta="right">{formatSum(o.totalSum)}</Table.Td>
                      {o.judgeRanks.map((rank, i) => (
                        <Table.Td key={i} ta="center" c="dimmed">
                          {rank}
                        </Table.Td>
                      ))}
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <TieExplanations steps={result.steps} label={label} />
          {result.judgeTies.length > 0 && (
            <Stack gap={2} mt="md">
              <Text size="sm" fw={600}>
                Equal sums from one judge (rule 3)
              </Text>
              {result.judgeTies.map((t, i) => (
                <Text key={i} size="xs" c="dimmed">
                  {explainJudgeTie(t, label, judgeLabel)}
                </Text>
              ))}
            </Stack>
          )}
        </Card>
      )}

      <Accordion variant="separated" multiple defaultValue={['victories', 'marks']}>
        {result.complete && (
          <Accordion.Item value="victories">
            <Accordion.Control>
              <Text fw={600}>Table of Victories</Text>
            </Accordion.Control>
            <Accordion.Panel>
              <VictoriesTable
                event={event}
                result={result}
                entryIds={entries.map((e) => e.id)}
                label={label}
              />
            </Accordion.Panel>
          </Accordion.Item>
        )}
        <Accordion.Item value="marks">
          <Accordion.Control>
            <Group>
              <Text fw={600}>Judges’ marks</Text>
              {!result.complete && (
                <Badge variant="light" color="yellow">
                  {result.missingMarks} missing
                </Badge>
              )}
            </Group>
          </Accordion.Control>
          <Accordion.Panel>
            <MarksTable
              event={event}
              segments={segments}
              // In placing order once the result is in; until then, in skating order.
              rows={result.complete ? result.overall.map((o) => entryMap.get(o.entryId)!) : entries}
              placeOf={result.complete ? new Map(result.overall.map((o) => [o.entryId, o])) : undefined}
              mark={(k, seat, entryId) => markMap.get(markKey(k, seat, entryId))}
              judgeName={(id) => judgeMap.get(id)?.name}
              entryLabel={(e) => entryName(e, skaters)}
            />
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </Stack>
  );
}

/** A rule down the left of each part's group of columns. */
const PART_BORDER = {
  borderLeft: '1px solid light-dark(var(--mantine-color-gray-4), var(--mantine-color-dark-3))',
};

/**
 * Every judge's marks in one table: a row per entry and a group of columns per part, with a column per
 * judge (and per A/B mark), like the with-marks results PDF. `placeOf` adds a Place column (once the
 * result is in); a judge sitting in for one part is named in that part's J heading.
 */
function MarksTable({
  event,
  segments,
  rows,
  placeOf,
  mark,
  judgeName,
  entryLabel,
}: {
  event: CompEvent;
  segments: Segment[];
  rows: Entry[];
  placeOf?: Map<string, { place: number; tied: boolean }>;
  mark: (k: SegmentKey, seat: string, entryId: string) => number | undefined;
  judgeName: (id: string) => string | undefined;
  entryLabel: (e: Entry) => string;
}) {
  const multi = segments.some((s) => s.markKeys.length > 1);
  const headRows = multi ? 3 : 2;
  // A light heatmap over the marks: the lowest mark in the table untinted, the highest most strongly.
  const all = rows.flatMap((e) =>
    segments.flatMap((seg) =>
      event.judgeIds.flatMap((j) =>
        seg.markKeys.map((k) => mark(k, occupant(event, seg.id, j), e.id)).filter((m) => m !== undefined),
      ),
    ),
  );
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const heat = (m: number | undefined) =>
    m === undefined || high <= low
      ? undefined
      : `color-mix(in srgb, var(--mantine-color-blue-6) ${Math.round(((m - low) / (high - low)) * 30)}%, transparent)`;
  return (
    <Table.ScrollContainer minWidth={400}>
      <Table fz="sm" striped>
        <Table.Thead>
          <Table.Tr>
            {placeOf && (
              <Table.Th w={60} rowSpan={headRows}>
                Place
              </Table.Th>
            )}
            <Table.Th rowSpan={headRows}>{entryHeading[event.entryType]}</Table.Th>
            {segments.map((seg) => (
              <Table.Th
                key={seg.id}
                ta="center"
                colSpan={event.judgeIds.length * seg.markKeys.length}
                style={PART_BORDER}
              >
                {seg.name}
              </Table.Th>
            ))}
          </Table.Tr>
          <Table.Tr>
            {segments.map((seg) =>
              event.judgeIds.map((j, ji) => (
                <Table.Th
                  key={`${seg.id}-${j}`}
                  ta="center"
                  colSpan={seg.markKeys.length}
                  rowSpan={multi && seg.markKeys.length === 1 ? 2 : 1}
                  title={judgeName(occupant(event, seg.id, j))}
                  style={ji === 0 ? PART_BORDER : undefined}
                >
                  J{ji + 1}
                </Table.Th>
              )),
            )}
          </Table.Tr>
          {multi && (
            <Table.Tr>
              {segments.map((seg) =>
                seg.markKeys.length === 1
                  ? null
                  : event.judgeIds.map((j, ji) =>
                      seg.markKeys.map((k, ki) => (
                        <Table.Th
                          key={`${seg.id}-${j}-${k}`}
                          ta="center"
                          style={ji === 0 && ki === 0 ? PART_BORDER : undefined}
                        >
                          {markKeyLabel(k)}
                        </Table.Th>
                      )),
                    ),
              )}
            </Table.Tr>
          )}
        </Table.Thead>
        <Table.Tbody>
          {rows.map((e) => {
            const o = placeOf?.get(e.id);
            return (
              <Table.Tr key={e.id}>
                {placeOf && (
                  <Table.Td fw={700}>
                    {o?.place}
                    {o?.tied && '='}
                  </Table.Td>
                )}
                <Table.Td style={{ whiteSpace: 'nowrap' }}>{entryLabel(e)}</Table.Td>
                {segments.map((seg) =>
                  event.judgeIds.map((j, ji) =>
                    seg.markKeys.map((k, ki) => {
                      const m = mark(k, occupant(event, seg.id, j), e.id);
                      return (
                        <Table.Td
                          key={`${seg.id}-${j}-${k}`}
                          ta="center"
                          style={{ ...(ji === 0 && ki === 0 ? PART_BORDER : {}), background: heat(m) }}
                        >
                          {formatTenths(m) || '—'}
                        </Table.Td>
                      );
                    }),
                  ),
                )}
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

/** Subtle tint for the “v” columns, and dark grey for an entry's own (empty) cell. */
const VICTORY_BG = 'var(--mantine-color-blue-light)';
const VICTORY_SELF_BG = 'light-dark(var(--mantine-color-gray-6), var(--mantine-color-dark-4))';
/** Highlight for the hovered v cell's judge rankings, and for the v cells a hovered TV sums. */
const RANK_HIGHLIGHT_BG = 'var(--mantine-color-yellow-light)';
/** A clearer border than the table's default, so the grid reads against the tint. */
const VICTORY_BORDER = {
  border: '1px solid light-dark(var(--mantine-color-gray-5), var(--mantine-color-dark-2))',
};

/**
 * The CIPA master chart: each judge's ranking per entry, then the judges'
 * victories of each entry over every other (table of victories).
 */
function VictoriesTable({
  event,
  result,
  entryIds: skatingOrder,
  label,
}: {
  event: CompEvent;
  result: EventResult;
  entryIds: string[];
  label: (id: string) => string;
}) {
  // The v or MV cell under the pointer: the judge rankings of the entry and the entries it is
  // being compared with are highlighted.
  const [hover, setHover] = useState<{ focus: string; others: string[]; showFocus: boolean } | null>(null);
  // The TV or S.M.V. cell under the pointer: the v cells in that row which add up to it are highlighted.
  const [sumRow, setSumRow] = useState<{ row: string; cols: Set<string> } | null>(null);
  const rowOf = new Map(result.overall.map((o) => [o.entryId, o]));
  // Rows and columns run in placing order; the # and v labels keep each entry's number (skating order).
  const entryIds = result.overall.map((o) => o.entryId);
  const numberOf = new Map(skatingOrder.map((e, i) => [e, i + 1]));
  const judgeCount = event.judgeIds.length;
  const factors = factorSummary(event);
  const bTotals = bTotalsUsed(result.steps);
  const smv = smvUsed(result.steps);
  return (
    <Stack>
      <Text size="sm" c="dimmed">
        Each judge column shows that judge’s ranking of the entry, by their sum: the total of all their marks
        for an entry{factors && `, each part multiplied by its factor (${factors})`}. Each “v” column shows
        how many judges gave the entry a higher sum than that opponent; <b>bold</b> is a majority victory
        (more than half the judges, {result.majority} of {judgeCount}).
      </Text>
      <Table.ScrollContainer minWidth={400}>
        <Table withColumnBorders fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={30}>#</Table.Th>
              <Table.Th>{entryHeading[event.entryType]}</Table.Th>
              {event.judgeIds.map((j, ji) => (
                <Table.Th key={j} ta="center">
                  J{ji + 1}
                </Table.Th>
              ))}
              {entryIds.map((e) => (
                <Table.Th key={e} ta="center" title={label(e)} bg={VICTORY_BG} style={VICTORY_BORDER}>
                  v{numberOf.get(e)}
                </Table.Th>
              ))}
              <Table.Th ta="center" title="Majority victories">
                MV
              </Table.Th>
              <Table.Th
                ta="center"
                title="Separate majority victories: victories between tied entries only (rules 6A / 6B)"
              >
                S.M.V.
              </Table.Th>
              <Table.Th
                ta="center"
                title="Total B scores: the B marks totalled under rule 7B to resolve a tie"
              >
                Total B scores
              </Table.Th>
              <Table.Th ta="center" title="Total victories">
                TV
              </Table.Th>
              <Table.Th ta="center">Total sums</Table.Th>
              <Table.Th ta="center">Place</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {entryIds.map((e) => {
              const o = rowOf.get(e)!;
              return (
                <Table.Tr key={e}>
                  <Table.Td c="dimmed">{numberOf.get(e)}</Table.Td>
                  <Table.Td>{label(e)}</Table.Td>
                  {o.judgeRanks.map((r, ji) => {
                    const isFocus = hover?.focus === e;
                    const isOther = !!hover?.others.includes(e);
                    // The chosen entry is highlighted only when it is one of the comparison (a v cell, or an
                    // MV with half a victory), not when it simply beat the highlighted entries.
                    const lit = isOther || (isFocus && hover.showFocus);
                    // The better (lower) ranking wins that judge's victory: bold the chosen entry's
                    // ranking if it beats all the others', and an opponent's if it beats the chosen entry's.
                    const rankOf = (id: string) => rowOf.get(id)!.judgeRanks[ji]!;
                    const wins = isFocus
                      ? hover.others.every((x) => r < rankOf(x))
                      : isOther && r < rankOf(hover!.focus);
                    return (
                      <Table.Td
                        key={ji}
                        ta="center"
                        bg={lit ? RANK_HIGHLIGHT_BG : undefined}
                        fw={lit && wins ? 700 : undefined}
                      >
                        {r}
                      </Table.Td>
                    );
                  })}
                  {entryIds.map((other) => {
                    const v = result.victories.get(e)!.get(other);
                    if (v === undefined)
                      return <Table.Td key={other} bg={VICTORY_SELF_BG} style={VICTORY_BORDER} />;
                    const majority = v * 2 > judgeCount;
                    return (
                      <Table.Td
                        key={other}
                        ta="center"
                        bg={sumRow?.row === e && sumRow.cols.has(other) ? RANK_HIGHLIGHT_BG : VICTORY_BG}
                        style={VICTORY_BORDER}
                        onMouseEnter={() =>
                          other !== e && setHover({ focus: e, others: [other], showFocus: true })
                        }
                        onMouseLeave={() => setHover(null)}
                        fw={majority ? 700 : undefined}
                        c={majority ? undefined : 'dimmed'}
                      >
                        {formatVictories(v)}
                      </Table.Td>
                    );
                  })}
                  <Table.Td
                    ta="center"
                    fw={600}
                    onMouseEnter={() => {
                      // The entries beaten by a majority, and those level with it (half a majority victory).
                      const others = entryIds.filter((x) => {
                        const v = result.victories.get(e)!.get(x);
                        return v !== undefined && v * 2 >= judgeCount;
                      });
                      setHover(
                        others.length ? { focus: e, others, showFocus: o.majorityVictories % 1 !== 0 } : null,
                      );
                    }}
                    onMouseLeave={() => setHover(null)}
                  >
                    {formatVictories(o.majorityVictories)}
                  </Table.Td>
                  <Table.Td
                    ta="center"
                    onMouseEnter={() => {
                      // Rule 6 sums the entry's victories over the entries it was tied with.
                      const tied = result.steps.find(
                        (s) =>
                          s.entryIds.includes(e) && s.trail.some((a) => a.rule === '6A' || a.rule === '6B'),
                      )?.contenders;
                      if (tied) setSumRow({ row: e, cols: new Set(tied.filter((x) => x !== e)) });
                    }}
                    onMouseLeave={() => setSumRow(null)}
                  >
                    {smv.has(e) ? formatVictories(smv.get(e)!) : ''}
                  </Table.Td>
                  <Table.Td
                    ta="center"
                    title={bTotals
                      .get(e)
                      ?.map((b) => `${b.label} ${formatRuleValue('7B', b.value)}`)
                      .join(', ')}
                  >
                    {bTotals
                      .get(e)
                      ?.map((b) => formatRuleValue('7B', b.value))
                      .join(' / ')}
                  </Table.Td>
                  <Table.Td
                    ta="center"
                    onMouseEnter={() =>
                      setSumRow({
                        row: e,
                        cols: new Set(entryIds.filter((x) => (result.victories.get(e)!.get(x) ?? 0) > 0)),
                      })
                    }
                    onMouseLeave={() => setSumRow(null)}
                  >
                    {formatVictories(o.totalVictories)}
                  </Table.Td>
                  <Table.Td ta="center" fw={600}>
                    {formatSum(o.totalSum)}
                  </Table.Td>
                  <Table.Td ta="center" fw={700}>
                    {o.place}
                    {o.tied && '='}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  );
}
