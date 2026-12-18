import Image from 'next/image';
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { getBlogPosts } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { formatDate } from '@/lib/utils/format';
import { Container, PageHeader } from '@/components/layout/primitives';
import { ButtonLink, EmptyState } from '@/components/ui';
import { LogoFallback } from '@/components/common/SafeImage';

export const revalidate = 300;

type Props = { searchParams: Promise<{ page?: string; tag?: string }> };

export async function generateMetadata({ searchParams }: Props) {
  const { page, tag } = await searchParams;
  const n = Math.max(1, Number(page) || 1);
  return pageMetadata({
    title: tag ? `Jewellery Blog: ${tag}` : 'Jewellery Blog',
    description: 'Jewellery care tips, buying guides, bridal trends and stories from SARA Gandevikar Jewellers, Vadodara.',
    path: n > 1 ? `/blog?page=${n}` : '/blog',
    noIndex: Boolean(tag),
  });
}

export default async function BlogPage({ searchParams }: Props) {
  const { page, tag } = await searchParams;
  const current = Math.max(1, Number(page) || 1);
  const result = await getBlogPosts(current, tag?.slice(0, 40));
  const href = (n: number) => `/blog?${new URLSearchParams({ ...(tag ? { tag } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`.replace(/\?$/, '');

  return (
    <>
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
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((post) => (
              <li key={post.slug}>
                <article className="flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-card transition-shadow hover:shadow-hover">
                  <Link href={`/blog/${post.slug}`} className="relative block aspect-[1200/630] bg-muted">
                    {post.coverImage ? (
                      <Image src={post.coverImage} alt="" fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="object-cover" />
                    ) : (
                      <LogoFallback />
                    )}
                  </Link>
                  <div className="flex flex-1 flex-col p-5">
                    {post.publishedAt && <p className="text-xs text-ink-muted">{formatDate(post.publishedAt)}</p>}
                    <h2 className="mt-1 text-xl">
                      <Link href={`/blog/${post.slug}`} className="hover:text-primary">
                        {post.title}
                      </Link>
                    </h2>
                    {post.excerpt && <p className="mt-2 line-clamp-3 text-sm text-ink-soft">{post.excerpt}</p>}
                    <Link href={`/blog/${post.slug}`} className="mt-auto pt-4 text-sm font-medium text-primary hover:underline">
                      Read more →
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
        {result.totalPages > 1 && (
          <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-2">
            {Array.from({ length: result.totalPages }, (_, i) => i + 1).map((n) => (
              <Link
                key={n}
                href={href(n)}
                aria-current={n === current ? 'page' : undefined}
                className={`flex h-10 min-w-10 items-center justify-center rounded-md border px-3 text-sm ${n === current ? 'border-primary bg-primary text-on-primary' : 'border-line hover:border-primary'}`}
              >
                {n}
              </Link>
            ))}
          </nav>
        )}
      </Container>
    </>
  );
}
