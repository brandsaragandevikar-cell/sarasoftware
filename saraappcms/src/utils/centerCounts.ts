import { tagDetailsOf } from './itemRow.ts';

/** How many products each center has, A to Z. Products without a Center Name come last, with center null. */
export function centerCounts(products: Array<{ metadata?: unknown }>): Array<{ center: string | null; count: number }> {
  const counts = new Map<string, number>();
  for (const p of products) {
    const center = tagDetailsOf(p.metadata).center;
    counts.set(center, (counts.get(center) ?? 0) + 1);
  }
  const without = counts.get('');
  counts.delete('');
  const centers: Array<{ center: string | null; count: number }> = [...counts].map(([center, count]) => ({ center, count }));
  centers.sort((a, b) => a.center!.localeCompare(b.center!));
  return without ? [...centers, { center: null, count: without }] : centers;
}

/** One card for each center, for the Products page and the Dashboard */
export const centerCards = (products: Array<{ metadata?: unknown }>) =>
  centerCounts(products).map(({ center, count }) => ({ label: center ? `Center: ${center}` : 'No Center Name', value: count }));
