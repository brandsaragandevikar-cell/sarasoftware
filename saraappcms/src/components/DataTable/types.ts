import type { ReactNode } from 'react';

/**
 * text      search box                      number, money, weight   from/to, highest/lowest
 * choice    list of values to tick          date, datetime          date ranges, in Indian time
 */
export type ColumnType = 'text' | 'choice' | 'number' | 'money' | 'weight' | 'date' | 'datetime';
export type CellValue = string | number | null | undefined | string[];

/** One column. `value` is what search, filters, sorting, totals, print and download use; `cell` is only how it looks. */
export interface Column<T> {
  id: string;
  header: string;
  type: ColumnType;
  value: (row: T) => CellValue;
  cell?: (row: T) => ReactNode;
  /** Show the sum of this column under the table */
  total?: boolean;
  /** Hidden until the user turns it on in Columns */
  hidden?: boolean;
  /** False: visible and searchable, but never in a download, copy or print */
  exportable?: boolean;
}

export type Filter =
  | { kind: 'empty' }
  | { kind: 'filled' }
  | { kind: 'text'; text: string }
  | { kind: 'choice'; values: string[] }
  | { kind: 'number'; min?: number; max?: number }
  | { kind: 'top'; direction: 'highest' | 'lowest'; count: number }
  | { kind: 'date'; preset: string }
  | { kind: 'date'; from?: string; to?: string };
export type Filters = Record<string, Filter | undefined>;
