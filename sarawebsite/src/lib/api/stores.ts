import 'server-only';
import { cache } from 'react';
import type { Branch, MetalRate } from '@/types';
import { absoluteMediaUrl, apiGet, asList } from './client';
import { num, slugify, str, titleCase } from '@/lib/utils/format';

type Raw = Record<string, unknown>;

/**
 * Branches: only public contact fields are kept. The backend list also contains staff
 * assignments and counts; those are deliberately dropped here.
 */
function mapBranch(raw: Raw): Branch | null {
  const name = str(raw.name);
  // Staff-only branches (CMS: "Show on website & app" unticked) are never shown to customers.
  if (!name || (raw.status && raw.status !== 'ACTIVE') || raw.show_on_website === false) return null;
  const city = str(raw.city);
  const lat = num(raw.latitude);
  const lng = num(raw.longitude);
  const mapUrl = str(raw.map_url);
  const whatsapp = str(raw.whatsapp)?.replace(/\D/g, '');
  return {
    id: String(raw.id),
    code: str(raw.code) ?? '',
    // A page address set in the CMS wins; otherwise it is built from the name and city.
    slug: str(raw.slug) ?? slugify(city && !name.toLowerCase().includes(city.toLowerCase()) ? `${name} ${city}` : name),
    name,
    address: str(raw.address),
    city,
    phone: str(raw.phone),
    isMain: raw.is_main_hub === true,
    whatsapp: whatsapp && whatsapp.length >= 10 ? whatsapp : undefined,
    email: str(raw.email),
    openingHours: str(raw.opening_hours),
    mapUrl: mapUrl && /^https:\/\//i.test(mapUrl) ? mapUrl : undefined,
    latitude: lat !== undefined && Math.abs(lat) <= 90 ? lat : undefined,
    longitude: lng !== undefined && Math.abs(lng) <= 180 ? lng : undefined,
    image: absoluteMediaUrl(str(raw.image_url)),
    description: str(raw.website_description),
  };
}

export const getBranches = cache(async (): Promise<Branch[]> => {
  const payload = await apiGet('/branches', { tags: ['branches'], revalidate: 3600 });
  const branches = asList(payload)
    .map(mapBranch)
    .filter((b): b is Branch => b !== null);
  // Keep slugs unique even if two branches share a name.
  const seen = new Map<string, number>();
  for (const b of branches) {
    const n = (seen.get(b.slug) ?? 0) + 1;
    seen.set(b.slug, n);
    if (n > 1) b.slug = `${b.slug}-${n}`;
  }
  return branches.sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.name.localeCompare(b.name));
});

export async function getBranchBySlug(slug: string): Promise<Branch | null> {
  const branches = await getBranches();
  return branches.find((b) => b.slug === slug) ?? null;
}

const METAL_ORDER = ['GOLD', 'SILVER', 'PLATINUM'];

/** Active metal rates per gram (stored excluding GST). Diamond rates are not shown publicly. */
export const getMetalRates = cache(async (): Promise<MetalRate[]> => {
  const payload = await apiGet('/rates', { tags: ['rates'], revalidate: 600 });
  return asList(payload)
    .filter((r) => r.is_active !== false && METAL_ORDER.includes(String(r.material).toUpperCase()))
    .map((r) => {
      const unit = String(r.unit ?? 'GM').toUpperCase();
      const rate = num(r.rate) ?? 0;
      const material = String(r.material ?? '').toUpperCase();
      // CMS Live Rates: Gold & Platinum per 10 gm, Silver per kg. A "per GM" value over Rs 25,000 is one of those.
      const tooBigForGram = !unit.includes('10') && !unit.includes('KG') && rate > 25000;
      const perGram =
        unit.includes('10') || (tooBigForGram && material !== 'SILVER')
          ? rate / 10
          : unit.includes('KG') || (tooBigForGram && material === 'SILVER')
            ? rate / 1000
            : rate;
      return {
        metal: titleCase(String(r.material)) ?? 'Gold',
        purity: String(r.purity ?? '').toUpperCase(),
        ratePerGram: Math.round(perGram * 100) / 100,
        // Shown per 10 gm (Gold, Platinum) and per kg (Silver), like the showroom board
        displayRate: material === 'SILVER' ? Math.round(perGram * 1000) : Math.round(perGram * 10),
        displayUnit: (material === 'SILVER' ? 'kg' : '10g') as MetalRate['displayUnit'],
        updatedAt: str(r.effective_from) ?? str(r.created_at),
      };
    })
    .filter((r) => r.ratePerGram > 0)
    .sort(
      (a, b) =>
        METAL_ORDER.indexOf(a.metal.toUpperCase()) - METAL_ORDER.indexOf(b.metal.toUpperCase()) ||
        parseFloat(b.purity) - parseFloat(a.purity),
    );
});
