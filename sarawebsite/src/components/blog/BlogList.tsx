import Form from 'next/form';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Rss, type LucideIcon } from 'lucide-react';
import type { BlogCategory, BlogSummary } from '@/lib/api/website';
import { LogoFallback } from '@/components/common/SafeImage';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { articleCount, pageForm } from '@/lib/content/blog-pages';
import { formatDate } from '@/lib/utils/format';

const chip = 'inline-flex min-h-9 items-center whitespace-nowrap rounded-full border px-4 py-1.5';

/** Links to all articles and to each category, the number of articles, and the RSS feed. */
export function BlogCategoryLinks({ categories, current, pages }: { categories: BlogCategory[]; current?: string; pages: Parameters<typeof articleCount>[0] }) {
  const links = [{ name: 'All articles', slug: undefined }, ...categories];
  return (
    <div className="mb-8 text-sm">
      {categories.length > 0 && (
        <nav aria-label="Blog categories" className="mb-3">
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
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-ink-soft">
        <p>{articleCount(pages)}</p>
        <a href="/blog/feed.xml" className="inline-flex min-h-9 items-center gap-1.5 hover:text-primary hover:underline">
          <Rss className="h-4 w-4" aria-hidden /> RSS feed
        </a>
      </div>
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

/** An arrow to another page; grey without a link where there is no such page. */
function PageArrow({ label, icon: Icon, href }: { label: string; icon: LucideIcon; href?: string }) {
  const box = 'flex h-10 w-10 items-center justify-center rounded-md border border-line';
  if (!href) {
    return (
      <span aria-hidden className={`${box} opacity-40`}>
        <Icon className="h-4 w-4" />
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} title={label} className={`${box} hover:border-primary hover:text-primary`}>
      <Icon className="h-4 w-4" aria-hidden />
    </Link>
  );
}

/** First, previous, next and last page, and a box to type the number of a page. */
export function Pagination({ current, total, href }: { current: number; total: number; href: (page: number) => string }) {
  if (total <= 1) return null;
  const before = current > 1;
  const after = current < total;
  const { action, fields } = pageForm(href(1));
  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-2">
      <PageArrow label="First page" icon={ChevronsLeft} href={before ? href(1) : undefined} />
      <PageArrow label="Previous page" icon={ChevronLeft} href={before ? href(current - 1) : undefined} />
      {/* On phones the box has its own row below the arrows */}
      <Form action={action} className="order-last flex w-full items-center justify-center gap-2 text-sm text-ink-soft sm:order-none sm:mx-3 sm:w-auto">
        {fields.map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <label htmlFor="blog-page">Page</label>
        <Input
          // The box shows the new number after each change of page
          key={current}
          id="blog-page"
          name="page"
          type="number"
          inputMode="numeric"
          min={1}
          max={total}
          required
          defaultValue={current}
          className="h-10 w-16 px-2 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span>of {total.toLocaleString('en-IN')}</span>
        <Button type="submit" variant="outline" size="sm">
          Go
        </Button>
      </Form>
      <PageArrow label="Next page" icon={ChevronRight} href={after ? href(current + 1) : undefined} />
      <PageArrow label="Last page" icon={ChevronsRight} href={after ? href(total) : undefined} />
    </nav>
  );
}
