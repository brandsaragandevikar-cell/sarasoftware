'use client';

import { useState, type ReactNode } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

/** Filters beside the products on wide screens, behind a button on phones and tablets. */
export function FilterPanel({ active, children }: { active: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <aside aria-label="Filters">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="w-full lg:hidden">
            <SlidersHorizontal className="h-4 w-4" aria-hidden /> {open ? 'Hide filters' : 'Filters'}
            {active > 0 && ` (${active})`}
          </Button>
        </CollapsibleTrigger>
        {/* Always in the page: wide screens show it without the button, and Google follows its links */}
        <CollapsibleContent forceMount className="mt-4 divide-y divide-line rounded-lg border border-line bg-surface empty:border-0 data-[state=closed]:hidden lg:mt-0 lg:data-[state=closed]:block">
          {children}
        </CollapsibleContent>
      </Collapsible>
    </aside>
  );
}
