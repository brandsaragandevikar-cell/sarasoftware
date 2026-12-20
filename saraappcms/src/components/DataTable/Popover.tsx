import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const GAP = 6;

/** A button with a small window under it. The window is outside the table, so the scroll area does not cut it off. */
export function Popover({ label, button, className, panelClassName = 'w-64', disabled, children }: {
  /** Name of the button and the window for screen readers */
  label: string;
  button: ReactNode;
  className: string;
  panelClassName?: string;
  disabled?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!trigger.current || !panel.current) return;
      const at = trigger.current.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = panel.current;
      const below = at.bottom + GAP;
      const top = below + height <= window.innerHeight ? below : Math.max(GAP, at.top - GAP - height);
      panel.current.style.top = `${top}px`;
      panel.current.style.left = `${Math.max(GAP, Math.min(at.left, window.innerWidth - width - GAP))}px`;
    };
    place();
    panel.current?.querySelector<HTMLElement>('input, select, button')?.focus({ preventScroll: true });
    const size = new ResizeObserver(place);
    size.observe(panel.current!);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      size.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  return (
    <>
      <button ref={trigger} type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} className={className} onClick={() => setOpen(!open)}>
        {button}
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label={label}
            className={`fixed z-40 max-h-[70vh] overflow-auto rounded-xl border border-fg/10 bg-surface-2 p-3 text-sm text-ink-300 shadow-2xl ${panelClassName}`}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
            }}
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  );
}
