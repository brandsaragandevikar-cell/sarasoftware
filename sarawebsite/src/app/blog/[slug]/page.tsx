import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { site } from '@/config/site';
import { findMovedArticle, getBlogPost, getBlogPosts, type BlogPost } from '@/lib/api/website';
import { articleJsonLd } from '@/lib/content/blog-seo';
import { blogMetadata } from '@/lib/seo/metadata';
import { siteUrl } from '@/lib/seo/jsonld';
import { formatDate } from '@/lib/utils/format';
import { Breadcrumb, Container } from '@/components/layout/primitives';
import { JsonLd } from '@/components/common/JsonLd';
import { ArticleBody } from '@/components/blog/ArticleBody';
import { ButtonLink } from '@/components/ui';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

/** No article is made at build time; each is kept after its first visit. */
export function generateStaticParams() {
  return [];
}

/**
 * The article, or a forward to its present address, or "not found". Also asked for the title: from there the forward is
 * part of the page's head, which Google reads as "moved for ever". From the page alone only visitors would be forwarded,
 * because it runs behind the loading screen.
 */
async function findArticle({ params }: Props): Promise<BlogPost> {
  const { slug } = await params;
  const post = await getBlogPost(slug);
  if (post) return post;
  const moved = await findMovedArticle(`/blog/${slug}`);
  if (moved) permanentRedirect(moved);
  notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const post = await findArticle(props);
  const meta = blogMetadata({
    title: post.seoTitle ?? post.title,
    description: post.seoDescription ?? post.excerpt,
    path: `/blog/${post.slug}`,
    image: post.coverImage,
  });
  return {
    ...meta,
    openGraph: {
      ...meta.openGraph,
      type: 'article',
      ...(post.publishedAt ? { publishedTime: post.publishedAt } : {}),
      ...(post.updatedAt ? { modifiedTime: post.updatedAt } : {}),
      ...(post.categories[0] ? { section: post.categories[0].name } : {}),
      tags: post.tags,
    },
  };
}

export default async function BlogPostPage(props: Props) {
  const post = await findArticle(props);
  const [related, recent] = await Promise.all([Promise.all(post.categories.map((c) => getBlogPosts(1, undefined, c.slug))), getBlogPosts(1)]);
  // Articles of the same category first
  const others = new Map([...related.flatMap((r) => r.items), ...recent.items].map((p) => [p.slug, p]));
  others.delete(post.slug);
  const more = [...others.values()].slice(0, 3);
  const crumbs = [{ name: 'Blog', href: '/blog' }, { name: post.title }];

  return (
    <>
      <JsonLd data={articleJsonLd({ url: siteUrl(), siteName: site.name, post, words: post.words })} />
      {post.bannerImage && (
        <Image src={post.bannerImage} alt={post.title} width={2280} height={600} priority sizes="100vw" className="h-auto max-h-[70vh] w-full bg-tint object-contain" />
      )}
      <Container>
        <Breadcrumb items={crumbs} />
      </Container>
      <Container className="pb-16">
        <article className="mx-auto max-w-3xl">
          <header className="pb-6 pt-2">
            <h1 className="text-3xl sm:text-4xl">{post.title}</h1>
            <p className="mt-3 text-sm text-ink-muted">
              {[formatDate(post.publishedAt), post.author].filter(Boolean).join(' · ')}
              {post.categories.map((c) => (
                <span key={c.slug}>
                  {' · '}
                  <Link href={`/blog/category/${c.slug}`} className="text-primary hover:underline">
                    {c.name}
                  </Link>
                </span>
              ))}
            </p>
          </header>
          {post.coverImage && !post.bannerImage && (
            <div className="relative mb-8 aspect-[1200/630] overflow-hidden rounded-lg">
              <Image src={post.coverImage} alt={post.title} fill priority sizes="(min-width:768px) 768px, 100vw" className="object-cover" />
            </div>
          )}
          <ArticleBody post={post} />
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
