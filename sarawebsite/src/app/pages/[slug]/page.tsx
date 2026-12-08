import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { contentPages } from '@/config/site';
import { getPage } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { ContentPageView } from '@/components/common/ContentPage';

/** Any other page created in CMS > Website > Pages, e.g. /pages/shipping-policy. */
export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page) notFound();
  return pageMetadata({ title: page.seoTitle ?? page.title, description: page.seoDescription ?? page.description, path: `/pages/${slug}` });
}

export default async function CmsPageRoute({ params }: Props) {
  const { slug } = await params;
  // About and the policies have their own short addresses.
  if (slug in contentPages) permanentRedirect(`/${slug}`);
  const page = await getPage(slug);
  if (!page) notFound();
  return <ContentPageView page={page} />;
}
