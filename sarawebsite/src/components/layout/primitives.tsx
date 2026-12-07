import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { JsonLd } from '@/components/common/JsonLd';
import { breadcrumbJsonLd } from '@/lib/seo/jsonld';

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('container-site', className)}>{children}</div>;
}

export function Section({
  children,
  className,
  tone = 'body',
  id,
}: {
  children: ReactNode;
  className?: string;
  tone?: 'body' | 'muted' | 'tint' | 'surface';
  id?: string;
}) {
  const tones = { body: '', muted: 'bg-muted', tint: 'bg-tint', surface: 'bg-surface' };
  return (
    <section id={id} className={cn('section-y', tones[tone], className)}>
      <Container>{children}</Container>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  align = 'center',
  as: Tag = 'h2',
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  align?: 'center' | 'left';
  as?: 'h1' | 'h2';
}) {
  return (
    <div
      className={cn(
        'mb-8 flex flex-col gap-3 lg:mb-12',
        align === 'center' ? 'items-center text-center' : 'items-start sm:flex-row sm:items-end sm:justify-between',
      )}
    >
      <div className={cn(align === 'center' && 'flex flex-col items-center')}>
        {eyebrow && <p className="mb-2 text-xs font-medium uppercase tracking-[var(--tracking-wide)] text-gold-text">{eyebrow}</p>}
        <Tag className="text-2xl sm:text-3xl">{title}</Tag>
        {align === 'center' && <div aria-hidden className="gold-divider mt-4 w-20" />}
        {description && <p className="mt-3 max-w-2xl text-sm text-ink-soft sm:text-base">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export type Crumb = { name: string; href?: string };

export function Breadcrumb({ items }: { items: Crumb[] }) {
  const all: Crumb[] = [{ name: 'Home', href: '/' }, ...items];
  return (
    <nav aria-label="Breadcrumb" className="py-4 text-sm text-ink-muted">
      <JsonLd data={breadcrumbJsonLd(all)} />
      <ol className="flex flex-wrap items-center gap-1">
        {all.map((c, i) => (
          <li key={`${c.name}-${i}`} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5" aria-hidden />}
            {c.href && i < all.length - 1 ? (
              <Link href={c.href} className="hover:text-primary">
                {c.name}
              </Link>
            ) : (
              <span aria-current={i === all.length - 1 ? 'page' : undefined} className="text-ink-soft">
                {c.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Page header band used by inner pages (one H1 per page). */
export function PageHeader({ title, description, crumbs }: { title: string; description?: string; crumbs: Crumb[] }) {
  return (
    <div className="border-b border-line bg-tint">
      <Container>
        <Breadcrumb items={crumbs} />
        <div className="pb-8 pt-2 lg:pb-12">
          <h1 className="text-2xl sm:text-3xl">{title}</h1>
          {description && <p className="mt-3 max-w-3xl text-ink-soft">{description}</p>}
        </div>
      </Container>
    </div>
  );
}
