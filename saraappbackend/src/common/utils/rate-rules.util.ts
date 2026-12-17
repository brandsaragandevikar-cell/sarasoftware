/**
 * Rules for a Live Rate of 0 (CMS > Live Rates). 0 means "we do not sell this purity at present":
 * the website and app hide it. 24K, 22K, 18K, silver and platinum must always have a price.
 */

const norm = (value?: string | null) => (value || '').trim().toUpperCase();

const GOLD_ALWAYS_PRICED = new Set(['24K', '22K', '18K']);

/** True when this rate can never be 0. */
export function rateMustBeSet(material?: string | null, purity?: string | null): boolean {
  const mat = norm(material);
  if (mat === 'GOLD') return GOLD_ALWAYS_PRICED.has(norm(purity));
  return mat === 'SILVER' || mat === 'PLATINUM';
}

/** "Gold 20K", "Silver Ornaments", "Silver Bar", "Platinum 950". */
export function rateLabel(material?: string | null, purity?: string | null): string {
  const mat = norm(material);
  const pur = norm(purity);
  const name = mat.charAt(0) + mat.slice(1).toLowerCase();
  if (mat === 'SILVER') return `${name} ${pur === '999' ? 'Bar' : 'Ornaments'}`;
  return `${name} ${pur}`.trim();
}

export function setPriceFirstMessage(material?: string | null, purity?: string | null): string {
  return `${rateLabel(material, purity)} price is not set. Please set the price first in CMS > Live Rates.`;
}

export interface ProductTextForPurity {
  name?: string | null;
  description?: string | null;
  short_description?: string | null;
  metadata?: unknown;
}

const KARAT = /(?<![\d.])(24|22|20|18|14|9)[\s-]*(?:kt|k|karat|carat)\b/i;
// "18CT" is used on counter and item names; in a description "ct" usually means diamond weight
const KARAT_OR_CT = /(?<![\d.])(24|22|20|18|14|9)[\s-]*(?:kt|k|karat|carat|ct)\b/i;

/**
 * Gold purity of an imported product, which has no metal component: it is only written in the
 * name, item, counter or description. The first purity mentioned wins.
 */
export function goldPurityFromText(product: ProductTextForPurity): string | null {
  const meta = (product.metadata && typeof product.metadata === 'object' ? product.metadata : {}) as Record<string, unknown>;
  const names = [product.name, meta['Item'], meta['Cntr Name']].filter(Boolean).join(' | ');
  const descriptions = [product.short_description, product.description].filter(Boolean).join(' | ');
  const match = KARAT_OR_CT.exec(names) ?? KARAT.exec(descriptions);
  return match ? `${match[1]}K` : null;
}
