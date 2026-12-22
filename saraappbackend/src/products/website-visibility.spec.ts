import { describe, expect, it } from 'vitest';
import { isShownOnWebsite, websiteProductWhere } from './website-visibility';

const base = { on_website_app: true, has_photo: true, sold_out_display: null, tagged: true, in_stock: true } as const;

describe('isShownOnWebsite', () => {
  it('never shows a product the admin has not listed on the website', () => {
    expect(isShownOnWebsite({ ...base, on_website_app: false }, 'SHOW_UNAVAILABLE')).toBe(false);
    expect(isShownOnWebsite({ ...base, on_website_app: false, tagged: false }, 'SHOW_UNAVAILABLE')).toBe(false);
  });

  it('never shows a product without a photo, even when the admin listed it', () => {
    expect(isShownOnWebsite({ ...base, has_photo: false }, 'SHOW_UNAVAILABLE')).toBe(false);
    expect(isShownOnWebsite({ ...base, has_photo: false, tagged: false }, 'SHOW_UNAVAILABLE')).toBe(false);
  });

  it('shows an ordinary catalogue item (no tagged piece) as before, whatever its sold-out rule', () => {
    expect(isShownOnWebsite({ ...base, tagged: false, in_stock: false, sold_out_display: 'HIDE' }, 'HIDE')).toBe(true);
  });

  it('shows a tagged product that has a piece at a showroom counter', () => {
    expect(isShownOnWebsite({ ...base, in_stock: true, sold_out_display: 'HIDE' }, 'HIDE')).toBe(true);
  });

  it('follows the website-wide rule for sold-out tagged products without their own rule', () => {
    const soldOut = { ...base, in_stock: false, sold_out_display: null };
    expect(isShownOnWebsite(soldOut, 'SHOW_UNAVAILABLE')).toBe(true);
    expect(isShownOnWebsite(soldOut, 'HIDE')).toBe(false);
  });

  it('lets a product own rule override the website-wide rule', () => {
    expect(isShownOnWebsite({ ...base, in_stock: false, sold_out_display: 'HIDE' }, 'SHOW_UNAVAILABLE')).toBe(false);
    expect(isShownOnWebsite({ ...base, in_stock: false, sold_out_display: 'SHOW_UNAVAILABLE' }, 'HIDE')).toBe(true);
  });
});

describe('websiteProductWhere', () => {
  const orOf = (where: ReturnType<typeof websiteProductWhere>) => where.OR as Array<Record<string, unknown>>;

  it('always requires an active, listed, non-deleted product', () => {
    const where = websiteProductWhere('HIDE');
    expect(where).toMatchObject({ status: 'ACTIVE', is_deleted: false, on_website_app: true });
  });

  it('requires at least one photo', () => {
    expect(websiteProductWhere('SHOW_UNAVAILABLE')).toMatchObject({ images: { some: {} } });
  });

  it('adds the sold-out product rule for the website-wide SHOW choice', () => {
    expect(orOf(websiteProductWhere('SHOW_UNAVAILABLE'))).toContainEqual({ sold_out_display: null });
    expect(orOf(websiteProductWhere('HIDE'))).not.toContainEqual({ sold_out_display: null });
  });
});
