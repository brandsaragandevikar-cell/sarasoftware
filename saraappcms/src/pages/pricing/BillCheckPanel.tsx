import { useCallback, useEffect, useState } from 'react';
import { useAuthStore } from '../../store/authStore';
import { apiRequest } from '../../utils/api';
import { CARD, INPUT, LABEL, errorText, rupees } from './ui';

interface BillRow {
  invoice_id: string;
  invoice_number: string;
  finalized_at: string;
  branch: string;
  cashier: string | null;
  item_name: string;
  calculated_total: number | null;
  billed_total: number;
  difference: number | null;
  typed_changes: string[];
  typed_discount: number;
  reason: string | null;
  problems: string[];
}

/** Local date as YYYY-MM-DD */
const day = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** Finished bills whose price is not the one the rates and rules gave. */
export function BillCheckPanel() {
  const { token } = useAuthStore();
  const [from, setFrom] = useState(() => day(new Date(Date.now() - 30 * 86_400_000)));
  const [to, setTo] = useState(() => day(new Date()));
  const [report, setReport] = useState<{ summary: { items: number; different: number; without_details: number; limited: boolean }; rows: BillRow[] } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token || !from || !to) return;
    try {
      const res = await apiRequest<any>(`/pricing/bill-report?from=${from}&to=${to}`, token);
      setReport(res.data ?? res);
      setError('');
    } catch (err) {
      setError(errorText(err));
    }
  }, [token, from, to]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 300);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <div className="space-y-6">
      <div className={`${CARD} flex flex-wrap items-end gap-4`}>
        <div>
          <label htmlFor="bills-from" className={LABEL}>From</label>
          <input id="bills-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor="bills-to" className={LABEL}>To</label>
          <input id="bills-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={INPUT} />
        </div>
        {report && (
          <p className="text-ink-300 text-[14px] py-2">
            {report.summary.items} items billed, <strong className="text-heading">{report.summary.different}</strong> with a different price.
            {report.summary.without_details > 0 && ` ${report.summary.without_details} older items have no price details to compare.`}
            {report.summary.limited && ' Only the latest 5,000 items are shown; choose a shorter period.'}
          </p>
        )}
      </div>
      {error && <p role="alert" className="text-danger-400 text-[14px]">{error}</p>}
      {report && report.rows.length > 0 && (
        <div className="overflow-x-auto bg-surface border border-fg/10 rounded-xl">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-surface-2 text-xs uppercase text-ink-400">
              <tr>{['Bill', 'Item', 'Calculated', 'Billed', 'Difference', 'What changed', 'Reason'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-fg/5 text-ink-200">
              {report.rows.map((r, i) => (
                <tr key={`${r.invoice_id}-${i}`} className="align-top">
                  <td className="px-3 py-2">
                    <span className="text-heading font-semibold">{r.invoice_number}</span>
                    <p className="text-ink-400">{new Date(r.finalized_at).toLocaleString('en-IN')}, {r.branch}{r.cashier ? `, ${r.cashier}` : ''}</p>
                  </td>
                  <td className="px-3 py-2">{r.item_name}</td>
                  <td className="px-3 py-2">{rupees(r.calculated_total)}</td>
                  <td className="px-3 py-2 text-heading">{rupees(r.billed_total)}</td>
                  <td className="px-3 py-2 font-semibold">{rupees(r.difference)}</td>
                  <td className="px-3 py-2">
                    {[...r.typed_changes, ...(r.typed_discount > 0 ? [`discount ${rupees(r.typed_discount)}`] : [])].join(', ') || '-'}
                    {r.problems.map((p) => <p key={p} className="text-danger-400">{p}</p>)}
                  </td>
                  <td className="px-3 py-2">{r.reason ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
