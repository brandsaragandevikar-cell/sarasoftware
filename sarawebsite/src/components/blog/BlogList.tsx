import Image from 'next/image';
import Link from 'next/link';
import { Rss } from 'lucide-react';
import type { BlogCategory, BlogSummary } from '@/lib/api/website';
import { LogoFallback } from '@/components/common/SafeImage';
import { formatDate } from '@/lib/utils/format';

const chip = 'inline-flex min-h-9 items-center whitespace-nowrap rounded-full border px-4 py-1.5';

/** Links to all articles and to each category, and to the RSS feed. */
export function BlogCategoryLinks({ categories, current }: { categories: BlogCategory[]; current?: string }) {
  const links = [{ name: 'All articles', slug: undefined }, ...categories];
  return (
    <div className="mb-8 flex flex-wrap items-center gap-2 text-sm">
      {categories.length > 0 && (
        <nav aria-label="Blog categories" className="max-w-full">
          {/* One row that scrolls on phones */}
          <ul className="flex gap-2 overflow-x-auto p-0.5 sm:flex-wrap">
            {links.map((c) => (
              <li key={c.slug ?? 'all'}>
                <Link
                  href={c.slug ? `/blog/category/${c.slug}` : '/blog'}
                  aria-current={c.slug === current ? 'page' : undefined}
                  className={`${chip} ${c.slug === current ? 'border-primary bg-primary text-on-primary' : 'border-line hover:border-primary hover:text-primary'}`}
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <a href="/blog/feed.xml" className="ml-auto inline-flex min-h-9 items-center gap-1.5 text-ink-soft hover:text-primary hover:underline">
        <Rss className="h-4 w-4" aria-hidden /> RSS feed
      </a>
    </div>
  );
}

export function BlogCards({ posts }: { posts: BlogSummary[] }) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((post) => (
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
  );
}

export function Pagination({ current, total, href }: { current: number; total: number; href: (page: number) => string }) {
  if (total <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-2">
      {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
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
  );
}
