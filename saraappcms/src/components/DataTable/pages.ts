/** Choices for "Show N rows", the same in every table */
export const PAGE_SIZES = [10, 25, 50, 100, 500, 10_000, 100_000];

/** The page that was typed, never past the first or last one. Null when it is not a page number. */
export function pageFrom(text: string, pageCount: number): number | null {
  const typed = text.replace(/[\s,]/g, '');
  if (!/^\d+$/.test(typed)) return null;
  return Math.min(Math.max(Number(typed), 1), pageCount);
}

export function blocksOf<T>(rows: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size));
}
