/**
 * CMS categories that the website shows as ONE category with one page.
 * Products stay in their own CMS category; the website page lists all of them together.
 * Plain data and functions only: also imported by next.config.ts (redirects) and the tests.
 */
type MergedCategory = { slug: string; name: string; sources: readonly string[] };

const MERGED_CATEGORIES: readonly MergedCategory[] = [
  { slug: 'murtis-frames', name: 'Murtis & Frames', sources: ['murti', 'frames'] },
  // "Manglasutra" is a misspelt duplicate in the CMS that still holds products.
  { slug: 'mangalsutra', name: 'Mangalsutras', sources: ['mangalsutra', 'manglasutra'] },
];

type MergeableCategory = {
  id: string;
  parentId?: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  productCount?: number;
  sourceIds?: string[];
};

/** The merged category that a slug belongs to (its own slug or one of its sources). */
export function findMergedCategory(slug: string): MergedCategory | undefined {
  return MERGED_CATEGORIES.find((m) => m.slug === slug || m.sources.includes(slug));
}

/** Name and slug to link to: the merged category for merged ones, otherwise unchanged. */
export function canonicalCategory(category: { name: string; slug: string }): { name: string; slug: string } {
  const merged = findMergedCategory(category.slug);
  return merged ? { name: merged.name, slug: merged.slug } : category;
}

/** Replaces merged source categories with one entry, at the position of the first source. */
export function mergeCategories<T extends MergeableCategory>(categories: T[]): T[] {
  const mergedId = new Map<string, string>();
  const result: T[] = [];

  for (const category of categories) {
    const merged = findMergedCategory(category.slug);
    if (!merged) {
      result.push(category);
      continue;
    }
    if (mergedId.has(category.id)) continue;
    const slugs = [...new Set([merged.slug, ...merged.sources])];
    const parts = slugs.flatMap((slug) => categories.filter((c) => c.slug === slug));
    parts.forEach((p) => mergedId.set(p.id, parts[0].id));
    result.push({
      ...parts[0],
      name: merged.name,
      slug: merged.slug,
      description: parts.find((p) => p.description)?.description,
      image: parts.find((p) => p.image)?.image,
      productCount: parts.reduce((sum, p) => sum + (p.productCount ?? 0), 0),
      sourceIds: parts.map((p) => p.id),
    });
  }

  return result.map((c) => {
    const parentId = c.parentId && mergedId.get(c.parentId);
    return parentId && parentId !== c.parentId ? { ...c, parentId } : c;
  });
}

/** Old category pages forward to the merged page (bookmarks, search engines). */
export function mergedCategoryRedirects() {
  return MERGED_CATEGORIES.flatMap((m) =>
    m.sources
      .filter((source) => source !== m.slug)
      .map((source) => ({ source: `/category/${source}`, destination: `/category/${m.slug}`, permanent: true })),
  );
}
