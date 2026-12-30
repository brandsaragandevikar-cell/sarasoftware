import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * A small window on the browser's own <dialog>: it lies above everything, the page behind it cannot be used,
 * and Escape is the same as Cancel. The element with data-autofocus gets the cursor.
 */
export function Dialog({ title, onCancel, busy = false, width = '28rem', children }: {
  title: string;
  onCancel: () => void;
  /** Something is being saved: the window stays open until the answer is there */
  busy?: boolean;
  /** On a phone it is never wider than the screen */
  width?: string;
  children: ReactNode;
}) {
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
        if (!busy) onCancel();
      }}
      onClose={(e) => {
        // The browser may close it without asking, after Escape twice
        if (e.currentTarget.open) return;
        if (busy) e.currentTarget.showModal();
        else onCancel();
      }}
      style={{ width: `min(${width}, calc(100vw - 2rem))` }}
      className="m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-fg/10 bg-surface p-6 text-[14px] text-body shadow-2xl backdrop:bg-black/60"
    >
      <h2 id={titleId} className="text-[18px] font-semibold text-heading">{title}</h2>
      {children}
    </dialog>
  );
}

/** Cancel and the button that does it. `focus` says which of the two gets the cursor, if any. */
export function DialogButtons({ no = 'Cancel', yes, danger, busy, focus, onCancel }: {
  no?: string;
  yes: string;
  danger?: boolean;
  busy?: boolean;
  focus?: 'no' | 'yes';
  onCancel: () => void;
}) {
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={busy}
        data-autofocus={focus === 'no' || undefined}
        className="rounded-lg border border-fg/10 px-4 py-2 text-ink-300 hover:bg-fg/5 hover:text-heading disabled:opacity-50"
      >
        {no}
      </button>
      <button
        type="submit"
        disabled={busy}
        data-autofocus={focus === 'yes' || undefined}
        className={`rounded-lg px-4 py-2 font-semibold text-on-color disabled:opacity-50 ${danger ? 'bg-danger-600 hover:bg-danger-700' : 'bg-info-600 hover:bg-info-700'}`}
      >
        {yes}
      </button>
    </div>
  );
}
