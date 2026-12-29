import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * A small window on the browser's own <dialog>: it lies above everything, the page behind it cannot be used,
 * and Escape is the same as Cancel. The element with data-autofocus gets the cursor.
 */
export function Dialog({ title, onCancel, children }: { title: string; onCancel: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    // Closing gives the cursor back to the button that opened the window
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={box}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClose={(e) => {
        // The browser may close it without asking, after Escape twice
        if (!e.currentTarget.open) onCancel();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-fg/10 bg-surface p-6 text-[14px] text-body shadow-2xl backdrop:bg-black/60"
    >
      <h2 id={titleId} className="text-[18px] font-semibold text-heading">{title}</h2>
      {children}
    </dialog>
  );
}
