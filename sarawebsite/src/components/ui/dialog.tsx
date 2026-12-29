'use client';

import { useState, type ComponentProps } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils/cn';

/*
 * A window over the page. It keeps the keyboard inside, closes with Escape or a click beside it,
 * stops the page behind it from scrolling and gives the focus back afterwards.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTitle = DialogPrimitive.Title;
export const DialogClose = DialogPrimitive.Close;

export function DialogOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return <DialogPrimitive.Overlay data-slot="dialog-overlay" className={cn('fixed inset-0 z-50 bg-[var(--bg-overlay)]', className)} {...props} />;
}

/** Gives the focus back to what opened the window. Radix does this only for a button inside the Dialog itself. */
export function useFocusBack() {
  const [opener] = useState(() => (typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null)));
  return (event: Event) => {
    event.preventDefault();
    opener?.focus({ preventScroll: true });
  };
}

/** In the middle of the screen. */
export function DialogContent({ className, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  const focusBack = useFocusBack();
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        aria-describedby={undefined}
        onCloseAutoFocus={focusBack}
        className={cn(
          'fixed inset-0 z-50 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-lg bg-surface text-ink shadow-hover focus:outline-none',
          className,
        )}
        {...props}
      />
    </DialogPrimitive.Portal>
  );
}
