import type { Metadata } from 'next';
import { site } from '@/config/site';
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
