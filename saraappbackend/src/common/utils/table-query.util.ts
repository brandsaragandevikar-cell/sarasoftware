import { BadRequestException } from '@nestjs/common';

/**
 * The search, sort and filters of the big CMS tables (Bills, Customers), done by the database.
 * The CMS sends them as `search`, `sort` ("columnId:asc") and `filters` (JSON, one filter per column id).
 * The filter shapes are the same as in saraappcms/src/components/DataTable/types.ts.
 * Plan: docs/06-data-table/data-table-plan.md
 */
export type TableFilter =
  | { kind: 'empty' }
  | { kind: 'filled' }
  | { kind: 'text'; text: string }
  | { kind: 'choice'; values: string[] }
  | { kind: 'number'; min?: number; max?: number }
  | { kind: 'top'; direction: 'highest' | 'lowest'; count: number }
  | { kind: 'date'; from?: string; to?: string };

export interface FieldSpec {
  kind: 'text' | 'number' | 'date' | 'choice';
  /** Where the value is, for example ['customer', 'full_name'] */
  path: string[];
  /** The value can be missing: a column that may be empty, or a relation that may not be there */
  optional?: boolean;
  /** For a value that is more than one plain column (a branch shown as "Name (CODE)"): the filter in Prisma form */
  where?: (filter: TableFilter) => object | undefined;
  /** false: no sorting on this column */
  unsortable?: boolean;
  /** Column in the database that is added up for the totals under the table */
  sum?: string;
}
export type TableSpec = Record<string, FieldSpec>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TOP = 10_000;
const MAX_CHOICES = 200;
const IST = '+05:30';

/** A day (Indian time) as the moment it starts and the moment it ends */
export const startOfDay = (day: string) => new Date(`${day}T00:00:00.000${IST}`);
export const endOfDay = (day: string) => new Date(`${day}T23:59:59.999${IST}`);

const bad = (what: string): never => {
  throw new BadRequestException(`Invalid ${what}`);
};
const finite = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Reads the `filters` parameter. Anything that is not a known filter shape is refused. */
export function parseTableFilters(raw: string | undefined, spec: TableSpec): Record<string, TableFilter> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return bad('filters');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return bad('filters');
  const result: Record<string, TableFilter> = {};
  for (const [id, f] of Object.entries(parsed as Record<string, any>)) {
    if (!f || typeof f !== 'object' || !Object.prototype.hasOwnProperty.call(spec, id)) continue;
    switch (f.kind) {
      case 'empty':
      case 'filled':
        result[id] = { kind: f.kind };
        break;
      case 'text':
        if (typeof f.text !== 'string') return bad('filters');
        if (f.text.trim()) result[id] = { kind: 'text', text: f.text.trim().slice(0, 100) };
        break;
      case 'choice':
        if (!Array.isArray(f.values) || f.values.some((v: unknown) => typeof v !== 'string')) return bad('filters');
        if (f.values.length) result[id] = { kind: 'choice', values: f.values.slice(0, MAX_CHOICES) };
        break;
      case 'number': {
        const min = finite(f.min);
        const max = finite(f.max);
        if (min !== undefined || max !== undefined) result[id] = { kind: 'number', min, max };
        break;
      }
      case 'top': {
        const count = finite(f.count);
        if (!count || count < 1 || (f.direction !== 'highest' && f.direction !== 'lowest')) return bad('filters');
        result[id] = { kind: 'top', direction: f.direction, count: Math.min(Math.floor(count), MAX_TOP) };
        break;
      }
      case 'date':
        if ((f.from && !DAY.test(f.from)) || (f.to && !DAY.test(f.to))) return bad('filters');
        if (f.from || f.to) result[id] = { kind: 'date', from: f.from || undefined, to: f.to || undefined };
        break;
      default:
        return bad('filters');
    }
  }
  return result;
}

/** Reads `sort` ("total:desc"). An unknown or unsortable column means the normal order. */
export function parseSort(raw: string | undefined, spec: TableSpec): { id: string; desc: boolean } | null {
  const [id, direction] = (raw ?? '').split(':');
  if (!id || !Object.prototype.hasOwnProperty.call(spec, id) || spec[id].unsortable) return null;
  return { id, desc: direction === 'desc' };
}

const nest = (path: string[], leaf: unknown): any => path.reduceRight<unknown>((inner, key) => ({ [key]: inner }), leaf);
const NOTHING = { id: { in: [] as string[] } };

function condition(field: FieldSpec, filter: TableFilter): object | undefined {
  if (field.where) return field.where(filter);
  const at = (leaf: unknown) => nest(field.path, leaf);
  switch (filter.kind) {
    case 'text':
      return at({ contains: filter.text, mode: 'insensitive' });
    case 'choice':
      return at({ in: filter.values });
    case 'number':
      return at({ ...(filter.min !== undefined && { gte: filter.min }), ...(filter.max !== undefined && { lte: filter.max }) });
    case 'date':
      return at({ ...(filter.from && { gte: startOfDay(filter.from) }), ...(filter.to && { lte: endOfDay(filter.to) }) });
    case 'empty':
      if (!field.optional) return NOTHING;
      // A missing relation (no cashier yet) or a column without a value
      return field.path.length > 1 ? { [field.path[0]]: null } : field.kind === 'text' ? { OR: [at(null), at('')] } : at(null);
    case 'filled':
      if (!field.optional) return undefined;
      return field.path.length > 1 ? { [field.path[0]]: { isNot: null } } : field.kind === 'text' ? { AND: [at({ not: null }), at({ not: '' })] } : at({ not: null });
    default:
      return undefined;
  }
}

export interface TableQuery {
  /** What the database must match */
  where: any;
  /** "Highest 10" style filters: they pick from the rows the other filters found */
  top: Array<{ id: string; direction: 'highest' | 'lowest'; count: number }>;
}

/** The Prisma `where` of all filters and search words. `searchBy` gives the places one search word is looked for. */
export function buildTableQuery(opts: {
  spec: TableSpec;
  filters: Record<string, TableFilter>;
  search?: string;
  searchBy?: Array<(word: string) => object>;
  base?: object;
}): TableQuery {
  const and: object[] = opts.base ? [opts.base] : [];
  const top: TableQuery['top'] = [];
  for (const [id, filter] of Object.entries(opts.filters)) {
    if (filter.kind === 'top') {
      top.push({ id, direction: filter.direction, count: filter.count });
      continue;
    }
    const where = condition(opts.spec[id], filter);
    if (where) and.push(where);
  }
  // Every word of the search must be found somewhere in the row
  const words = (opts.search ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  if (opts.searchBy?.length) {
    for (const word of words) and.push({ OR: opts.searchBy.map((by) => by(word)) });
  }
  return { where: and.length ? { AND: and } : {}, top };
}

/** `orderBy` for a column; the id at the end keeps pages in a fixed order when many rows are equal. */
export function orderByOf(spec: TableSpec, sort: { id: string; desc: boolean } | null, normal: any[]): any[] {
  if (!sort) return normal;
  const field = spec[sort.id];
  const direction = sort.desc ? 'desc' : 'asc';
  const order = field.optional && field.path.length === 1 ? { sort: direction, nulls: 'last' } : direction;
  return [nest(field.path, order), { id: 'asc' }];
}

/** Narrows `where` to the highest or lowest rows of a column, as asked by the "top" filters. */
export async function applyTop(
  delegate: { findMany: (args: any) => Promise<Array<{ id: string }>> },
  spec: TableSpec,
  query: TableQuery,
): Promise<any> {
  let where = query.where;
  for (const t of query.top) {
    const rows = await delegate.findMany({
      where,
      select: { id: true },
      orderBy: orderByOf(spec, { id: t.id, desc: t.direction === 'highest' }, []),
      take: t.count,
    });
    where = { AND: [where, { id: { in: rows.map((r) => r.id) } }] };
  }
  return where;
}
