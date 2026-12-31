import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookOpen } from 'lucide-react';
import { site } from '@/config/site';
import { getBlogCategories, getBlogPosts } from '@/lib/api/website';
import { blogListJsonLd } from '@/lib/content/blog-seo';
import { siteUrl } from '@/lib/seo/jsonld';
import { blogMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { ButtonLink, EmptyState } from '@/components/ui';
import { JsonLd } from '@/components/common/JsonLd';
import { Pagination } from '@/components/common/Pagination';
import { BlogCards, BlogCategoryLinks } from '@/components/blog/BlogList';

export const revalidate = 300;

type Props = { searchParams: Promise<{ page?: string; tag?: string }> };

const pageNumber = (page?: string) => Math.max(1, Math.floor(Number(page)) || 1);

export async function generateMetadata({ searchParams }: Props) {
  const { page, tag } = await searchParams;
  const n = pageNumber(page);
  return blogMetadata({
    title: `${tag ? `Jewellery Blog: ${tag}` : 'Jewellery Blog'}${n > 1 ? `, page ${n}` : ''}`,
    description: 'Jewellery care tips, buying guides, bridal trends and stories from SARA Gandevikar Jewellers, Vadodara.',
    path: n > 1 ? `/blog?page=${n}` : '/blog',
    noIndex: Boolean(tag),
  });
}

export default async function BlogPage({ searchParams }: Props) {
  const { page, tag } = await searchParams;
  const current = pageNumber(page);
  const [result, categories] = await Promise.all([getBlogPosts(current, tag?.slice(0, 40)), getBlogCategories()]);
  if (current > 1 && result.items.length === 0) notFound();
  const href = (n: number) => `/blog?${new URLSearchParams({ ...(tag ? { tag } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`.replace(/\?$/, '');

  return (
    <>
      {result.items.length > 0 && !tag && (
        <JsonLd data={blogListJsonLd({ url: siteUrl(), path: href(current), name: `${site.name}: Blog`, posts: result.items })} />
      )}
      <PageHeader title="Jewellery Blog" description="Care tips, buying guides and stories from our showrooms." crumbs={[{ name: 'Blog' }]} />
      <Container className="section-y">
        {tag && (
          <p className="mb-6 text-sm text-ink-soft">
            Showing articles tagged <strong>{tag}</strong> ·{' '}
            <Link href="/blog" className="text-primary hover:underline">
              Show all
            </Link>
          </p>
        )}
        {result.items.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-10 w-10" aria-hidden />}
            title="Articles coming soon"
            description="We are writing jewellery care tips and buying guides. Meanwhile, explore our collections."
            action={<ButtonLink href="/collections">Explore Collections</ButtonLink>}
          />
        ) : (
          <>
            <BlogCategoryLinks categories={categories} pages={result} />
            <BlogCards posts={result.items} />
          </>
        )}
        <Pagination pages={result} noun="article" href={href} />
      </Container>
    </>
  );
}
