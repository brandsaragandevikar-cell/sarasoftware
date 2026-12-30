/** Supabase answers one request with at most 1000 rows, whatever .range() or p_limit asks for. */
const ROWS_PER_REQUEST = 1000;
/** The ids of .in() stand in the web address of the request, and a long address is refused. */
export const IDS_PER_REQUEST = 100;
const REQUESTS_AT_ONCE = 5;

export function inParts<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

/** Does the work for every part, a few at a time. The results have the order of the parts. */
export async function runParts<T, R>(parts: T[], work: (part: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (const group of inParts(parts, REQUESTS_AT_ONCE)) results.push(...(await Promise.all(group.map(work))));
  return results;
}

/** One page of a list, in as many requests as it needs. */
export async function loadPage<T>(
  from: number,
  size: number,
  load: (from: number, limit: number) => Promise<{ rows: T[]; total: number }>,
): Promise<{ rows: T[]; total: number }> {
  const first = await load(from, Math.min(size, ROWS_PER_REQUEST));
  const end = Math.min(from + size, first.total);
  const starts: number[] = [];
  for (let start = from + ROWS_PER_REQUEST; start < end; start += ROWS_PER_REQUEST) starts.push(start);
  const rest = await runParts(starts, (start) => load(start, Math.min(ROWS_PER_REQUEST, end - start)));
  return { rows: [...first.rows, ...rest.flatMap((part) => part.rows)], total: first.total };
}
