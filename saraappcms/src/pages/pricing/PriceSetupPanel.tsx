import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../store/authStore';
import { apiRequest } from '../../utils/api';
import { exportToExcel } from '../../utils/excel';
import { purityLabel } from '../../utils/liveRates';
import { CARD, PRIMARY, SECONDARY, errorText, rupees } from './ui';
import { showDateTime } from '../../utils/date';
import { askConfirm } from '../../store/askStore';
import { notify } from '../../utils/notify';

interface SetupRow {
  product_id: string;
  sku: string;
  name: string;
  category: string | null;
  status: 'READY' | 'CHECK' | 'MISSING';
  metal: string | null;
  purity: string | null;
  net_weight_gm: number | null;
  diamond_ct: number | null;
  making: string;
  making_source: 'SHEET' | 'RULE' | 'DEFAULT' | null;
  other_charges: number;
  price: number | null;
  sheet_amount: number | null;
  difference: number | null;
  difference_percent: number | null;
  notes: string[];
}
interface SetupReport {
  summary: { ready: number; check: number; missing: number; already_set: number };
  rows: SetupRow[];
  runs: Array<{ batch_id: string; created_at: string; by: string | null; products: number; undone: boolean }>;
}

const STATUS = {
  READY: { label: 'Ready', color: 'bg-success-500/15 text-success-400' },
  CHECK: { label: 'Please check', color: 'bg-warning-500/15 text-warning-300' },
  MISSING: { label: 'Cannot be priced', color: 'bg-danger-500/15 text-danger-400' },
};
const SOURCE = { SHEET: 'ERP sheet', RULE: 'Pricing rule', DEFAULT: 'Default %' };

/** Fills metal, purity, weight and making charge of imported products from the ERP sheet, after staff check the list. */
export function PriceSetupPanel() {
  const { token } = useAuthStore();
  const [report, setReport] = useState<SetupReport | null>(null);
  const [filter, setFilter] = useState<'ALL' | SetupRow['status']>('ALL');
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await apiRequest<any>('/pricing/setup-report', token);
      const data = (res.data ?? res) as SetupReport;
      setReport(data);
      // Only the rows without any remark are chosen; the others need a look first
      setChosen(new Set(data.rows.filter((r) => r.status === 'READY').map((r) => r.product_id)));
      setError('');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }, [token]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const rows = useMemo(() => (report?.rows ?? []).filter((r) => filter === 'ALL' || r.status === filter), [report, filter]);

  const toggle = (ids: string[], on: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const download = () => {
    if (!report) return;
    exportToExcel(
      'price-setup-report.xlsx',
      'Price setup',
      ['SKU', 'Name', 'Category', 'Result', 'Metal', 'Purity', 'Net weight (g)', 'Diamond (ct)', 'Making charge', 'Making from', 'Other charges', 'Calculated price', 'ERP sheet amount', 'Difference', 'Difference %', 'Remarks'],
      report.rows.map((r) => [
        r.sku, r.name, r.category ?? '', STATUS[r.status].label, r.metal ?? '', r.purity ? purityLabel(r.purity, r.metal) : '', r.net_weight_gm ?? '', r.diamond_ct ?? '',
        r.making, r.making_source ? SOURCE[r.making_source] : '', r.other_charges, r.price ?? '', r.sheet_amount ?? '', r.difference ?? '', r.difference_percent ?? '', r.notes.join(' '),
      ]),
    );
  };

  const apply = async () => {
    if (!token || chosen.size === 0) return;
    if (!(await askConfirm({ title: 'Save price details?', text: `Save price details for ${chosen.size} products? You can undo this later.`, yes: 'Save' }))) return;
    setBusy(true);
    try {
      const res = await apiRequest<any>('/pricing/setup-apply', token, { method: 'POST', body: JSON.stringify({ product_ids: [...chosen] }) });
      notify.done(`${(res.data ?? res).products} products now have a price.`);
      await load();
    } catch (err) {
      notify.error(err);
      setBusy(false);
    }
  };

  const undo = async (batchId: string, products: number) => {
    if (!token) return;
    const text = `Remove the price details this run added to ${products} products?`;
    if (!(await askConfirm({ title: 'Remove these price details?', text, yes: 'Remove', danger: true }))) return;
    setBusy(true);
    try {
      await apiRequest(`/pricing/setup-undo/${batchId}`, token, { method: 'POST' });
      await load();
    } catch (err) {
      notify.error(err);
      setBusy(false);
    }
  };

  if (error) return <p role="alert" className="text-danger-400 text-[14px]">{error}</p>;
  if (!report) return <p className="text-ink-400 text-[14px]">Loading…</p>;

  const selectable = rows.filter((r) => r.status !== 'MISSING').map((r) => r.product_id);
  const tabs = [
    ['ALL', `All (${report.rows.length})`],
    ['READY', `Ready (${report.summary.ready})`],
    ['CHECK', `Please check (${report.summary.check})`],
    ['MISSING', `Cannot be priced (${report.summary.missing})`],
  ] as const;

  return (
    <div className="space-y-6">
      <div className={CARD}>
        <p className="text-ink-300 text-[14px] mb-4">
          These products have no price details. The list shows what the ERP sheet gives for them. Nothing is saved until you press the
          button. {report.summary.already_set} other products already have price details and are not changed.
        </p>
        <div className="flex flex-wrap gap-2 mb-4">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={filter === id ? PRIMARY : SECONDARY}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy || chosen.size === 0} onClick={() => void apply()} className={PRIMARY}>
            Save price details for {chosen.size} products
          </button>
          <button type="button" onClick={download} className={SECONDARY}>Download Excel</button>
          <button type="button" disabled={busy} onClick={() => void load()} className={SECONDARY}>Refresh</button>
        </div>
      </div>

      <div className="overflow-x-auto bg-surface border border-fg/10 rounded-xl">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-surface-2 text-xs uppercase text-ink-400">
            <tr>
              <th className="px-3 py-3">
                <input
                  type="checkbox"
                  aria-label="Choose all shown products"
                  checked={selectable.length > 0 && selectable.every((id) => chosen.has(id))}
                  onChange={(e) => toggle(selectable, e.target.checked)}
                />
              </th>
              {['Product', 'Result', 'Metal', 'Net wt', 'Diamond', 'Making', 'Other', 'Calculated', 'ERP sheet', 'Difference'].map((h) => (
                <th key={h} className="px-3 py-3 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-fg/5">
            {rows.map((r) => (
              <tr key={r.product_id} className="align-top text-ink-200">
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label={`Choose ${r.sku}`}
                    disabled={r.status === 'MISSING'}
                    checked={chosen.has(r.product_id)}
                    onChange={(e) => toggle([r.product_id], e.target.checked)}
                  />
                </td>
                <td className="px-3 py-2">
                  <span className="text-heading font-semibold">{r.sku}</span> {r.name}
                  {r.notes.length > 0 && <p className="text-warning-300">{r.notes.join(' ')}</p>}
                </td>
                <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded text-xs whitespace-nowrap ${STATUS[r.status].color}`}>{STATUS[r.status].label}</span></td>
                <td className="px-3 py-2 whitespace-nowrap">{r.metal ?? '-'} {r.purity ? purityLabel(r.purity, r.metal) : ''}</td>
                <td className="px-3 py-2 whitespace-nowrap">{r.net_weight_gm ?? '-'}</td>
                <td className="px-3 py-2">{r.diamond_ct ?? '-'}</td>
                <td className="px-3 py-2 whitespace-nowrap">{r.making || '-'}{r.making_source && <p className="text-ink-400">{SOURCE[r.making_source]}</p>}</td>
                <td className="px-3 py-2">{r.other_charges ? rupees(r.other_charges) : '-'}</td>
                <td className="px-3 py-2 text-heading font-semibold">{rupees(r.price)}</td>
                <td className="px-3 py-2">{rupees(r.sheet_amount)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{rupees(r.difference)}{r.difference_percent !== null && ` (${r.difference_percent}%)`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-5 text-ink-400 text-[14px]">No products here.</p>}
      </div>

      {report.runs.length > 0 && (
        <div className={CARD}>
          <h3 className="text-[16px] font-semibold text-heading mb-2">Earlier runs</h3>
          <ul className="divide-y divide-fg/5 text-[14px]">
            {report.runs.map((run) => (
              <li key={run.batch_id} className="py-2 flex items-center justify-between gap-4 text-ink-200">
                <span>{showDateTime(run.created_at)}: {run.products} products{run.by ? `, by ${run.by}` : ''}</span>
                {run.undone ? <span className="text-ink-400">Undone</span> : (
                  <button type="button" disabled={busy} onClick={() => void undo(run.batch_id, run.products)} className={SECONDARY}>Undo</button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
