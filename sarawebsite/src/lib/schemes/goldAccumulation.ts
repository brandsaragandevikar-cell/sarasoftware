/**
 * Rows for the Suvarna Samruddhi "Illustrative Gold Accumulation Example" table.
 * The 22K rate for each month is set in CMS > Website > Gold Rate Table and served by the
 * backend at /gold-accumulation-rates. A month without a rate shows "Rate unavailable".
 */

export const ILLUSTRATIVE_MONTHLY_SAVINGS = 5000;
export const ILLUSTRATIVE_MONTHS = 10;

export type AccumulationRow = {
  month: number;
  monthlySavings: number;
  ratePer10Gm: number | null;
  goldWeightGm: number | null;
};

export type AccumulationTable = {
  rows: AccumulationRow[];
  totalSavings: number;
  totalGoldGm: number;
  unavailableCount: number;
  complete: boolean;
};

function toPositive(n: unknown): number | null {
  const v = typeof n === 'string' ? Number(n) : n;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

export function buildAccumulationTable(payload: unknown, monthlySavings = ILLUSTRATIVE_MONTHLY_SAVINGS): AccumulationTable {
  const months = (payload as { months?: unknown } | null)?.months;
  const list = Array.isArray(months) ? (months as { month?: unknown; rate_per_10g?: unknown }[]) : [];

  const rows: AccumulationRow[] = Array.from({ length: ILLUSTRATIVE_MONTHS }, (_, i) => {
    const m = list.find((x) => Number(x?.month) === i + 1);
    const rate = toPositive(m?.rate_per_10g);
    return {
      month: i + 1,
      monthlySavings,
      ratePer10Gm: rate,
      // gold_grams = monthly_savings / rate_per_10g x 10
      goldWeightGm: rate === null ? null : (monthlySavings / rate) * 10,
    };
  });

  const unavailableCount = rows.filter((r) => r.ratePer10Gm === null).length;
  return {
    rows,
    totalSavings: monthlySavings * ILLUSTRATIVE_MONTHS,
    totalGoldGm: rows.reduce((sum, r) => sum + (r.goldWeightGm ?? 0), 0),
    unavailableCount,
    complete: unavailableCount === 0,
  };
}
