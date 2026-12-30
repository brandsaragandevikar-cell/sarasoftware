import type { Metadata } from 'next';
import { site } from '@/config/site';
import { pageTitle } from '@/lib/content/blog-seo';
import { absoluteUrl } from './jsonld';

/** Builds page metadata with canonical URL, Open Graph and Twitter tags. */
export function pageMetadata({
  title,
  description,
  path,
  image,
  noIndex,
}: {
  title: string;
  description?: string;
  path: string;
  image?: string;
  noIndex?: boolean;
}): Metadata {
  const desc = (description ?? site.description).slice(0, 300);
  const img = image ?? '/images/og-default.jpg';
  return {
    title,
    description: desc,
    alternates: { canonical: path },
    openGraph: {
      title: `${title} | ${site.name}`,
      description: desc,
      url: absoluteUrl(path),
      siteName: site.name,
      locale: site.locale,
      type: 'website',
      images: [{ url: img, alt: title }],
    },
    twitter: { card: 'summary_large_image', title: `${title} | ${site.name}`, description: desc, images: [img] },
    ...(noIndex ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Like pageMetadata, for the blog: with the RSS feed, and without the shop's name twice in a title. */
export function blogMetadata(page: Parameters<typeof pageMetadata>[0]): Metadata {
  const meta = pageMetadata(page);
  const title = pageTitle(page.title);
  const shared = typeof title === 'string' ? {} : { title: title.absolute };
  return {
    ...meta,
    title,
    alternates: { ...meta.alternates, types: { 'application/rss+xml': [{ url: '/blog/feed.xml', title: `${site.name}: Blog` }] } },
    openGraph: { ...meta.openGraph, ...shared },
    twitter: { ...meta.twitter, ...shared },
  };
}
