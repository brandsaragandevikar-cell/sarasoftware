import { ArrowRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** A card of the Dashboard. `extra` stands at the right of the title; `gold` gives it the light gold ground. */
export function Card({ icon: Icon, title, extra, gold = false, className = '', children }: { icon: LucideIcon; title: string; extra?: ReactNode; gold?: boolean; className?: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className={`flex min-w-0 flex-col rounded-2xl border bg-surface p-5 shadow-lg ${gold ? 'border-gold-500/20 bg-linear-to-b from-gold-500/8 to-gold-500/8' : 'border-fg/5'} ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 className="flex min-w-0 items-center gap-2 text-base font-semibold text-heading">
          <Icon className="h-[18px] w-[18px] shrink-0 text-gold-400" />
          {title}
        </h3>
        {extra}
      </div>
      {children}
    </section>
  );
}

export const linkClass = 'flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-info-400 hover:underline';

export function ViewAll({ to, what }: { to: string; what: string }) {
  return (
    <Link to={to} aria-label={`View all ${what}`} className={linkClass}>
      View All <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}
