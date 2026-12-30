import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils/cn';
import { controlClasses } from './input';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(controlClasses, 'py-2.5', className)} {...props} />;
}
