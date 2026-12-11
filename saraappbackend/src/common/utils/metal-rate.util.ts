/**
 * Live Rates units (CMS > Live Rates):
 *   Gold and Platinum: per 10 gm ('10GM') · Silver: per 1 kg ('KG') · Diamond: per carat ('CT').
 * Every place that needs a per-gram (or per-carat) rate converts through here.
 */

export type RateBaseUnit = 'GM' | 'CT';

export function normalizeRatePerBaseUnit(
  material: string | null | undefined,
  rate: number,
  unit?: string | null,
): { ratePerBaseUnit: number; baseUnit: RateBaseUnit } {
  const mat = (material || '').trim().toUpperCase();
  const unitUpper = (unit || '').trim().toUpperCase();

  if (mat === 'DIAMOND' || unitUpper === 'CT' || unitUpper === 'CARAT') {
    return { ratePerBaseUnit: rate, baseUnit: 'CT' };
  }
  // Safety net: no metal costs over Rs 25,000 per gram, so a bigger "per GM" (or unit-less) value
  // was typed as the CMS price (Gold/Platinum per 10 gm, Silver per kg).
  const looksPerGram = !unitUpper || unitUpper === 'GM' || unitUpper === 'G' || unitUpper === 'GRAM';
  const tooBigForGram = looksPerGram && rate > 25000;
  if (tooBigForGram && mat === 'SILVER') {
    return { ratePerBaseUnit: Number((rate / 1000).toFixed(2)), baseUnit: 'GM' };
  }
  if (unitUpper.includes('10G') || tooBigForGram) {
    return { ratePerBaseUnit: Number((rate / 10).toFixed(2)), baseUnit: 'GM' };
  }
  if (unitUpper === 'KG' || unitUpper === '1KG') {
    return { ratePerBaseUnit: Number((rate / 1000).toFixed(2)), baseUnit: 'GM' };
  }
  return { ratePerBaseUnit: rate, baseUnit: 'GM' };
}

/** Gold rate per 10 gm, whatever unit the rate row is stored in. */
export function goldRatePer10Gm(rate: number, unit?: string | null): number {
  return Number((normalizeRatePerBaseUnit('GOLD', rate, unit).ratePerBaseUnit * 10).toFixed(2));
}
