import Link from 'next/link';
import { TrendingUp } from 'lucide-react';
import type { MetalRate } from '@/types';
import { goldRateNote } from '@/config/site';
import { formatRupees } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import { purityLabel } from '@/lib/utils/purity';

export function GoldRateWidget({ rates, compact, className }: { rates: MetalRate[]; compact?: boolean; className?: string }) {
  const shown = compact ? rates.slice(0, 4) : rates;
  const updated = rates.map((r) => r.updatedAt).filter(Boolean).sort().at(-1);
  return (
    <div className={cn('rounded-lg border border-line bg-surface p-5 shadow-card sm:p-6', className)}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-xl">
          <TrendingUp className="h-5 w-5 text-gold-text" aria-hidden /> Today’s Rates
        </h3>
        {updated && (
          <span className="text-xs text-ink-muted">
            Updated {new Date(updated).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="mt-4 text-sm text-ink-soft">Today’s rates will be shown here shortly. Call or WhatsApp us for the latest rate.</p>
      ) : (
        <table className="mt-4 w-full text-sm">
          <caption className="sr-only">Metal rates: gold and platinum per 10 grams, silver per kg</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
              <th scope="col" className="py-2 font-medium">Metal</th>
              <th scope="col" className="py-2 font-medium">Purity</th>
              <th scope="col" className="py-2 text-right font-medium">Rate</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.metal}-${r.purity}`} className="border-b border-line last:border-0">
                <td className="py-2.5 text-ink">{r.metal}</td>
                <td className="py-2.5 text-ink-soft">{purityLabel(r.purity, r.metal)}</td>
                <td className="py-2.5 text-right font-medium text-ink">{formatRupees(r.displayRate)}
                  <span className="ml-1 text-xs font-normal text-ink-muted">/{r.displayUnit === 'kg' ? 'kg' : '10 gm'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-xs text-ink-muted">{goldRateNote}</p>
      {compact && (
        <Link href="/gold-rate-today" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
          View all rates →
        </Link>
      )}
    </div>
  );
}
