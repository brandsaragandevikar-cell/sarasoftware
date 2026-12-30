import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils/cn';

/** Grey shape in place of something that still loads. */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div aria-hidden data-slot="skeleton" className={cn('skeleton rounded-md', className)} {...props} />;
}
