import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { PackageOpen } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { buttonVariants, type ButtonVariants } from './button';
import { Skeleton } from './skeleton';

/*
 * Shared parts of the website. The files beside this one are shadcn/ui parts in our own colours; this file has the
 * ones made only for this website. `npx shadcn add <name>` adds more: they get our colours from app/globals.css.
 * Then let the new file import `cn` from '@/lib/utils/cn' and take the package "cn" out of package.json again,
 * as only our own `cn` knows the names of our theme.
 */
export { Badge } from './badge';
export { Button } from './button';
export { Skeleton } from './skeleton';

/** The look of a button for something else, such as a link to WhatsApp. */
export function buttonClasses(variant?: ButtonVariants['variant'], size?: ButtonVariants['size'], className?: string) {
  return cn(buttonVariants({ variant, size }), className);
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & ButtonVariants) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-3">
          <Skeleton className="aspect-square w-full rounded-lg" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/* ---------- Empty state ---------- */

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
      <div className="mb-4 text-gold-text">{icon ?? <PackageOpen className="h-10 w-10" aria-hidden />}</div>
      <h3 className="text-xl">{title}</h3>
      {description && <p className="mt-2 max-w-md text-sm text-ink-soft">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/*
 * ---------- Accordion ----------
 * Native details/summary on purpose, not the shadcn/ui one: that one leaves closed answers out of the page,
 * so Google would not read them. This one also works without JavaScript.
 */

export function Accordion({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="divide-y divide-line rounded-lg border border-line bg-surface">
      {items.map((item) => (
        <details key={item.question} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink">
            {item.question}
            <span aria-hidden className="text-xl text-primary transition-transform group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="mt-3 text-sm text-ink-soft">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
