import { PieceStatus, Prisma, SoldOutDisplay, Status } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * Which products the customer website and mobile app show.
 *
 * - Only products the admin turned on (`on_website_app`) are shown at all.
 * - A product without a website photo is not shown. It appears by itself as soon as one is added.
 *   Photos for the CMS only (`system_photos`) do not count.
 * - A product with no tagged piece (ordinary catalogue item) is always shown, as before.
 * - A tagged product with a piece at a showroom counter is shown (available).
 * - A tagged product with no piece left at any counter is sold out. Then its own rule
 *   (`sold_out_display`) decides, or the website-wide rule when it has none:
 *   SHOW_UNAVAILABLE shows it with an "unavailable" label, HIDE removes it from both platforms.
 *
 * Billing screens are not affected: they do not read this file.
 */

export interface WebsiteVisibilityInput {
  on_website_app: boolean;
  has_photo: boolean;
  sold_out_display: SoldOutDisplay | null;
  /** True when the product has at least one tagged piece (barcode). */
  tagged: boolean;
  /** True when a tagged product has a piece at a showroom counter, not sold. */
  in_stock: boolean;
}

/** Decision for one product. Pure, so it can be tested without a database. */
export function isShownOnWebsite(p: WebsiteVisibilityInput, websiteWide: SoldOutDisplay): boolean {
  if (!p.on_website_app || !p.has_photo) return false;
  if (!p.tagged || p.in_stock) return true;
  return (p.sold_out_display ?? websiteWide) === SoldOutDisplay.SHOW_UNAVAILABLE;
}

const CACHE_MS = 10_000;
let cached: { value: SoldOutDisplay; at: number } | null = null;

/** The website-wide sold-out rule. Cached for a few seconds so each list does not re-read it. */
export async function websiteWideSoldOutDisplay(prisma: PrismaService): Promise<SoldOutDisplay> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const row = await prisma.websiteSettings.findUnique({ where: { id: 'default' } });
  const value = row?.sold_out_display ?? SoldOutDisplay.SHOW_UNAVAILABLE;
  cached = { value, at: Date.now() };
  return value;
}

/** Drops the cached website-wide rule, used right after an admin changes it. */
export function clearWebsiteVisibilityCache(): void {
  cached = null;
}

/** Prisma filter for every product the customer website and app may list. */
export function websiteProductWhere(websiteWide: SoldOutDisplay): Prisma.ProductWhereInput {
  const soldOutShown: Prisma.ProductWhereInput[] = [{ sold_out_display: SoldOutDisplay.SHOW_UNAVAILABLE }];
  if (websiteWide === SoldOutDisplay.SHOW_UNAVAILABLE) soldOutShown.push({ sold_out_display: null });
  return {
    status: Status.ACTIVE,
    is_deleted: false,
    on_website_app: true,
    images: { some: {} },
    OR: [
      { jewelleryPieces: { none: { barcode: { not: null } } } },
      { jewelleryPieces: { some: { barcode: { not: null }, current_status: PieceStatus.COUNTER_AVAILABLE } } },
      ...soldOutShown,
    ],
  };
}

/** Same filter, reading the website-wide rule from the database. */
export async function websiteProductWhereNow(prisma: PrismaService): Promise<Prisma.ProductWhereInput> {
  return websiteProductWhere(await websiteWideSoldOutDisplay(prisma));
}
