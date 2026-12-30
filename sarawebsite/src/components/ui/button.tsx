import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-wide transition-[background-color,color,filter,box-shadow] duration-200 disabled:cursor-not-allowed disabled:opacity-60',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-on-primary hover:bg-primary-dark shadow-card',
        secondary: 'bg-gold-gradient text-ink hover:brightness-105 shadow-card',
        outline: 'border border-primary text-primary hover:bg-primary hover:text-on-primary',
        ghost: 'text-primary hover:bg-tint',
        whatsapp: 'bg-whatsapp text-on-primary hover:brightness-95 shadow-card',
      },
      size: {
        sm: 'h-9 px-4 text-sm',
        md: 'h-11 px-6 text-sm',
        lg: 'h-12 px-8 text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;

export function Button({ variant, size, className, type = 'button', ...props }: ComponentProps<'button'> & ButtonVariants) {
  return <button data-slot="button" type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
