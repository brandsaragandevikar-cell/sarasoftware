import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getBlogCategories, getBlogPosts } from '@/lib/api/website';
import { blogListJsonLd } from '@/lib/content/blog-seo';
import { siteUrl } from '@/lib/seo/jsonld';
import { blogMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { JsonLd } from '@/components/common/JsonLd';
import { Pagination } from '@/components/common/Pagination';
import { BlogCards, BlogCategoryLinks } from '@/components/blog/BlogList';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

async function load({ params, searchParams }: Props) {
  const [{ slug }, { page }, categories] = await Promise.all([params, searchParams, getBlogCategories()]);
  const current = Math.max(1, Math.floor(Number(page)) || 1);
  const category = categories.find((c) => c.slug === slug);
  return { category, categories, current, href: (n: number) => `/blog/category/${slug}${n > 1 ? `?page=${n}` : ''}` };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { category, current, href } = await load(props);
  if (!category) notFound();
  return blogMetadata({
    title: `${category.name}: Blog${current > 1 ? `, page ${current}` : ''}`,
    description: category.description ?? `Articles about ${category.name} from SARA Gandevikar Jewellers, Vadodara.`,
    path: href(current),
  });
}

export default async function BlogCategoryPage(props: Props) {
  const { category, categories, current, href } = await load(props);
  if (!category) notFound();
  const result = await getBlogPosts(current, undefined, category.slug);
  if (result.items.length === 0) notFound();

  return (
    <>
      <JsonLd data={blogListJsonLd({ url: siteUrl(), path: href(current), name: category.name, posts: result.items })} />
      <PageHeader title={category.name} description={category.description} crumbs={[{ name: 'Blog', href: '/blog' }, { name: category.name }]} />
      <Container className="section-y">
        <BlogCategoryLinks categories={categories} current={category.slug} pages={result} />
        <BlogCards posts={result.items} />
        <Pagination pages={result} noun="article" href={href} />
      </Container>
    </>
  );
}
