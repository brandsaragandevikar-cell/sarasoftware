import type { Metadata } from 'next';
import { ContentPageView } from '@/components/common/ContentPage';
import { legacy } from '@/config/legacy';
import { getPage } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { LegacyPage } from './LegacyPage';

// Our Legacy: the designed page (config/legacy.ts). If a page with the address "about" is
// published in CMS > Website > Pages, that text page is shown instead.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPage('about');
  return page && !page.builtIn
    ? pageMetadata({ title: page.seoTitle ?? page.title, description: page.seoDescription ?? page.description, path: '/about' })
    : pageMetadata({ title: legacy.seoTitle, description: legacy.seoDescription, path: '/about' });
}

export default async function AboutPage() {
  const page = await getPage('about');
  return page && !page.builtIn ? <ContentPageView page={page} /> : <LegacyPage />;
}
