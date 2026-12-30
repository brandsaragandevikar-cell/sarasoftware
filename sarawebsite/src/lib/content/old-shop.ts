import { OLD_PRODUCTS, OLD_PRODUCT_NAMES } from '../../config/old-products.ts';
import { OLD_CATEGORIES, OLD_CATEGORY_NAMES, OLD_INFORMATION, OLD_PAGES, OLD_ROUTES } from '../../config/old-website.ts';

/** `code`: item code of a product; ask first if it is here. `known`: the address was on the old website, so the forward may be permanent. */
export type OldAddress = { to: string; code?: string; known: boolean };

const ALL = '/search';
const products = new Map(
  Object.entries(OLD_PRODUCTS).flatMap(([to, list]) =>
    list.trim().split(/\s+/).map((item): [string, OldAddress] => {
      const [number, code] = item.split(':');
      return [number, { to, ...(code ? { code } : {}), known: true }];
    }),
  ),
);
const categories = new Map(Object.entries(OLD_CATEGORIES).flatMap(([to, numbers]) => numbers.map((n): [string, string] => [String(n), to])));
const productNames = new Map(Object.entries(OLD_PRODUCT_NAMES));
const names = new Map([
  ...Object.entries(OLD_PAGES),
  ...Object.entries(OLD_CATEGORY_NAMES).map(([name, number]): [string, string] => [name, categories.get(String(number)) ?? ALL]),
]);
const information = new Map(Object.entries(OLD_INFORMATION));
const routes = new Map(Object.entries(OLD_ROUTES));

const page = (to: string | undefined, other: string): OldAddress => (to ? { to, known: true } : { to: other, known: false });

/** Reads an address of the old website that is not the blog. Null: a page that nobody needs any more (sample brands of the shop software). */
export function oldShopAddress(pathname: string, query: URLSearchParams): OldAddress | null {
  const parts = pathname.split('/').filter(Boolean).map(readable);
  return parts[0] === 'index.php' ? byRoute(query) : byName(parts, query);
}

function byRoute(query: URLSearchParams): OldAddress | null {
  const route = query.get('route') || 'common/home';
  if (route === 'product/product') return products.get(query.get('product_id') ?? '') ?? page(undefined, ALL);
  // "246_249" is category 249 inside category 246
  if (route === 'product/category') return page(categories.get(query.get('path')?.split('_').pop() ?? ''), ALL);
  if (route === 'product/search') {
    const words = query.get('search') || query.get('tag');
    return page(words ? `${ALL}?q=${encodeURIComponent(words)}` : ALL, ALL);
  }
  if (route.startsWith('product/manufacturer')) return null;
  if (route.startsWith('information/information')) return page(information.get(query.get('information_id') ?? ''), '/');
  return page(routes.get(route), '/');
}

function byName(parts: string[], query: URLSearchParams): OldAddress {
  const last = parts.at(-1) ?? '';
  const id = query.get('product_id');
  const product = products.get(id ?? productNames.get(last) ?? '');
  if (product) return product;
  const to = parts.map((p) => names.get(p)).filter(Boolean).pop() ?? ALL;
  return { to, known: !id && names.has(last) };
}

function readable(part: string): string {
  try {
    return decodeURIComponent(part).toLowerCase();
  } catch {
    return '';
  }
}

const plain = (code: string) => code.toUpperCase().replace(/[^A-Z0-9&.]+/g, '-').replace(/^-|-$/g, '');

/** The same item code, also when it is written with another separator: "GP18/16", "GP18_16", "GP18-16" */
export const sameCode = (a: string, b: string) => plain(a) !== '' && plain(a) === plain(b);
