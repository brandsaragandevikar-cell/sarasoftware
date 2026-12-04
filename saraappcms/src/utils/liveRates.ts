/** Live bullion rate helpers: display order, labels and gold purity auto-calculation. */

/** Display sequence for the Live Rates table. Anything not listed (e.g. Diamond) goes last. */
export const RATE_ORDER = [
  'GOLD|24K',
  'GOLD|22K',
  'GOLD|20K',
  'GOLD|18K',
  'GOLD|14K',
  'GOLD|9K',
  'SILVER|999',
  'SILVER|92.5',
  'PLATINUM|950',
];

/** Stored purity code -> label shown to users. Silver stays "92.5" in the database so existing products keep pricing. */
export const PURITY_LABELS: Record<string, string> = { 'SILVER|92.5': '925' };

/** Gold purities derived from 24K, with BIS hallmark fineness % used when Purity Master is unavailable. */
export const GOLD_DERIVED_DEFAULTS: Record<string, number> = {
  '22K': 91.6,
  '20K': 83.3,
  '18K': 75.0,
  '14K': 58.5,
  '9K': 37.5,
};

export const rateKey = (r: { material: string; purity: string }) =>
  `${r.material.toUpperCase()}|${r.purity.toUpperCase()}`;

export const sortRates = <T extends { material: string; purity: string }>(list: T[]): T[] => {
  const pos = (r: T) => {
    const i = RATE_ORDER.indexOf(rateKey(r));
    return i === -1 ? RATE_ORDER.length : i;
  };
  return [...list].sort((a, b) => pos(a) - pos(b) || rateKey(a).localeCompare(rateKey(b)));
};

/**
 * Round to the nearest Rs 10: last digit 0-2 rounds down, 3-9 rounds up.
 * e.g. 120451 -> 120450, 120452 -> 120450, 120453 -> 120460, 120454 -> 120460.
 */
export const roundGoldRate = (value: number) => {
  const whole = Math.floor(value + 1e-6); // guard against float error (e.g. 120452.9999999 meant 120453)
  const lastDigit = whole % 10;
  return lastDigit <= 2 ? whole - lastDigit : whole - lastDigit + 10;
};

/** Default GST % on jewellery (overridden by Billing Config when available). */
export const DEFAULT_GST_RATE = 3;

/** Remove GST from a GST-inclusive rate and round with the gold rule. e.g. 131500 @ 3% -> 127670. */
export const removeGst = (inclusiveRate: number, gstRatePct: number) =>
  roundGoldRate(inclusiveRate / (1 + gstRatePct / 100));

/** Add GST to a rate (for display only), rounded to the nearest rupee. */
export const addGst = (rate: number, gstRatePct: number) => Math.round(rate * (1 + gstRatePct / 100));
