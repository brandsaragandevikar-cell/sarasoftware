import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { site } from '@/config/site';
import { getBlogPost, getBlogPosts } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { absoluteUrl, siteUrl } from '@/lib/seo/jsonld';
import { formatDate } from '@/lib/utils/format';
import { Breadcrumb, Container } from '@/components/layout/primitives';
import { JsonLd } from '@/components/common/JsonLd';
import { ContentBlocks } from '@/components/common/ContentPage';
import { ButtonLink } from '@/components/ui';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPost(slug);
  if (!post) return { title: 'Article not found', robots: { index: false } };
  const meta = pageMetadata({
    title: post.seoTitle ?? post.title,
    description: post.seoDescription ?? post.excerpt,
    path: `/blog/${post.slug}`,
    image: post.coverImage,
  });
  return {
    ...meta,
    openGraph: { ...meta.openGraph, type: 'article', ...(post.publishedAt ? { publishedTime: post.publishedAt } : {}), tags: post.tags },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const [post, recent] = await Promise.all([getBlogPost(slug), getBlogPosts(1)]);
  if (!post) notFound();
  const more = recent.items.filter((p) => p.slug !== post.slug).slice(0, 3);
  const crumbs = [{ name: 'Blog', href: '/blog' }, { name: post.title }];

  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    ...(post.excerpt ? { description: post.excerpt } : {}),
    ...(post.coverImage ? { image: [post.coverImage] } : {}),
    ...(post.publishedAt ? { datePublished: post.publishedAt } : {}),
    ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
    author: post.author ? { '@type': 'Person', name: post.author } : { '@type': 'Organization', name: site.name },
    publisher: { '@id': `${siteUrl()}/#organization` },
    mainEntityOfPage: absoluteUrl(`/blog/${post.slug}`),
    ...(post.tags.length ? { keywords: post.tags.join(', ') } : {}),
  };

  return (
    <>
      <JsonLd data={articleJsonLd} />
      <Container>
        <Breadcrumb items={crumbs} />
      </Container>
      <Container className="pb-16">
        <article className="mx-auto max-w-3xl">
          <header className="pb-6 pt-2">
            <h1 className="text-3xl sm:text-4xl">{post.title}</h1>
            <p className="mt-3 text-sm text-ink-muted">
              {[formatDate(post.publishedAt), post.author].filter(Boolean).join(' · ')}
            </p>
          </header>
          {post.coverImage && (
            <div className="relative mb-8 aspect-[1200/630] overflow-hidden rounded-lg">
              <Image src={post.coverImage} alt="" fill priority sizes="(min-width:768px) 768px, 100vw" className="object-cover" />
            </div>
          )}
          <div className="prose-sara">
            <ContentBlocks blocks={post.body} />
          </div>
          {post.tags.length > 0 && (
            <ul className="mt-8 flex flex-wrap gap-2 text-sm">
              {post.tags.map((t) => (
                <li key={t}>
                  <Link href={`/blog?tag=${encodeURIComponent(t)}`} className="rounded-full border border-line px-3 py-1 hover:border-primary hover:text-primary">
                    {t}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-10 flex flex-wrap gap-3 rounded-lg bg-tint p-6">
            <p className="w-full text-ink-soft">Like a design you saw? Visit us or ask on WhatsApp for today’s price.</p>
            <ButtonLink href="/book-appointment">Book a Visit</ButtonLink>
            <ButtonLink href="/collections" variant="outline">
              Explore Collections
            </ButtonLink>
          </div>
        </article>
        {more.length > 0 && (
          <aside className="mx-auto mt-14 max-w-3xl">
            <h2 className="mb-4 text-2xl">More articles</h2>
            <ul className="space-y-3">
              {more.map((p) => (
                <li key={p.slug}>
                  <Link href={`/blog/${p.slug}`} className="font-medium text-primary hover:underline">
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </Container>
    </>
  );
}
