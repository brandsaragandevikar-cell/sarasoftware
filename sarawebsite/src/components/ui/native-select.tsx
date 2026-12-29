import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils/cn';
import { controlClasses } from './input';

/** The list of the browser itself: phones open their own large list for it. */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return <select data-slot="native-select" className={cn(controlClasses, 'h-11', className)} {...props} />;
}
