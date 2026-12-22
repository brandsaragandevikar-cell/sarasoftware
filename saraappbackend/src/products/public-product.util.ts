import { productFacts, type ProductForFacts } from '../search/product-facts.util';

/**
 * Columns of the imported ERP sheet that the mobile app reads. Everything else in the sheet
 * (labour rate and amount, other amounts, tag and HUID numbers) is internal and stays on the server.
 */
const PUBLIC_SHEET_COLUMNS = ['Item', 'Cntr Name', 'Di. Wt', 'Gross Wt', 'Net Wt', 'Size', 'To Day Tot. Sales Amt'];

/** Stock piece details that customers may see: no voucher, department, dispute or design data. */
const PUBLIC_PIECE_FIELDS = [
  'material',
  'purity',
  'gross_weight_gm',
  'net_gold_weight_gm',
  'actual_gross_weight_gm',
  'actual_net_weight_gm',
  'actual_stone_weight_gm',
  'stone_weight_gm',
  'diamond_weight_ct',
];

const pick = (source: unknown, keys: string[]): Record<string, unknown> | null =>
  source && typeof source === 'object'
    ? Object.fromEntries(keys.filter((k) => k in source).map((k) => [k, (source as Record<string, unknown>)[k]]))
    : null;

/** A product as the public API returns it: internal fields removed, customer-facing `facts` added. */
export function toPublicProduct<T extends object>(product: T) {
  const { system_photos: _internal, ...shown } = product as T & { system_photos?: string[] };
  const p = product as T & ProductForFacts;
  return {
    ...shown,
    metadata: pick(p.metadata, PUBLIC_SHEET_COLUMNS),
    ...(p.jewelleryPieces ? { jewelleryPieces: p.jewelleryPieces.map((piece) => pick(piece, PUBLIC_PIECE_FIELDS)) } : {}),
    facts: productFacts(p),
  };
}
