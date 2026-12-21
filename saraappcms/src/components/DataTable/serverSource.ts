import type { ServerQuery, ServerSource } from './DataTable';

/** Rows per request when the table reads every row found (download, print) */
const PART = 500;

/** The search, sort, filters and paging as the URL parameters the server reads. `base` holds the page's own parameters. */
export function queryString(query: Partial<ServerQuery> & { limit?: number; offset?: number }, base = ''): string {
  const p = new URLSearchParams(base);
  if (query.limit !== undefined) p.set('limit', String(query.limit));
  if (query.offset !== undefined) p.set('offset', String(query.offset));
  if (query.search) p.set('search', query.search);
  if (query.sort) p.set('sort', query.sort);
  if (query.filters && Object.keys(query.filters).length > 0) p.set('filters', JSON.stringify(query.filters));
  return p.toString();
}

interface Part<T> {
  data?: T[];
  total?: number;
}

/** Connects a server list to DataTable. `list` reads one part; `totals` gives the count and sums for the same search. */
export function serverList<T>(opts: {
  base: string;
  list: (qs: string, signal: AbortSignal) => Promise<Part<T>>;
  totals: (qs: string, signal: AbortSignal) => Promise<{ count: number; sums: Record<string, number> }>;
  /** The values of one choice column, from the server */
  choices: (column: string, signal: AbortSignal) => Promise<Array<{ value: string; count: number }>>;
  rowOf?: (row: T) => T;
}): ServerSource<T> {
  const map = opts.rowOf ?? ((row: T) => row);
  return {
    page: async (query, signal) => {
      const part = await opts.list(queryString(query, opts.base), signal);
      return { rows: (part.data ?? []).map(map), total: part.total ?? 0 };
    },
    totals: (query, signal) => opts.totals(queryString(query, opts.base), signal),
    choices: (column, signal) => opts.choices(column, signal),
    all: async (query, signal) => {
      const rows: T[] = [];
      for (let offset = 0; ; offset += PART) {
        const part = await opts.list(queryString({ ...query, limit: PART, offset }, opts.base), signal);
        const list = part.data ?? [];
        rows.push(...list.map(map));
        signal.throwIfAborted();
        if (list.length < PART) return rows;
      }
    },
  };
}
