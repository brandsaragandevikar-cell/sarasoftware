'use client';

import { useMemo, useState } from 'react';
import { Calculator, TrendingUp } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { calculateSuvarnaSamruddhiBenefit, formatINR } from '@/config/schemes';
import { cn } from '@/lib/utils/cn';
import { sipBox } from './SamruddhiShared';

const amountBox = cn(sipBox, 'pl-8'); // room for the rupee sign

/**
 * Interactive, illustrative benefit calculator (same maths as the SARA app). Gold accumulated uses
 * the same 10 monthly 22K rates as the Illustrative Gold Accumulation table above.
 */
export function SamruddhiCalculator({
  liveRatePer10Gm,
  tableRatesPer10Gm,
}: {
  liveRatePer10Gm?: number;
  tableRatesPer10Gm: (number | null)[];
}) {
  const lastTableRate = tableRatesPer10Gm[tableRatesPer10Gm.length - 1] ?? undefined;
  const defaultRate = liveRatePer10Gm ?? (lastTableRate ? Math.round(lastTableRate) : undefined);
  const ratesComplete = tableRatesPer10Gm.length > 0 && tableRatesPer10Gm.every((r) => r !== null && r > 0);
  const [monthly, setMonthly] = useState('5000');
  const [rate, setRate] = useState(defaultRate ? String(defaultRate) : '');
  const result = useMemo(
    () => calculateSuvarnaSamruddhiBenefit(Number(monthly), Number(rate), tableRatesPer10Gm),
    [monthly, rate, tableRatesPer10Gm],
  );

  const rows: [string, string, boolean?][] = [
    ['Total Amount Invested', formatINR(result.totalPaid)],
    ['Gold Accumulated (10 Payments)', `${result.totalGoldWeightGm.toFixed(3)} gm`],
    ['Gold Value at Entered Rate', formatINR(result.maturityGoldValue)],
    ['80% Shop-Paid Benefit', formatINR(result.additionalBenefit), true],
  ];

  return (
    <div id="calculator" className="scroll-mt-28 rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
      <h2 className="flex items-center gap-2 text-xl sm:text-2xl">
        <Calculator className="h-6 w-6 text-primary" aria-hidden /> Interactive Benefit Calculator (Illustrative)
      </h2>

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div className="space-y-5">
          <label className="block">
            <span className="text-sm font-medium text-ink">Sample Monthly Installment (₹)</span>
            <span className="relative mt-1.5 block">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">₹</span>
              <Input
                inputMode="numeric"
                value={monthly}
                onChange={(e) => setMonthly(e.target.value.replace(/\D/g, ''))}
                placeholder="5000"
                className={amountBox}
              />
            </span>
            <span className="mt-1 block text-xs text-ink-muted">Minimum ₹1,000, in multiples of ₹1,000.</span>
          </label>

          <label className="block">
            <span className="text-sm font-medium text-ink">Today’s 22K Gold Rate (₹ per 10 grams)</span>
            <span className="relative mt-1.5 block">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">₹</span>
              <Input
                inputMode="numeric"
                value={rate}
                onChange={(e) => setRate(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 118700"
                className={amountBox}
              />
            </span>
            <span className="mt-1 block text-xs text-ink-muted">
              {liveRatePer10Gm
                ? 'Live 22K rate from SARA showroom'
                : defaultRate
                  ? 'Month 10 rate from the table above'
                  : 'Enter today’s 22K rate per 10 grams'}
            </span>
          </label>

          {ratesComplete && Number.isFinite(result.historicalGrowthPct) && (
            <p className="flex gap-2 rounded-md bg-tint p-3 text-xs text-ink-soft">
              <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              The 22K rate in the table above changed by {result.historicalGrowthPct.toFixed(2)}% from month 1 to month 10 (
              {result.monthlyGrowthPct.toFixed(2)}%/mo compounded). Informational illustration only.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-gold/40 bg-tint p-5" aria-live="polite">
          <h3 className="font-body text-base font-semibold text-primary">Illustrative Scheme Projection</h3>
          {!result.isValid ? (
            <p className="mt-4 text-sm text-ink-soft">
              {ratesComplete
                ? 'Enter an installment ≥ ₹1,000 in multiples of ₹1,000 and a positive 22K rate.'
                : 'Monthly 22K rates are not available right now. Please check again later.'}
            </p>
          ) : (
            <dl className="mt-4 divide-y divide-line text-sm">
              {rows.map(([label, value, gain]) => (
                <div key={label} className="flex justify-between gap-4 py-2.5">
                  <dt className={gain ? 'text-success' : 'text-ink-soft'}>{label}</dt>
                  <dd className={gain ? 'font-semibold text-success' : 'font-semibold text-ink'}>{value}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 pt-3 text-base">
                <dt className="font-semibold text-primary">Total Estimated Value</dt>
                <dd className="font-bold text-primary">{formatINR(result.totalMaturityValue)}</dd>
              </div>
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}
