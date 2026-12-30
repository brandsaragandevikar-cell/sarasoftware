const AT_ONCE = 4;

/**
 * Reads a list of the backend to its last page, a few pages at a time.
 * A page that fails is asked for once more. If it fails again, everything fails: a list with a hole would look complete.
 */
export async function allPages<T>(fetchPage: (page: number) => Promise<{ items: T[]; totalPages: number }>): Promise<T[]> {
  const get = (page: number) => fetchPage(page).catch(() => fetchPage(page));
  const first = await get(1);
  const items = [...first.items];
  for (let page = 2; page <= first.totalPages; page += AT_ONCE) {
    const numbers = Array.from({ length: Math.min(AT_ONCE, first.totalPages - page + 1) }, (_, i) => page + i);
    items.push(...(await Promise.all(numbers.map(get))).flatMap((p) => p.items));
  }
  return items;
}

/**
 * For a list that always has something: an empty one means that the backend did not answer.
 * Only while the website is built may it be empty, because the backend can be asleep then.
 */
export function filled<T>(items: T[], name: string): T[] {
  if (items.length === 0 && process.env.NEXT_PHASE !== 'phase-production-build') throw new Error(`The backend gave no ${name}`);
  return items;
}
