import type { Facet, FacetValue } from '@/types';
import { isCustomerBranch } from '../../config/branches.ts';
import { titleCase } from '../utils/format.ts';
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

/** "SARA GANDEVIKAR JEWELLERS - SILVER SECTION" -> "Silver Section": every branch name starts with the shop's name. */
function shortBranchName(name: string): string {
  const own = name.split(' - ').at(-1)!.trim();
  return own === own.toUpperCase() ? (titleCase(own) ?? own) : own;
}

/** The branch filter from the server's counts (value = branch code), without staff-only branches; null when none is left. */
export function branchFacet(counts: FacetValue[] | undefined): Facet | null {
  const values = (counts ?? [])
    .filter((b) => isCustomerBranch({ code: b.value }))
    .map((b) => ({ value: b.value.toLowerCase(), label: shortBranchName(b.label), count: b.count }));
  return values.length ? { key: 'branch', label: 'Branch', values } : null;
}
