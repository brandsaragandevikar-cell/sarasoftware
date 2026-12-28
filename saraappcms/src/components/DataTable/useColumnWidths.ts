import { useState, type KeyboardEvent, type PointerEvent } from 'react';

const MIN = 60;
const NEW_COLUMN = 160;

/**
 * Column widths for this view only: nothing is stored, opening the page again gives the normal widths.
 * Until the first change the browser chooses the widths; then all columns keep the width they had.
 */
export function useColumnWidths() {
  const [widths, setWidths] = useState<Record<string, number> | null>(null);
  const [normal, setNormal] = useState<Record<string, number>>({});
  const [held, setHeld] = useState(false);

  const measure = (handle: HTMLElement) => {
    if (widths) return widths;
    const cells = handle.closest('tr')!.querySelectorAll<HTMLElement>('th[data-column]');
    const now = Object.fromEntries([...cells].map((th) => [th.dataset.column!, Math.round(th.getBoundingClientRect().width)]));
    setNormal(now);
    return now;
  };
  const set = (id: string, width: number, from: Record<string, number>) => {
    setHeld(false);
    setWidths({ ...from, [id]: Math.max(MIN, Math.round(width)) });
  };
  /** On a long page the browser sees only some of the rows, so the columns would move while scrolling. */
  const hold = (header: HTMLElement) => {
    if (widths) return;
    setWidths(measure(header));
    setHeld(true);
  };
  /** Back to a short page: the browser chooses again, unless the user changed a width */
  const release = () => {
    if (!held) return;
    setWidths(null);
    setHeld(false);
  };

  const handle = (id: string) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      e.preventDefault();
      const element = e.currentTarget;
      const all = measure(element);
      const start = e.clientX;
      const width = all[id] ?? NEW_COLUMN;
      element.setPointerCapture(e.pointerId);
      const move = (m: globalThis.PointerEvent) => set(id, width + m.clientX - start, all);
      const stop = () => {
        element.removeEventListener('pointermove', move);
        element.removeEventListener('pointerup', stop);
        element.removeEventListener('pointercancel', stop);
      };
      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', stop);
      element.addEventListener('pointercancel', stop);
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const step = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
      if (!step) return;
      e.preventDefault();
      const all = measure(e.currentTarget);
      set(id, (all[id] ?? NEW_COLUMN) + step, all);
    },
    onDoubleClick: () => widths && set(id, normal[id] ?? NEW_COLUMN, widths),
  });

  return { widths, widthOf: (id: string) => (widths ? (widths[id] ?? NEW_COLUMN) : undefined), handle, hold, release, reset: () => setWidths(null) };
}
