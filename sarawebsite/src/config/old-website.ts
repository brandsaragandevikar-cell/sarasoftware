/**
 * Categories and pages of the old website (saragandevikaronline.com) and where they are here. Products: old-products.ts.
 * To send an old address somewhere else, move its number or name. Why each one goes where it goes: docs/13-old-addresses.
 * Plain data without imports: also read by next.config.ts and the tests.
 */

/** Page here, then the numbers that the category had there (gold, diamond, silver, platinum and Delica each had their own) */
export const OLD_CATEGORIES: Record<string, number[]> = {
  '/category/accessories': [335, 336],
  '/category/bajubandh': [273, 289],
  '/category/bandi': [348],
  '/category/bangles': [248, 249, 250, 316, 378],
  '/category/bracelets': [263],
  '/category/chain': [251, 252, 318, 373, 394],
  '/category/chudi-bangles': [270, 286],
  '/category/copper-kadli': [274, 290],
  '/category/earrings': [255, 261, 277, 319, 367, 368],
  '/category/juda': [346],
  '/category/kada': [279, 322, 337, 377, 383],
  '/category/kanser': [271, 287],
  '/category/lucky': [259, 293, 303, 326, 375, 395],
  '/category/maang-tikka': [267, 283],
  '/category/mangalsutra': [265, 281, 324, 359, 369],
  '/category/mangalsutra-pendant': [358, 365],
  '/category/mini-set': [276, 292, 380],
  '/category/mini-set-earring': [381],
  '/category/murtis-frames': [320, 321, 329, 330],
  '/category/nathni': [272, 288, 341, 342],
  '/category/nazariya': [343, 344],
  '/category/necklace': [257, 262, 278, 387, 390],
  '/category/necklace-earring': [308, 388, 391],
  '/category/necklace-set': [332, 333],
  '/category/nose-pin': [398],
  '/category/payal': [347, 372, 386],
  '/category/pendant': [260, 264, 309, 331, 376],
  '/category/pendant-set': [269, 315, 317, 379],
  '/category/pocha': [360],
  '/category/rings': [254, 266, 282, 334, 364, 396],
  '/category/shangar': [399],
  '/category/thushi': [275, 291],
  '/category/watch': [268, 284, 325, 366],
  '/search?metal=gold': [246, 304],
  '/search?metal=diamond': [247, 305],
  '/search?metal=silver': [314, 362, 397],
  '/search?metal=platinum': [393],
  // All jewellery, Delica, Rakhi, and the collections: antique, fancy, fusion, office, festive, party, wedding, festivals, Valentine
  '/search': [339, 361, 384, 306, 294, 295, 296, 297, 298, 299, 300, 301, 302, 345, 389, 392],
};

/** Categories that had a name in their address (small letters) */
export const OLD_CATEGORY_NAMES: Record<string, number> = {
  antique_collection: 306, bajubandh: 289, bangle: 248, chain: 251, chudi_bangles: 286, copper_kadli: 290, diamond_collection: 305,
  earring: 277, fancy_collection: 294, kada: 279, kanser: 287, lucky: 293, 'mangalsutra-16': 281, nath: 288, nathni: 342, navratri: 345,
  necklace: 278, pendant: 309, ring: 282, set: 292, thushi: 291, tika: 283, watch: 284,
  delica: 361, delica_anklet: 372, delica_bangles: 378, delica_chain: 373, delica_earrings: 367, delica_kada: 377, delica_lucky: 375,
  delica_mangalsutra: 369, delica_mangalsutra_earrings: 368, delica_mangalsutra_pendant: 365, 'delica-mini-set': 380,
  'delica mini set earring': 381, 'delica-pendant-set': 379, delica_rings: 364, delica_watch: 366,
};

/** Other pages that had a name. "/terms" is missing on purpose: it has the same address here. */
export const OLD_PAGES: Record<string, string> = {
  about_us: '/about',
  cancellation_policy: '/exchange-policy',
  'customer-support': '/contact',
  delivery: '/exchange-policy',
  privacy: '/privacy-policy',
  'shop-all': '/search',
  'suvarn-vruddhi-yojna': '/schemes/suvarna-vruddhi',
};

/** /index.php?route=information/information&information_id=... */
export const OLD_INFORMATION: Record<string, string> = {
  '3': '/privacy-policy', '4': '/about', '5': '/terms', '6': '/exchange-policy', '7': '/faq', '9': '/exchange-policy',
};

/** /index.php?route=... without a number */
export const OLD_ROUTES: Record<string, string> = {
  'common/home': '/',
  'information/contact': '/contact',
  'information/sitemap': '/',
  'product/catalog': '/search',
  'product/special': '/search',
  'product/harvesting': '/schemes/suvarna-vruddhi',
  'account/wishlist': '/wishlist',
  'extension/feed/google_sitemap': '/sitemap.xml',
};

/** The old addresses have no page here: app/old-website/route.ts answers for them. Used by next.config.ts. */
export function oldNameRewrites() {
  const names = [...Object.keys(OLD_CATEGORY_NAMES), ...Object.keys(OLD_PAGES)].filter((n) => !n.includes(' '));
  return [
    { source: `/:name(${names.join('|')}|22k-[^/]+)/:rest*`, destination: '/old-website' },
    { source: '/index.php', destination: '/old-website' },
  ];
}
