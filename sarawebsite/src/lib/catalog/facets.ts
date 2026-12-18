import type { Facet, FacetValue } from '@/types';
import { canonicalCategory } from './merged-categories.ts';

/** Shows CMS categories that the website merges ("murti" and "frames") as one filter value with one count. */
export function mergeCategoryFacet(facets: Facet[]): Facet[] {
  return facets.map((facet) => {
    if (facet.key !== 'category') return facet;
    const bySlug = new Map<string, FacetValue>();
    for (const v of facet.values) {
      const { slug, name } = canonicalCategory({ slug: v.value, name: v.label });
      const existing = bySlug.get(slug);
      if (existing) existing.count += v.count;
      else bySlug.set(slug, { value: slug, label: name, count: v.count });
    }
    return { ...facet, values: [...bySlug.values()] };
  });
}
