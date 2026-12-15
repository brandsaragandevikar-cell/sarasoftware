import type { NavCategory } from './nav';

export type MegaMenuGroup = { title: string; image: string; items: NavCategory[] };

type GroupConfig = { title: string; image: string; slugs: readonly string[] };

const OTHER = 'Other Jewellery';
const icon = (name: string) => `/images/megamenu/${name}.webp`;

/** Jewellery mega menu: 4 columns, each with its groups. Categories are listed by CMS slug, in display order. */
const COLUMNS: readonly (readonly GroupConfig[])[] = [
  [
    { title: 'Bangles & Bracelets', image: icon('bangles'), slugs: ['bangles', 'chudi-bangles', 'bracelets', 'kada', 'kanser', 'copper-kadli'] },
    { title: 'Rings & More', image: icon('rings'), slugs: ['rings', 'nose-pin', 'nathni', 'nazariya'] },
  ],
  [
    { title: 'Necklace Collection', image: icon('necklace'), slugs: ['necklace', 'necklace-earring', 'necklace-set', 'pendant-set', 'pendant'] },
    { title: 'Mangalsutra', image: icon('mangalsutra'), slugs: ['mangalsutra', 'mangalsutra-pendant'] },
  ],
  [
    { title: 'Earrings & Sets', image: icon('earrings'), slugs: ['earrings', 'mini-set', 'mini-set-earring', 'jhumka'] },
    { title: 'Traditional', image: icon('traditional'), slugs: ['maang-tikka', 'tikka', 'thushi', 'pocha', 'shangar'] },
  ],
  [
    { title: OTHER, image: icon('other'), slugs: ['bajubandh', 'chain', 'broaches', 'lucky', 'payal', 'juda', 'bandi'] },
    { title: 'Spiritual & Essentials', image: icon('spiritual'), slugs: ['murtis-frames', 'accessories', 'watch'] },
  ],
];

/** Categories left out of the mega menu on purpose (their pages still work). */
const HIDDEN = ['925-silver-jodvi', 'coins-bullion'];

/** Menu labels that differ from the CMS name. */
const LABELS: Record<string, string> = { chain: 'Chains', 'necklace-earring': 'Necklace & Earrings' };

/** "ring" and "rings" count as the same slug. */
const key = (slug: string) => slug.toLowerCase().replace(/s$/, '');

/**
 * Sorts the live CMS categories into the menu groups. Categories missing from the CMS are left out;
 * new ones that no group knows go to "Other Jewellery", so nothing added in the CMS gets lost.
 */
export function buildMegaMenu(categories: NavCategory[]): MegaMenuGroup[][] {
  const bySlug = new Map(categories.map((c) => [key(c.slug), c]));
  const known = new Set([...COLUMNS.flat().flatMap((g) => g.slugs), ...HIDDEN].map(key));
  const extra = categories.filter((c) => !known.has(key(c.slug)));

  return COLUMNS.map((groups) =>
    groups
      .map(({ title, image, slugs }) => {
        const items = slugs.flatMap((slug) => {
          const category = bySlug.get(key(slug));
          return category ? [{ ...category, name: LABELS[slug] ?? category.name }] : [];
        });
        return { title, image, items: title === OTHER ? [...items, ...extra] : items };
      })
      .filter((g) => g.items.length > 0),
  ).filter((groups) => groups.length > 0);
}

/** The same groups for the mobile menu, in reading order: the top group of every column, then the second ones. */
export function buildMobileMenu(categories: NavCategory[]): MegaMenuGroup[] {
  const byTitle = new Map(buildMegaMenu(categories).flat().map((g) => [g.title, g]));
  const rows = Math.max(...COLUMNS.map((c) => c.length));
  return Array.from({ length: rows }, (_, row) => COLUMNS.map((c) => c[row]?.title))
    .flat()
    .flatMap((title) => byTitle.get(title ?? '') ?? []);
}
