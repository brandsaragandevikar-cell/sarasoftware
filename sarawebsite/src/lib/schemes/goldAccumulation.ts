/**
 * Maps the backend `/gold-accumulation-rates` payload (All India Bullion India-wide history,
 * 22K = 24K x 0.916, monthly average) into rows for the Illustrative Gold Accumulation table.
 * A month without a rate stays in place as "unavailable"; nothing is guessed or copied.
 */

export const ILLUSTRATIVE_MONTHLY_SAVINGS = 5000;
export const ILLUSTRATIVE_MONTHS = 10;

export type AccumulationStatus = 'available' | 'partial' | 'unavailable';

export type AccumulationRow = {
  month: number;
  label: string | null;
  monthlySavings: number;
  ratePer10Gm: number | null;
  goldWeightGm: number | null;
  status: AccumulationStatus;
  recordCount: number;
};

export type AccumulationTable = {
  rows: AccumulationRow[];
  totalSavings: number;
  totalGoldGm: number;
  unavailableCount: number;
  complete: boolean;
  hasPartialMonth: boolean;
  loaded: boolean;
  lastUpdated: string | null;
  sourceUrl: string;
};

type RawMonth = {
  month?: unknown;
  label?: unknown;
  average_rate_per_10g?: unknown;
  record_count?: unknown;
  status?: unknown;
};

const AIB_HISTORY_URL = 'https://allindiabullion.com/gold-rate-history';

function toPositive(n: unknown): number | null {
  const v = typeof n === 'string' ? Number(n) : n;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

export function buildAccumulationTable(payload: unknown, monthlySavings = ILLUSTRATIVE_MONTHLY_SAVINGS): AccumulationTable {
  const data = (payload ?? null) as { months?: unknown; last_synced_at?: unknown; source_url?: unknown } | null;
  const rawMonths = Array.isArray(data?.months) ? (data!.months as RawMonth[]).slice(0, ILLUSTRATIVE_MONTHS) : [];
  const loaded = rawMonths.length === ILLUSTRATIVE_MONTHS;

  const rows: AccumulationRow[] = Array.from({ length: ILLUSTRATIVE_MONTHS }, (_, i) => {
    const m = loaded ? rawMonths[i] : undefined;
    const rate = toPositive(m?.average_rate_per_10g);
    const status: AccumulationStatus =
      rate === null ? 'unavailable' : m?.status === 'partial' ? 'partial' : 'available';
    return {
      month: i + 1,
      label: typeof m?.label === 'string' ? m.label : null,
      monthlySavings,
      ratePer10Gm: rate,
      // gold_grams = monthly_savings / monthly_average_22k_per_10g x 10
      goldWeightGm: rate === null ? null : (monthlySavings / rate) * 10,
      status,
      recordCount: typeof m?.record_count === 'number' ? m.record_count : 0,
    };
  });

  const unavailableCount = rows.filter((r) => r.ratePer10Gm === null).length;
  return {
    rows,
    totalSavings: monthlySavings * ILLUSTRATIVE_MONTHS,
    totalGoldGm: rows.reduce((sum, r) => sum + (r.goldWeightGm ?? 0), 0),
    unavailableCount,
    complete: unavailableCount === 0,
    hasPartialMonth: rows.some((r) => r.status === 'partial'),
    loaded,
    lastUpdated: typeof data?.last_synced_at === 'string' ? data.last_synced_at : null,
    sourceUrl: typeof data?.source_url === 'string' && /^https:\/\/allindiabullion\.com\//.test(data.source_url) ? data.source_url : AIB_HISTORY_URL,
  };
}

/** "14 Dec 2026, 1:05 pm IST" */
export function formatIstTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })} IST`;
}
