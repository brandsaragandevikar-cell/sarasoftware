import Form from 'next/form';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { pageForm, shownCount, type ListPage } from '@/lib/utils/pages';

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

/**
 * The row below a list: how many there are, the first, previous, next and last page, and a box to type the
 * number of a page. Without a second page there is no row.
 */
export function Pagination({ pages, noun, href }: { pages: ListPage & { totalPages: number }; noun: string; href: (page: number) => string }) {
  const { page: current, totalPages: last } = pages;
  if (last <= 1) return null;
  const before = current > 1;
  const after = current < last;
  const { action, fields } = pageForm(href(1));
  return (
    <div className="mt-10 flex flex-col items-center gap-4 border-t border-line pt-6 md:flex-row md:justify-between">
      <p className="text-sm text-ink-soft">{shownCount(pages, noun)}</p>
      <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-2">
        <PageArrow label="First page" icon={ChevronsLeft} href={before ? href(1) : undefined} />
        <PageArrow label="Previous page" icon={ChevronLeft} href={before ? href(Math.min(current - 1, last)) : undefined} />
        {/* On phones the box has its own row below the arrows */}
        <Form action={action} className="order-last flex w-full items-center justify-center gap-2 text-sm text-ink-soft sm:order-none sm:mx-3 sm:w-auto">
          {fields.map(([name, value], i) => (
            <input key={i} type="hidden" name={name} value={value} />
          ))}
          <label htmlFor="page-number">Page</label>
          <Input
            // The box shows the new number after each change of page
            key={current}
            id="page-number"
            name="page"
            type="number"
            inputMode="numeric"
            min={1}
            max={last}
            required
            defaultValue={current}
            className="h-10 w-16 px-2 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span>of {last.toLocaleString('en-IN')}</span>
          <Button type="submit" variant="outline" size="sm">
            Go
          </Button>
        </Form>
        <PageArrow label="Next page" icon={ChevronRight} href={after ? href(current + 1) : undefined} />
        <PageArrow label="Last page" icon={ChevronsRight} href={after ? href(last) : undefined} />
      </nav>
    </div>
  );
}
