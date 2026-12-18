import { site } from '@/config/site';
import { productHref } from '@/lib/utils/urls';
import type { Branch, Faq } from '@/lib/seo/types';
import type { ProductDetail } from '@/types';

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://sara-website-nns2.onrender.com').replace(/\/+$/, '');
}

export function absoluteUrl(path = '/'): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${siteUrl()}${path.startsWith('/') ? '' : '/'}${path}`;
}

type ContactSettings = { contact: { phoneTel: string; email: string }; social: Record<string, string> };

function sameAs(social: Record<string, string>): string[] {
  return Object.values(social).filter(Boolean);
}

/** Pass the CMS settings so structured data matches the contact details shown on the page. */
export function organizationJsonLd(settings: ContactSettings = site) {
  const links = sameAs(settings.social);
  return {
    '@context': 'https://schema.org',
    '@type': 'JewelryStore',
    '@id': `${siteUrl()}/#organization`,
    name: site.name,
    legalName: site.legalName,
    url: siteUrl(),
    logo: absoluteUrl(site.logo.full),
    image: absoluteUrl('/images/og-default.jpg'),
    description: site.description,
    foundingDate: String(site.foundingYear),
    telephone: settings.contact.phoneTel,
    email: settings.contact.email,
    address: { '@type': 'PostalAddress', addressLocality: site.city, addressRegion: site.region, addressCountry: site.country },
    ...(links.length ? { sameAs: links } : {}),
  };
}

export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.name,
    url: siteUrl(),
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl()}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function breadcrumbJsonLd(items: { name: string; href?: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      ...(c.href ? { item: absoluteUrl(c.href) } : {}),
    })),
  };
}

export function branchJsonLd(branch: Branch) {
  return {
    '@context': 'https://schema.org',
    '@type': 'JewelryStore',
    '@id': `${siteUrl()}/stores/${branch.slug}#store`,
    name: `${site.name} - ${branch.name}`,
    url: absoluteUrl(`/stores/${branch.slug}`),
    image: branch.image ?? absoluteUrl('/images/og-default.jpg'),
    telephone: branch.phone ? `+91${branch.phone.replace(/\D/g, '').slice(-10)}` : site.contact.phoneTel,
    ...(branch.email ? { email: branch.email } : {}),
    ...(branch.description ? { description: branch.description } : {}),
    ...(branch.mapUrl ? { hasMap: branch.mapUrl } : {}),
    ...(branch.latitude !== undefined && branch.longitude !== undefined
      ? { geo: { '@type': 'GeoCoordinates', latitude: branch.latitude, longitude: branch.longitude } }
      : {}),
    parentOrganization: { '@id': `${siteUrl()}/#organization` },
    address: {
      '@type': 'PostalAddress',
      ...(branch.address ? { streetAddress: branch.address } : {}),
      addressLocality: branch.city ?? site.city,
      addressRegion: site.region,
      addressCountry: site.country,
    },
  };
}

/** Product schema without an Offer (prices are not published on the website). */
export function productJsonLd(product: ProductDetail) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku || undefined,
    url: absoluteUrl(productHref(product.slug)),
    image: product.images.map((i) => i.url).slice(0, 6),
    description: product.shortDescription ?? product.description ?? `${product.name} from ${site.name}`,
    brand: { '@type': 'Brand', name: site.shortName },
    ...(product.category ? { category: product.category.name } : {}),
    ...(product.metal ? { material: [product.purity, product.metal].filter(Boolean).join(' ') } : {}),
  };
}

export function faqJsonLd(faqs: Faq[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}
