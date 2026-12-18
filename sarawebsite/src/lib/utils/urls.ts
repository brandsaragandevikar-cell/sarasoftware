/**
 * Product web addresses. Some imported products have "&" or "/" in their slug ("bangles-GBG-8829&GBG-8830",
 * "dimond-ring-GDR/719"), so a slug must be encoded in every link and decoded again by the page.
 */
export const productHref = (slug: string) => `/product/${encodeURIComponent(slug)}`;

/** The slug from a [slug] route parameter: Next.js passes "&" and "/" still encoded. */
export function decodeSlug(param: string): string {
  try {
    return decodeURIComponent(param);
  } catch {
    return param; // a stray "%" typed by hand
  }
}
