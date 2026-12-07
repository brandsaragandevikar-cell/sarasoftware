import 'server-only';
import { cache } from 'react';
import type { Branch, MetalRate } from '@/types';
import { apiGet, asList } from './client';
import { num, slugify, str, titleCase } from '@/lib/utils/format';

type Raw = Record<string, unknown>;

/**
 * Branches: only public contact fields are kept. The backend list also contains staff
 * assignments and counts; those are deliberately dropped here.
 */
function mapBranch(raw: Raw): Branch | null {
  const name = str(raw.name);
  if (!name || (raw.status && raw.status !== 'ACTIVE')) return null;
  const city = str(raw.city);
  return {
    id: String(raw.id),
    code: str(raw.code) ?? '',
    slug: slugify(city && !name.toLowerCase().includes(city.toLowerCase()) ? `${name} ${city}` : name),
    name,
    address: str(raw.address),
    city,
    phone: str(raw.phone),
    isMain: raw.is_main_hub === true,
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
      const perGram = unit.includes('10') ? rate / 10 : unit.includes('KG') ? rate / 1000 : rate;
      return {
        metal: titleCase(String(r.material)) ?? 'Gold',
        purity: String(r.purity ?? '').toUpperCase(),
        ratePerGram: Math.round(perGram * 100) / 100,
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
