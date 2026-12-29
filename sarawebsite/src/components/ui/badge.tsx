import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const badgeVariants = cva('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium tracking-wide', {
  variants: {
    variant: {
      primary: 'bg-primary text-on-primary',
      gold: 'bg-gold-gradient text-ink',
      muted: 'bg-muted text-ink-soft border border-line',
    },
  },
  defaultVariants: { variant: 'primary' },
});

export function Badge({ variant, className, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}
