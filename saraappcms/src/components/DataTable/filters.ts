import { DATE_PRESETS, dayOf, showDay, showTime, toTime } from './dateRanges.ts';
import type { CellValue, Column, ColumnType, Filter, Filters } from './types.ts';

export const isNumeric = (type: ColumnType) => type === 'number' || type === 'money' || type === 'weight';
export const isDate = (type: ColumnType) => type === 'date' || type === 'datetime';
export const isEmpty = (v: CellValue) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0) || Number.isNaN(v);

const list = (v: CellValue): string[] => (isEmpty(v) ? [] : Array.isArray(v) ? v : [String(v)]);
const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const plain = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

/** A value as people read it: in the table, in print and in the search. */
export function textOf(type: ColumnType, v: CellValue): string {
  if (isEmpty(v)) return '';
  if (isNumeric(type)) {
    const n = Number(v);
    if (type === 'money') return `₹${rupees.format(n)}`;
    return type === 'weight' ? `${plain.format(n)} g` : plain.format(n);
  }
  if (isDate(type)) {
    const time = toTime(v);
    if (time === null) return String(v);
    return type === 'date' ? showDay(dayOf(time)) : `${showDay(dayOf(time))} ${showTime(time)}`;
  }
  return list(v).join(', ');
}

const names = new Intl.Collator('en-IN', { numeric: true, sensitivity: 'base' });
/** For ascending order. Both values are filled: the table itself puts empty ones last. */
export function compareValues(type: ColumnType, a: CellValue, b: CellValue): number {
  if (isNumeric(type)) return Number(a) - Number(b);
  if (isDate(type)) return (toTime(a) ?? 0) - (toTime(b) ?? 0);
  return names.compare(textOf(type, a), textOf(type, b));
}

/** What a search looks in. A phone number is also found when it is typed without spaces. */
function searchable(type: ColumnType, v: CellValue): string {
  const text = textOf(type, v);
  if (isEmpty(v)) return text;
  if (isNumeric(type)) return `${text} ${v}`;
  return /^\+?[\d\s-]{8,}$/.test(text) ? `${text} ${text.replace(/[\s-]/g, '')}` : text.toLowerCase();
}

/** The words of a row that the big search looks in: every column, also hidden ones, as shown and as stored. */
export function searchTextOf<T>(row: T, columns: Column<T>[]): string {
  return columns
    .map((c) => searchable(c.type, c.value(row)))
    .join('\n');
}
const wordsOf = (search: string) => search.toLowerCase().replace(/₹/g, '').split(/\s+/).filter(Boolean);

function matches(type: ColumnType, filter: Filter, v: CellValue, today: string): boolean {
  if (filter.kind === 'empty') return isEmpty(v);
  if (isEmpty(v)) return false;
  switch (filter.kind) {
    case 'filled':
      return true;
    case 'text': {
      const text = searchable(type, v);
      return wordsOf(filter.text).every((w) => text.includes(w));
    }
    case 'choice':
      return list(v).some((x) => filter.values.includes(x));
    case 'number': {
      const n = Number(v);
      return n >= (filter.min ?? -Infinity) && n <= (filter.max ?? Infinity);
    }
    case 'date': {
      const time = toTime(v);
      if (time === null) return false;
      const { from, to } = dateRange(filter, today);
      const d = dayOf(time);
      return (!from || d >= from) && (!to || d <= to);
    }
    case 'top':
      return true; // needs all rows, see below
  }
}

function dateRange(filter: Extract<Filter, { kind: 'date' }>, today: string): { from?: string; to?: string } {
  if ('preset' in filter) return DATE_PRESETS.find((p) => p.id === filter.preset)!.range(today);
  return filter;
}

/** True when a filter really limits something: an empty search box or an empty list does not. */
export function isActive(filter: Filter | undefined): filter is Filter {
  if (!filter) return false;
  if (filter.kind === 'text') return filter.text.trim() !== '';
  if (filter.kind === 'choice') return filter.values.length > 0;
  if (filter.kind === 'number') return filter.min !== undefined || filter.max !== undefined;
  if (filter.kind === 'date') return 'preset' in filter || Boolean(filter.from || filter.to);
  return true;
}

/** The rows that match the search and all filters. "Highest 10" is taken last, from the rows the other filters found. */
export function findRows<T>(rows: T[], columns: Column<T>[], search: string, filters: Filters, searchText: (row: T) => string, now = Date.now()): T[] {
  const today = dayOf(now);
  const words = wordsOf(search);
  const active = columns.flatMap((c) => {
    const filter = filters[c.id];
    return isActive(filter) ? [{ column: c, filter }] : [];
  });
  let found = rows.filter(
    (row) =>
      active.every(({ column, filter }) => matches(column.type, filter, column.value(row), today)) &&
      (words.length === 0 || words.every((w) => searchText(row).includes(w))),
  );
  for (const { column, filter } of active) {
    if (filter.kind !== 'top') continue;
    const sign = filter.direction === 'highest' ? -1 : 1;
    const best = new Set([...found].sort((a, b) => sign * compareValues(column.type, column.value(a), column.value(b))).slice(0, filter.count));
    found = found.filter((row) => best.has(row));
  }
  return found;
}

/** A filter in words, for the line above the table and on paper. */
export function describeFilter(type: ColumnType, filter: Filter): string {
  const show = (n: number) => textOf(type, n);
  switch (filter.kind) {
    case 'empty':
      return 'Empty';
    case 'filled':
      return 'Not empty';
    case 'text':
      return `"${filter.text.trim()}"`;
    case 'choice':
      return filter.values.join(', ');
    case 'top':
      return `${filter.direction === 'highest' ? 'Highest' : 'Lowest'} ${filter.count}`;
    case 'number':
      if (filter.min === undefined) return `up to ${show(filter.max!)}`;
      return filter.max === undefined ? `${show(filter.min)} and more` : `${show(filter.min)} to ${show(filter.max)}`;
    case 'date':
      if ('preset' in filter) return DATE_PRESETS.find((p) => p.id === filter.preset)!.label;
      if (!filter.from) return `until ${showDay(filter.to!)}`;
      return filter.to ? `${showDay(filter.from)} to ${showDay(filter.to)}` : `from ${showDay(filter.from)}`;
  }
}

/** Sum without the small errors of adding decimals (0.1 + 0.2) */
export const sumOf = <T>(rows: T[], column: Column<T>) => Math.round(rows.reduce((s, r) => s + (Number(column.value(r)) || 0), 0) * 1000) / 1000;

/** The different values of a choice column, with how many rows have each */
export function choicesOf<T>(rows: T[], column: Column<T>): Array<{ value: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of rows) for (const v of list(column.value(row))) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => names.compare(a.value, b.value));
}
