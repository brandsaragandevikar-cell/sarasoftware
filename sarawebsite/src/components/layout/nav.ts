/** Navigation data built on the server (from the backend API) and passed to client menus. */
export type NavCategory = { name: string; slug: string; image?: string; children?: { name: string; slug: string }[] };
export type NavData = {
  /** Main categories, each with its sub-categories (CMS > Categories > Parent Category). */
  categories: NavCategory[];
  hasBlog?: boolean;
  hasGallery?: boolean;
  collections: { name: string; slug: string }[];
  branches: { name: string; slug: string }[];
};

export const metalLinks = [
  { name: 'Gold Jewellery', href: '/search?metal=gold' },
  { name: 'Diamond Jewellery', href: '/search?metal=diamond' },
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

/** The about page, shown in the main navigation after Offers & Schemes. */
export const legacyLink = { name: 'Our Legacy', href: '/about' };

/** Links on the right of the thin bar above the header (desktop and tablet). */
export const quickLinks = [
  { name: 'Blog', href: '/blog' },
  { name: 'Our Stores', href: '/stores' },
  { name: 'Contact Us', href: '/contact' },
  { name: 'FAQs', href: '/faq' },
  { name: 'Gold Rate', href: '/gold-rate-today' },
];

/** Remaining phone-menu links (Our Legacy and Our Stores have their own place in that menu). */
export const moreLinks = [
  { name: 'Custom Jewellery', href: '/custom-jewellery' },
  { name: 'Contact Us', href: '/contact' },
  { name: 'FAQs', href: '/faq' },
  { name: 'Gold Rate', href: '/gold-rate-today' },
];

/** Policy pages: footer, and the side panel on the policy pages themselves. */
export const policyLinks = [
  { name: 'Terms & Conditions', href: '/terms' },
  { name: 'Privacy Policy', href: '/privacy-policy' },
  { name: 'Exchange, Refund & Shipping Policy', href: '/exchange-policy' },
  { name: 'Cookies', href: '/cookies' },
];
