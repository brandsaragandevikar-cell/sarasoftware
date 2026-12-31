/** Round weights in grams. Close together where most jewellery is, further apart for heavy pieces. */
const ROUND = [0, 1, 2, 3, 5, 8, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 1000];

/**
 * The stops of the weight slider: from the round number below the lightest product to the one above the heaviest,
 * so both ends together leave nothing out. Chosen weights are always among them.
 */
export function weightStops(range: { min: number; max: number } | null, ...chosen: (number | undefined)[]): number[] {
  const stops = chosen.filter((w): w is number => w !== undefined);
  if (range) {
    const from = ROUND.findLast((w) => w <= range.min) ?? 0;
    const to = ROUND.find((w) => w >= range.max) ?? Math.ceil(range.max);
    stops.push(...ROUND.filter((w) => w >= from && w <= to), to);
  }
  return [...new Set(stops)].sort((a, b) => a - b);
}

export const grams = (weight: number) => `${weight.toLocaleString('en-IN', { maximumFractionDigits: 3 })} g`;

/** "5 g – 20 g", "From 5 g" or "Up to 20 g" */
export function weightLabel(min: number | undefined, max: number | undefined): string {
  if (min !== undefined && max !== undefined) return `${grams(min)} – ${grams(max)}`;
  return min !== undefined ? `From ${grams(min)}` : `Up to ${grams(max!)}`;
}
