import { Prisma } from '@prisma/client';
import { toRupees } from './price-kernel';
import type { ProductComponentLike } from './pricing-engine.types';

/** Purity of a product sold at a set price: its metal line's fixed_charge is the price including GST */
export const FIXED_PURITY = 'FIXED';
export const FIXED_PRICE_MISSING = 'The fixed price is not set, so there is no price.';

/** The metal line that makes a product Fixed, if it has one. */
export function fixedLineOf<T extends Pick<ProductComponentLike, 'component_type' | 'purity'>>(components?: T[] | null): T | undefined {
  return components?.find(
    (c) => (c.component_type || '').trim().toUpperCase() === 'METAL' && (c.purity || '').trim().toUpperCase() === FIXED_PURITY,
  );
}

/** The typed price including GST: 0 when it is not set yet, undefined when the product is not Fixed. */
export function fixedPriceOf(components?: ProductComponentLike[] | null): number | undefined {
  const line = fixedLineOf(components);
  return line && Math.max(0, line.fixed_charge ?? 0);
}

/**
 * Splits a price that already includes GST. A discount also includes GST: it comes off what the customer pays.
 * The parts always add up: subtotal - discount + gst = total.
 */
export function splitFixedPrice(price: number, gstRate: number, typed: { percent?: number; amount?: number } = {}) {
  const D = Prisma.Decimal;
  const withoutGst = (value: Prisma.Decimal | number) => toRupees(new D(value).times(100).div(100 + gstRate));
  const wanted =
    typed.percent !== undefined
      ? // Rounded down, so 5% is never more than a 5% limit
        new D(price).times(typed.percent).div(100).toDecimalPlaces(0, D.ROUND_DOWN).toNumber()
      : toRupees(typed.amount ?? 0);
  const discountInclGst = Math.min(price, Math.max(0, wanted));
  const total = new D(price).minus(discountInclGst).toNumber();
  const subtotal = withoutGst(price);
  const taxable = withoutGst(total);
  return {
    subtotal,
    taxable,
    discount: subtotal - taxable,
    gst: new D(total).minus(taxable).toNumber(),
    total,
    /** The discount as staff typed it */
    discount_incl_gst: discountInclGst,
    /** The same share of the price without GST, not rounded: what the cashier limit is checked with */
    typed_discount: price > 0 ? new D(subtotal).times(discountInclGst).div(price).toNumber() : 0,
  };
}

/** The discount to show and price again for a saved bill item: for a Fixed item the amount as typed, GST included. */
export function savedDiscountInput(item: { discount_amount?: number | null; pricing_snapshot?: unknown }): number {
  const typed = (item.pricing_snapshot as { discount_incl_gst?: number } | null | undefined)?.discount_incl_gst;
  return typed ?? item.discount_amount ?? 0;
}
