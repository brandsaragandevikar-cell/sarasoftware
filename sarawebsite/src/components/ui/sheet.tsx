'use client';

import type { ComponentProps } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils/cn';
import { DialogOverlay, useFocusBack } from './dialog';

/* A window that stands at the left edge of the screen, from top to bottom. */
export const Sheet = DialogPrimitive.Root;
export const SheetTitle = DialogPrimitive.Title;
export const SheetClose = DialogPrimitive.Close;

export function SheetContent({ className, overlayClassName, ...props }: ComponentProps<typeof DialogPrimitive.Content> & { overlayClassName?: string }) {
  const focusBack = useFocusBack();
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay className={overlayClassName} />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        aria-describedby={undefined}
        onCloseAutoFocus={focusBack}
        className={cn('fixed inset-y-0 left-0 z-50 flex w-[85%] max-w-sm flex-col overflow-y-auto bg-surface shadow-hover focus:outline-none', className)}
        {...props}
      />
    </DialogPrimitive.Portal>
  );
}
