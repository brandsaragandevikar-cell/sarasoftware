import { useId, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface Props {
  icon: LucideIcon;
  title: string;
  /** Shown after the title, e.g. "row 2 • GBG-8621" */
  note?: string;
  /** The parts of the section; every part after the first has the `nextPart` line above it */
  children: ReactNode;
}

/** A big section of the product screens (System details, Website & app): an icon and a title with a line under them, then its parts. */
export function FormSection({ icon: Icon, title, note, children }: Props) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="bg-surface border border-fg/5 rounded-2xl p-5">
      <div className="flex items-center gap-3 pb-4 mb-5 border-b border-fg/10">
        <Icon className="w-5 h-5 shrink-0 text-heading" aria-hidden="true" />
        <h3 id={id} className="text-[18px] font-semibold text-heading">
          {title}
          {note && <span className="font-medium text-ink-400"> · {note}</span>}
        </h3>
      </div>
      {children}
    </section>
  );
}
