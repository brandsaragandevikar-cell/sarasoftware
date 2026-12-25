/** Live bullion rate helpers: display order, labels and gold purity auto-calculation. */

/** Display sequence for the Live Rates table. Anything not listed goes last. */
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
  'DIAMOND|VVS-EF',
  'DIAMOND|VS-GH',
  'DIAMOND|SI-IJ',
  'DIAMOND|STANDARD',
];

/** Diamond qualities with their own rate. STANDARD is used for diamonds saved without a quality. */
export const DIAMOND_QUALITIES = ['VVS-EF', 'VS-GH', 'SI-IJ'];

/**
 * Stored silver purity code -> name shown to users. The codes stay in the database
 * ("999", "92.5") so existing products and bills keep pricing.
 */
const SILVER_PURITY_LABELS: Record<string, string> = { '999': 'Bar', '92.5': 'Ornaments', '925': 'Ornaments' };

/** Purity as shown to users. Leave material out only where the record does not carry it. */
export const purityLabel = (purity: string, material?: string | null): string => {
  if (material && material.trim().toUpperCase() !== 'SILVER') return purity;
  return SILVER_PURITY_LABELS[(purity || '').trim()] ?? purity;
};

/** Silver choices on entry screens: staff pick the name, the code is what gets saved. */
export const SILVER_PURITY_OPTIONS = [
  { value: '92.5', label: 'Ornaments', finenessPct: 92.5 },
  { value: '999', label: 'Bar', finenessPct: 99.9 },
];

const isSilver = (material?: string | null) => (material || '').trim().toUpperCase() === 'SILVER';

/** Purity of an item sold at a set price including GST ("Fixed" in the item table) */
export const FIXED_PURITY = 'FIXED';

/** Purity choices of the product item table: the metal's purities with a Live Rate, then Fixed. */
export const purityChoices = (material: string): Array<{ value: string; label: string }> => {
  const metal = (material || '').trim().toUpperCase();
  const own = isSilver(metal)
    ? SILVER_PURITY_OPTIONS.map(({ value, label }) => ({ value, label }))
    : RATE_ORDER.filter((key) => key.startsWith(`${metal}|`)).map((key) => ({ value: key.split('|')[1], label: key.split('|')[1] }));
  return [...own, { value: FIXED_PURITY, label: 'Fixed' }];
};

/**
 * Purity to use once a material is chosen: silver is always one of the two silver codes
 * (Ornaments unless it already is Bar), and a silver code is not carried over to another metal. Fixed stays Fixed.
 */
export const purityForMaterial = (material: string, purity: string): string => {
  const current = (purity || '').trim();
  if (current.toUpperCase() === FIXED_PURITY) return FIXED_PURITY;
  if (isSilver(material)) return current === '999' || current.toUpperCase() === 'BAR' ? '999' : '92.5';
  if (!(current in SILVER_PURITY_LABELS)) return purity;
  return material.trim().toUpperCase() === 'PLATINUM' ? '950' : '22K';
};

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

/**
 * Rates to save when "Update Rate" is pressed on one row: saving GOLD 24K also saves the other
 * gold rates recalculated from it; any other row saves only itself.
 * Pass only24K when the price came from the "incl. GST" box, which never touches the other purities.
 */
export const rateIdsToSave = (
  rates: { id: string; material: string; purity: string }[],
  edits: Record<string, unknown>,
  id: string,
  only24K = false,
): string[] => {
  if (only24K) return [id];
  const row = rates.find((r) => r.id === id);
  if (!row || rateKey(row) !== 'GOLD|24K') return [id];
  return [id, ...rates.filter((r) => r.id !== id && r.material.toUpperCase() === 'GOLD' && edits[r.id]).map((r) => r.id)];
};

const ALWAYS_PRICED = new Set(['GOLD|24K', 'GOLD|22K', 'GOLD|18K']);

/** 24K, 22K, 18K, silver and platinum must have a price. Others (20K, 14K, 9K...) can be 0: not in use. */
export const rateMustBeSet = (r: { material: string; purity: string }): boolean =>
  ALWAYS_PRICED.has(rateKey(r)) || ['SILVER', 'PLATINUM'].includes(r.material.toUpperCase());

/** Why a typed rate cannot be saved, or null when it is fine. */
export const rateError = (r: { material: string; purity: string }, value: unknown): string | null => {
  const name = `${r.material} ${purityLabel(r.purity, r.material)}`;
  const rate = parseFloat(String(value ?? ''));
  if (Number.isNaN(rate) || rate < 0) return `Please enter a valid rate for ${name}.`;
  if (rate === 0 && rateMustBeSet(r)) return `${name} price cannot be 0. Please enter the price.`;
  return null;
};

/** A purity set to 0 (saved or just typed) is not in use, so a new 24K rate must not fill it in. */
export const staysZero = (savedRate: number, typed?: string | number): boolean =>
  Number(savedRate) === 0 || (typed !== undefined && typed !== '' && Number(typed) === 0);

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
