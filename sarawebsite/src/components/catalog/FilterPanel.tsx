'use client';

import { useState, type ReactNode } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { buttonClasses } from '@/components/ui';

/** Filters beside the products on wide screens, behind a button on phones and tablets. */
export function FilterPanel({ active, children }: { active: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <aside aria-label="Filters">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="product-filters"
        className={buttonClasses('outline', 'md', 'w-full lg:hidden')}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden /> {open ? 'Hide filters' : 'Filters'}
        {active > 0 && ` (${active})`}
      </button>
      <div id="product-filters" className={cn('space-y-6 pt-6 lg:block lg:pt-0', !open && 'hidden')}>
        {children}
      </div>
    </aside>
  );
}
