'use client';

import { useLinkStatus } from 'next/link';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/** The box in front of a filter. It changes at the click and does not wait for the new list of products. */
export function FilterCheck({ checked }: { checked: boolean }) {
  const { pending } = useLinkStatus();
  const on = pending ? !checked : checked;
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-sm border transition-colors',
        on ? 'border-primary bg-primary text-on-primary' : 'border-ink-muted bg-surface group-hover:border-primary',
      )}
    >
      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
    </span>
  );
}
