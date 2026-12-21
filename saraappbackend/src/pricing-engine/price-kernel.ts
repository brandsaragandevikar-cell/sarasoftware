import { Prisma } from '@prisma/client';

/**
 * The one jewellery price formula, used for products, pieces, bills and quotations.
 * Prisma.Decimal is decimal.js, so weights, rates and percentages are multiplied exactly.
 * Each part of the price is rounded to whole rupees once, then the rounded parts are added up, so the
 * parts printed on a bill always add up to its total.
 */
const D = Prisma.Decimal;
type Num = number | Prisma.Decimal;

/** Saved with every bill item, so an old bill can always be explained. Raise it when the formula changes. */
export const ENGINE_VERSION = 3;

export const toRupees = (value: Num): number => new D(value).toDecimalPlaces(0, D.ROUND_HALF_UP).toNumber();

export interface MakingCharge {
  percent?: number | null;
  per_gram?: number | null;
  fixed?: number | null;
}

export interface DiscountCandidate {
  rule_id: string;
  on: 'MAKING' | 'TOTAL';
  method: 'PERCENT' | 'PER_GRAM' | 'FIXED';
  value: number;
}

export interface PriceInput {
  metals: Array<{ weight: number; rate: number }>;
  diamonds?: Array<{ carats: number; rate: number }>;
  quantity?: number;
  making?: MakingCharge;
  /** Rupee amounts that replace the calculated ones (typed by a manager, or held on a pending bill) */
  fixed_making_amount?: number;
  fixed_stone_amount?: number;
  stone?: number;
  other?: number;
  discounts?: DiscountCandidate[];
  /** A discount typed on the bill; the bigger of this and the best rule applies, never both */
  typed_discount?: { amount?: number; percent?: number };
  gst_rate: number;
}

export interface PriceResult {
  metal: number;
  making: number;
  diamond: number;
  stone: number;
  other: number;
  subtotal: number;
  discount: number;
  discount_rule_id: string | null;
  taxable: number;
  gst: number;
  total: number;
}

export function calculatePrice(input: PriceInput): PriceResult {
  const qty = input.quantity ?? 1;
  const sum = (parts: Array<[Num, Num]>) => parts.reduce((s, [a, b]) => s.plus(new D(a).times(b)), new D(0));

  const metal = toRupees(sum(input.metals.map((m) => [m.weight, m.rate])).times(qty));
  const grams = sum(input.metals.map((m) => [m.weight, 1]));

  const making =
    input.fixed_making_amount !== undefined
      ? toRupees(input.fixed_making_amount)
      : toRupees(
          new D(metal)
            .times(input.making?.percent ?? 0)
            .div(100)
            .plus(grams.times(input.making?.per_gram ?? 0).times(qty))
            .plus(new D(input.making?.fixed ?? 0).times(qty)),
        );

  const held = input.fixed_stone_amount;
  const diamond = held === undefined ? toRupees(sum((input.diamonds ?? []).map((d) => [d.carats, d.rate])).times(qty)) : 0;
  const stone = toRupees(held ?? input.stone ?? 0);
  const other = toRupees(input.other ?? 0);
  const subtotal = metal + making + diamond + stone + other;

  let discount = 0;
  let discountRuleId: string | null = null;
  for (const rule of input.discounts ?? []) {
    const base = rule.on === 'MAKING' ? making : subtotal;
    const raw =
      rule.method === 'PERCENT'
        ? new D(base).times(rule.value).div(100)
        : new D(rule.value).times(rule.method === 'PER_GRAM' ? grams : 1).times(qty);
    const amount = Math.min(base, toRupees(raw));
    if (amount > discount) {
      discount = amount;
      discountRuleId = rule.rule_id;
    }
  }
  const typed = input.typed_discount;
  const typedAmount =
    typed?.percent !== undefined ? toRupees(new D(subtotal).times(typed.percent).div(100)) : toRupees(typed?.amount ?? 0);
  if (typedAmount > discount || (typedAmount === discount && typedAmount > 0)) {
    discount = typedAmount;
    discountRuleId = null;
  }

  const taxable = Math.max(0, subtotal - discount);
  const gst = toRupees(new D(taxable).times(input.gst_rate).div(100));
  return { metal, making, diamond, stone, other, subtotal, discount, discount_rule_id: discountRuleId, taxable, gst, total: taxable + gst };
}
