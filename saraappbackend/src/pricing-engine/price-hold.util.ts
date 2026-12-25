import type { HeldLine, LinePricingInput } from './pricing-engine.types';

/** A pending bill keeps its price this long; after that it is priced again with the rates and rules in force. */
export const PRICE_HOLD_MS = 24 * 60 * 60 * 1000;

/** The columns of a saved bill item that the price hold needs. */
export interface SavedBillItem {
  piece_id: string | null;
  item_name: string;
  material: string;
  purity: string;
  quantity: number;
  net_weight_gm: number;
  rate_per_gm: number;
  making_charge: number;
  stone_charge: number;
  discount_amount: number;
  gst_rate: number;
  created_at: Date;
  pricing_snapshot?: unknown;
}

type TypedValues = Pick<LinePricingInput, 'rate_per_gm' | 'making_charge' | 'stone_charge' | 'discount_amount'>;
interface Wanted extends TypedValues {
  piece_id?: string | null;
  item_name?: string;
  material: string;
  purity: string;
  quantity: number;
  net_weight_gm: number;
}

/**
 * Matches an item being priced with the same item saved on the pending bill. Returns the held price while it is
 * still valid, and the typed values without those that only repeat what was saved (the screen sends them back
 * unchanged; they must not count as typed by staff, or an old rate would survive the 24 hours).
 */
export function applyPriceHold(saved: SavedBillItem[], item: Wanted, now = Date.now()): { held?: HeldLine; typed: TypedValues } {
  const typed: TypedValues = {
    rate_per_gm: item.rate_per_gm,
    making_charge: item.making_charge,
    stone_charge: item.stone_charge,
    discount_amount: item.discount_amount,
  };
  const match = saved.find((s) =>
    item.piece_id ? s.piece_id === item.piece_id : !s.piece_id && s.item_name.trim() === item.item_name?.trim(),
  );
  if (!match) return { typed };

  const snapshot = (match.pricing_snapshot ?? {}) as {
    priced_at?: string;
    discount_rule_id?: string | null;
    typed_changes?: string[];
    reason?: string | null;
    calculated_total?: number;
    fixed_price?: number;
  };
  if (typed.rate_per_gm === match.rate_per_gm) typed.rate_per_gm = undefined;
  if (typed.making_charge === match.making_charge) typed.making_charge = undefined;
  if (typed.stone_charge === match.stone_charge) typed.stone_charge = undefined;
  if (snapshot.discount_rule_id && typed.discount_amount === match.discount_amount) typed.discount_amount = undefined;

  const pricedAt = snapshot.priced_at ?? match.created_at.toISOString();
  const sameFacts =
    match.material.toUpperCase() === item.material.toUpperCase() &&
    match.purity.toUpperCase() === item.purity.toUpperCase() &&
    match.quantity === item.quantity &&
    match.net_weight_gm === item.net_weight_gm;
  if (!sameFacts || (match.rate_per_gm <= 0 && !snapshot.fixed_price) || now - Date.parse(pricedAt) >= PRICE_HOLD_MS) return { typed };

  return {
    typed,
    held: {
      rate_per_gm: match.rate_per_gm,
      making_charge: match.making_charge,
      stone_charge: match.stone_charge,
      gst_rate: match.gst_rate,
      rule_discount: snapshot.discount_rule_id ? { rule_id: snapshot.discount_rule_id, amount: match.discount_amount } : null,
      typed_changes: snapshot.typed_changes ?? [],
      override_reason: snapshot.reason ?? null,
      calculated_total: snapshot.calculated_total,
      ...(snapshot.fixed_price ? { fixed_price: snapshot.fixed_price } : {}),
      priced_at: pricedAt,
    },
  };
}
