import type { RoundingMode } from '@prisma/client';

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
}

export interface ProductLikeForPricing {
  id: string;
  sku: string;
  components?: ProductComponentLike[];
}

export interface PriceBreakupDetails {
  gold: number;
  diamond: number;
  making: number;
  stone: number;
  other: number;
  subtotal: number;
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
  /** Set when a metal in the product has a Live Rate of 0: no price is worked out until it is set. */
  rate_missing?: string;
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
}

export interface PieceChargeDefaults {
  making_charge_percent?: number;
  making_charge_fixed?: number;
  stone_charge: number;
  diamond_weight_ct: number;
}

export interface LinePricingComputed {
  material: string;
  purity: string;
  quantity: number;
  net_weight_gm: number;
  gross_weight_gm: number;
  diamond_weight_ct: number;
  rate_per_gm: number;
  rate_source: 'LIVE_RATE' | 'MANUAL_OVERRIDE' | 'FALLBACK_DEFAULT';
  metal_value: number;
  making_charge: number;
  making_charge_percent: number;
  stone_charge: number;
  discount_amount: number;
  taxable_amount: number;
  gst_rate: number;
  gst_amount: number;
  line_total: number;
}

export interface BatchLinePricingResult {
  items: LinePricingComputed[];
  subtotal: number;
  makingChargesTotal: number;
  stoneChargesTotal: number;
  preDiscountTotal: number;
  discountTotal: number;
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
  fetchedAt: number;
}
