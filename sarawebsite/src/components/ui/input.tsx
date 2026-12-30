import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils/cn';

/** The look of every box in which visitors type or choose. */
export const controlClasses =
  'w-full rounded-md border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]/20 disabled:opacity-60 aria-[invalid=true]:border-error';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input data-slot="input" className={cn(controlClasses, 'h-11', className)} {...props} />;
}
