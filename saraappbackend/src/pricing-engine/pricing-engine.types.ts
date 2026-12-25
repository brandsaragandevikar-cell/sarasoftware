import type { RoundingMode } from '@prisma/client';
import type { MakingCharge } from './price-kernel';
import type { ActivePricingRule } from './pricing-rules.util';

export interface ActiveRateRecord {
  id: string;
  material: string;
  purity: string;
  rate: number;
  unit: string;
  ratePerBaseUnit: number;
  baseUnit: 'GM' | 'CT';
  currency: string;
  effective_from: Date;
}

export interface PurityFinenessRecord {
  material: string;
  purity: string;
  fineness_pct: number;
}

export interface EffectiveBillingConfig {
  branch_id: string | null;
  default_gst_rate: number;
  rounding_mode: RoundingMode;
  default_making_charge_pct: number;
  cashier_max_discount_pct: number;
  allow_manual_rate_override: boolean;
  require_customer_phone: boolean;
  require_supervisor_for_reversal: boolean;
  reversal_window_days: number;
  whatsapp_enabled: boolean;
}

export interface ProductComponentLike {
  component_type: string;
  material?: string | null;
  purity?: string | null;
  weight?: number | null;
  weight_unit?: string | null;
  rate_source?: string | null;
  fixed_charge?: number | null;
  percentage_charge?: number | null;
  per_gram_charge?: number | null;
  labour_amount?: number | null;
  labour_type?: 'PERCENT' | 'FIXED' | null;
}

export interface ProductLikeForPricing {
  id: string;
  sku: string;
  category_id?: string | null;
  components?: ProductComponentLike[];
  /** Product Net Weight in grams, used for a metal row with no weight of its own */
  net_weight?: number | null;
}

export interface PriceBreakupDetails {
  gold: number;
  diamond: number;
  making: number;
  stone: number;
  other: number;
  subtotal: number;
  discount: number;
  gst_rate: number;
  gst: number;
  rounding: number;
  total: number;
}

export interface ProductPriceBreakup {
  sku: string;
  price: number;
  gst_rate: number;
  rounding_mode: RoundingMode;
  rounding_amount: number;
  price_breakup: PriceBreakupDetails;
  /** Rate per gram of the main metal */
  metal_rate?: number | null;
  /** Why there is no price: a rate that is 0 or missing, or a metal part without a weight. */
  rate_missing?: string;
  /** A Fixed product: the price is the one typed, GST included */
  fixed_price?: boolean;
  /** Where the making charge came from */
  making_source?: ChargeSource;
  making_rule_id?: string | null;
  discount_rule_id?: string | null;
}

export type ChargeSource = 'PRODUCT' | 'RULE' | 'DEFAULT' | 'TYPED' | 'HELD' | 'NONE';

/** Values kept from a pending bill for the first 24 hours, so a rate change does not change a price already told to the customer. */
export interface HeldLine {
  rate_per_gm: number;
  making_charge: number;
  stone_charge: number;
  gst_rate: number;
  rule_discount: { rule_id: string; amount: number } | null;
  typed_changes: string[];
  override_reason?: string | null;
  calculated_total?: number;
  /** Price including GST of a Fixed product */
  fixed_price?: number;
  priced_at: string;
}

export interface LinePricingInput {
  item_name?: string;
  material?: string;
  purity?: string;
  quantity?: number;
  net_weight_gm?: number;
  gross_weight_gm?: number;
  stone_weight_gm?: number;
  diamond_weight_ct?: number;
  rate_per_gm?: number;
  making_charge?: number;
  making_charge_percent?: number;
  making_charge_fixed?: number;
  stone_charge?: number;
  auto_price_diamond?: boolean;
  discount_amount?: number;
  discount_percent?: number;
  gst_rate?: number;
  applyDefaultMakingCharge?: boolean;
  product_id?: string | null;
  category_id?: string | null;
  /** Charges saved on the piece or its product. Typed values above are compared with these. */
  auto?: {
    making?: MakingCharge;
    stone_charge?: number;
    rate_missing?: string | null;
    /** A Fixed product: its price including GST (0 = not set). It replaces rate, weight and charges. */
    fixed_price?: number;
  };
  held?: HeldLine;
  /** Facts of a tagged piece that were typed differently (weight, purity...), found by the caller */
  changed_facts?: string[];
  override_reason?: string | null;
}

export interface PieceChargeDefaults {
  making_charge_percent?: number;
  making_charge_fixed?: number;
  making_charge_per_gram?: number;
  stone_charge: number;
  diamond_weight_ct: number;
  /** A diamond quality whose rate is not set */
  rate_missing?: string | null;
  /** Price including GST of a Fixed product; 0 when it is not set yet */
  fixed_price?: number;
}

export interface LinePricingComputed {
  material: string;
  purity: string;
  quantity: number;
  net_weight_gm: number;
  gross_weight_gm: number;
  diamond_weight_ct: number;
  rate_per_gm: number;
  rate_source: 'LIVE_RATE' | 'MANUAL_OVERRIDE' | 'HELD' | 'FIXED_PRICE' | 'NOT_SET';
  metal_value: number;
  making_charge: number;
  making_charge_percent: number;
  stone_charge: number;
  discount_amount: number;
  taxable_amount: number;
  gst_rate: number;
  gst_amount: number;
  line_total: number;
  /** Part of discount_amount that staff typed; 0 when a discount rule gave it */
  typed_discount: number;
  /** What was typed differently from the calculated price, e.g. ["rate", "making charge"] */
  typed_changes: string[];
  /** Line total from the rates and rules alone */
  calculated_total: number;
  /** One piece of a Fixed product, GST included; its discount also includes GST */
  fixed_price?: number;
  /** Saved with the bill item */
  snapshot: Record<string, unknown>;
}

export interface BatchLinePricingResult {
  items: LinePricingComputed[];
  subtotal: number;
  makingChargesTotal: number;
  stoneChargesTotal: number;
  preDiscountTotal: number;
  discountTotal: number;
  /** Discount typed by staff (the cashier limit applies to this, not to approved discount rules) */
  typedDiscountTotal: number;
  taxableTotal: number;
  gstTotal: number;
  rawBillTotal: number;
  roundingAmount: number;
  grossBillTotal: number;
  totalGoldWeightGm: number;
  billingConfig: EffectiveBillingConfig;
}

export interface RatesSnapshot {
  rates: ActiveRateRecord[];
  finenessByKey: Map<string, number>;
  rules: ActivePricingRule[];
  categoryParents: Map<string, string | null>;
  fetchedAt: number;
}
