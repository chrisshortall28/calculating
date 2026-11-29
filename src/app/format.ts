import { parseDate } from '../domain/days';

/** "Sat 26 Sep 2026" */
export function formatLongDate(iso: string): string {
  const d = parseDate(iso);
  return d
    ? d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : '';
}
