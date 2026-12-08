/** Navigation data built on the server (from the backend API) and passed to client menus. */
export type NavCategory = { name: string; slug: string; image?: string; children?: { name: string; slug: string }[] };
export type NavData = {
  /** Main categories, each with its sub-categories (CMS > Categories > Parent Category). */
  categories: NavCategory[];
  hasBlog?: boolean;
  hasGallery?: boolean;
  collections: { name: string; slug: string }[];
  branches: { name: string; slug: string }[];
  goldRate22k?: number;
};

export const metalLinks = [
  { name: 'Gold Jewellery', href: '/search?metal=gold' },
  { name: 'Diamond Jewellery', href: '/search?q=diamond' },
  { name: 'Silver Jewellery', href: '/search?metal=silver' },
  { name: 'Platinum Jewellery', href: '/search?metal=platinum' },
];

/** Builds the main-category list with sub-categories nested under their parent. */
export function buildCategoryTree(
  categories: { id: string; parentId?: string; name: string; slug: string; image?: string }[],
): NavCategory[] {
  const ids = new Set(categories.map((c) => c.id));
  const top = categories.filter((c) => !c.parentId || !ids.has(c.parentId));
  return top.map((c) => {
    const children = categories.filter((x) => x.parentId === c.id).map((x) => ({ name: x.name, slug: x.slug }));
    return { name: c.name, slug: c.slug, image: c.image, ...(children.length ? { children } : {}) };
  });
}

/** Blog and Gallery appear in the menus only once the CMS has content for them. */
export function contentLinks(nav: Pick<NavData, 'hasBlog' | 'hasGallery'>) {
  return [
    ...(nav.hasBlog ? [{ name: 'Blog', href: '/blog' }] : []),
    ...(nav.hasGallery ? [{ name: 'Gallery', href: '/gallery' }] : []),
  ];
}

export const moreLinks = [
  { name: 'About Us', href: '/about' },
  { name: 'Custom Jewellery', href: '/custom-jewellery' },
  { name: 'Gold Rate Today', href: '/gold-rate-today' },
  { name: 'FAQs', href: '/faq' },
  { name: 'Contact Us', href: '/contact' },
];
