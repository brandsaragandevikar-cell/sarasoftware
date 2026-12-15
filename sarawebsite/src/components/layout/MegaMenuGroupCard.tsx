import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { MegaMenuGroup } from './mega-menu-groups';

type Props = {
  group: MegaMenuGroup;
  onNavigate: () => void;
  /** Taller rows for fingers (mobile menu). */
  touch?: boolean;
  className?: string;
};

/** One jewellery group: purple heading with photo, then its category links. Used by the desktop and mobile menus. */
export function MegaMenuGroupCard({ group, onNavigate, touch = false, className }: Props) {
  const link = (item: { name: string; slug: string }, nested = false) => (
    <Link
      key={item.slug}
      href={`/category/${item.slug}`}
      onClick={onNavigate}
      className={cn(
        'group flex items-center justify-between gap-2 rounded-sm px-2 transition-colors hover:bg-tint hover:text-primary',
        touch ? 'py-2.5' : 'py-1',
        nested ? 'pl-5 text-[13px] text-ink-soft' : 'text-sm',
      )}
    >
      {item.name}
      <ChevronRight className="h-4 w-4 shrink-0 text-gold transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );

  return (
    <section aria-label={group.title} className={className}>
      <div className="flex h-16 items-center gap-2 overflow-hidden rounded-md bg-linear-to-r from-primary to-primary-dark pr-2 2xl:gap-3">
        {/* Already small WebP files, served as they are: no resizing work for the server. */}
        <Image src={group.image} alt="" width={150} height={100} unoptimized className="h-16 w-24 shrink-0 object-contain py-1" />
        <p className="text-sm font-medium leading-tight text-on-primary 2xl:text-base 2xl:leading-tight">{group.title}</p>
      </div>
      <ul className="mt-1.5">
        {group.items.map((item) => (
          <li key={item.slug}>
            {link(item)}
            {item.children?.map((child) => link(child, true))}
          </li>
        ))}
      </ul>
    </section>
  );
}
