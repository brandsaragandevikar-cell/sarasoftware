import { useState, useEffect, useMemo, useCallback } from 'react';
import { RefreshCw, Save, AlertCircle, Loader2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { RateRequests } from '../components/RateRequests';
import { API_BASE, apiRequest } from '../utils/api';
import {
  DEFAULT_GST_RATE,
  GOLD_DERIVED_DEFAULTS,
  addGst,
  removeGst,
  purityLabel,
  rateError,
  rateIdsToSave,
  rateKey,
  roundGoldRate,
  sortRates,
  staysZero,
} from '../utils/liveRates';


interface MetalRate {
  id: string;
  material: string;
  purity: string;
  rate: number;
  effective_from: string;
  unit: string;
}

interface RateReview {
  needs_approval: boolean;
  changes: { rate_id: string; label: string; old_rate: number; new_rate: number; percent: number | null; needs_approval: boolean }[];
  products_on_sale: number;
  products_changed: number;
  examples: { sku: string; name: string; old_price: number; new_price: number }[];
  ids: string[];
  request: { rate_id: string; rate: number }[];
}

interface LiveRatesTableMeta {
  edits: Record<string, { rate: string | number }>;
  setEdits: React.Dispatch<React.SetStateAction<Record<string, { rate: string | number }>>>;
  handleUpdate: (id: string) => Promise<void>;
  handleRateChange: (rate: MetalRate, value: string) => void;
}

/** Live Rates units: Gold & Platinum per 10 gm, Silver per 1 kg, Diamond per carat. */
function formatRateUnit(unit?: string | null, material?: string, rate?: number): string {
  const u = (unit || 'GM').trim().toUpperCase();
  // A "per GM" value over Rs 25,000 is really per 10 gm (Gold, Platinum) or per kg (Silver)
  if (u === 'GM' && Number(rate) > 25000) return String(material).toUpperCase() === 'SILVER' ? 'KG' : '10 GM';
  if (u.includes('10G')) return '10 GM';
  if (u === 'KG' || u === '1KG') return 'KG';
  return u;
}

export default function LiveRates() {
  const { token, user } = useAuthStore();
  const { canEditRates, canApprovePricing } = getRolePermissionSpec(user?.role);
  const canSeeAll = canEditRates || canApprovePricing;
  const [rates, setRates] = useState<MetalRate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Track edits locally (allow string for continuous typing)
  const [edits, setEdits] = useState<Record<string, { rate: string | number }>>({});
  // Gold fineness % from Purity Master (falls back to hallmark defaults)
  const [goldFineness, setGoldFineness] = useState<Record<string, number>>(GOLD_DERIVED_DEFAULTS);
  // GST % from global Billing Config (falls back to 3%)
  const [gstRate, setGstRate] = useState<number>(DEFAULT_GST_RATE);
  // "24K rate incl. GST" helper box (what the shop quotes); stored rates are always excl. GST
  const [gold24Inclusive, setGold24Inclusive] = useState('');

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch(`${API_BASE}/masters/billing-config`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { branch_id: string | null; default_gst_rate?: number }[] } | null) => {
        const global = body?.data?.find((c) => c.branch_id === null);
        if (!cancelled && global?.default_gst_rate && global.default_gst_rate > 0) {
          setGstRate(global.default_gst_rate);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch(`${API_BASE}/masters/purities`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { material: string; purity: string; fineness_pct: number; status?: string }[] } | null) => {
        if (cancelled || !body?.data) return;
        const next = { ...GOLD_DERIVED_DEFAULTS };
        for (const p of body.data) {
          const purity = p.purity.toUpperCase();
          if (p.material.toUpperCase() === 'GOLD' && purity in next && p.fineness_pct > 0) {
            next[purity] = p.fineness_pct;
          }
        }
        setGoldFineness(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  /**
   * Editing GOLD 24K recalculates 22K/20K/18K/14K/9K (each can still be edited afterwards).
   * Editing any other rate changes only that rate.
   */
  /** Fill 22K/20K/18K/14K/9K edits from a 24K rate (excl. GST). */
  const applyGoldDerivation = useCallback(
    (next: Record<string, { rate: string | number }>, base24k: number) => {
      for (const r of rates) {
        if (r.material.toUpperCase() !== 'GOLD') continue;
        const pct = goldFineness[r.purity.toUpperCase()];
        if (pct === undefined || staysZero(r.rate, next[r.id]?.rate)) continue;
        next[r.id] = { rate: roundGoldRate((base24k * pct) / 100) };
      }
      return next;
    },
    [rates, goldFineness],
  );

  const handleRateChange = useCallback(
    (rate: MetalRate, value: string) => {
      const isGold24 = rateKey(rate) === 'GOLD|24K';
      if (isGold24) setGold24Inclusive('');
      setEdits((prev) => {
        const next = { ...prev, [rate.id]: { rate: value } };
        if (!isGold24) return next;
        const base = parseFloat(value);
        if (Number.isNaN(base) || base <= 0) return next;
        return applyGoldDerivation(next, base);
      });
    },
    [applyGoldDerivation],
  );

  const gold24Rate = useMemo(() => rates.find((r) => rateKey(r) === 'GOLD|24K'), [rates]);

  /** Typing the GST-inclusive 24K price changes only 24K (stored excl. GST, rounded); other purities stay as they are. */
  const handleGold24InclusiveChange = useCallback(
    (value: string) => {
      setGold24Inclusive(value);
      if (!gold24Rate) return;
      const inclusive = parseFloat(value);
      setEdits((prev) => {
        const next = { ...prev };
        // Clearing the box puts 24K back to its saved rate
        if (Number.isNaN(inclusive) || inclusive <= 0) delete next[gold24Rate.id];
        else next[gold24Rate.id] = { rate: removeGst(inclusive, gstRate) };
        return next;
      });
    },
    [gold24Rate, gstRate],
  );

  // Purities priced 0 although products are available in them
  const [missingPrices, setMissingPrices] = useState<{ id: string; label: string; products: number }[]>([]);

  const fetchMissingPrices = useCallback(async () => {
    if (!token || !canEditRates) return;
    try {
      const res = await fetch(`${API_BASE}/admin/rates/missing`, { headers: { Authorization: `Bearer ${token}` } });
      const body = res.ok ? await res.json() : [];
      const list = body.data ?? body;
      setMissingPrices(Array.isArray(list) ? list : []);
    } catch {
      setMissingPrices([]);
    }
  }, [token, canEditRates]);

  const fetchRates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Staff who manage or approve rates also see the Standard diamond rate, which the public list leaves out
      const res = canSeeAll
        ? await fetch(`${API_BASE}/admin/rates`, { headers: { Authorization: `Bearer ${token}` } })
        : await fetch(`${API_BASE}/rates`);
      if (!res.ok) throw new Error('Failed to fetch rates');
      const data = await res.json();
      setRates(sortRates(data.data || data));
      void fetchMissingPrices();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch rates');
    } finally {
      setLoading(false);
    }
  }, [fetchMissingPrices, canSeeAll, token]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchRates();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRates]);

  // Rates chosen for saving, with what they would do to the prices
  const [review, setReview] = useState<RateReview | null>(null);
  const [reason, setReason] = useState('');
  const [startAt, setStartAt] = useState('');
  const [requestsKey, setRequestsKey] = useState(0);

  /** Checks the typed rates and shows their effect; nothing is saved yet. */
  const openReview = useCallback(
    async (ids: string[]) => {
      if (!canEditRates) return;
      if (!token) {
        alert('Please sign in to update rates.');
        return;
      }
      const problem = rates
        .filter((r) => ids.includes(r.id))
        .map((r) => rateError(r, edits[r.id]?.rate))
        .find(Boolean);
      if (problem) {
        alert(problem);
        return;
      }
      const changes = ids.map((id) => ({ rate_id: id, rate: parseFloat(String(edits[id].rate)) }));
      try {
        const res = await apiRequest<any>('/admin/rates/versions/preview', token, { method: 'POST', body: JSON.stringify({ changes }) });
        setReason('');
        setStartAt('');
        setReview({ ...(res.data ?? res), ids, request: changes });
      } catch (err: unknown) {
        alert(`Error updating rates: ${err instanceof Error ? err.message : 'Update failed'}`);
      }
    },
    [canEditRates, rates, edits, token],
  );

  const saveReview = async () => {
    if (!review || !token) return;
    setLoading(true);
    try {
      const res = await apiRequest<any>('/admin/rates/versions', token, {
        method: 'POST',
        body: JSON.stringify({
          changes: review.request,
          reason: reason.trim() || undefined,
          effective_from: startAt ? new Date(startAt).toISOString() : undefined,
        }),
      });
      const status = (res.data ?? res).status as 'APPLIED' | 'SCHEDULED' | 'PENDING';
      setEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !review.ids.includes(id))));
      if (gold24Rate && review.ids.includes(gold24Rate.id)) setGold24Inclusive('');
      setReview(null);
      setRequestsKey((k) => k + 1);
      await fetchRates();
      alert(
        status === 'APPLIED'
          ? 'The new rates are saved and all prices are updated.'
          : status === 'SCHEDULED'
            ? 'The new rates are planned. They start at the chosen time.'
            : 'The change is above 3%, so it waits for an Admin to approve it. The old rates stay until then.',
      );
    } catch (err: unknown) {
      alert(`Error updating rates: ${err instanceof Error ? err.message : 'Update failed'}`);
      setLoading(false);
    }
  };

  // Saving 24K typed in the table also saves the gold rates recalculated from it;
  // 24K typed in the "incl. GST" box saves on its own
  const handleUpdate = useCallback(
    (id: string) => openReview(rateIdsToSave(rates, edits, id, gold24Inclusive !== '')),
    [openReview, rates, edits, gold24Inclusive],
  );

  const handleUpdateAll = async () => {
    const ids = Object.keys(edits).filter((id) => edits[id]?.rate !== undefined && edits[id].rate !== '');
    if (ids.length === 0) {
      alert('No rates modified to update.');
      return;
    }
    await openReview(ids);
  };

  const columns = useMemo<ColumnDef<MetalRate, unknown>[]>(() => {
    const baseColumns: ColumnDef<MetalRate, unknown>[] = [
      {
        accessorKey: 'material',
        header: 'Material / Purity',
        cell: ({ row }) => (
          <div>
            <p className="font-bold text-heading text-[14px] tracking-wide">
              {row.original.material}
            </p>
            <div className="inline-flex items-center px-2 py-0.5 mt-1 rounded text-xs font-medium bg-fg/10 text-ink-300">
              {purityLabel(row.original.purity, row.original.material)}
            </div>
            {row.original.material.toUpperCase() === 'DIAMOND' && row.original.purity.toUpperCase() === 'STANDARD' && (
              <p className="text-ink-400 text-xs mt-1">Used for diamonds saved without a quality. Not shown to customers.</p>
            )}
            {Number(row.original.rate) === 0 && (
              <p className="text-ink-400 text-xs mt-1">Not in use: hidden on website and app</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'rate',
        header: 'Rate / Unit (excl. GST)',
        cell: ({ row, table }) => {
          const id = row.original.id;
          const unitLabel = formatRateUnit(row.original.unit, row.original.material, Number(row.original.rate));
          if (!canEditRates) {
            return (
              <div className="flex items-center space-x-2">
                <span className="font-semibold text-heading text-[14px]">
                  ₹{Number(row.original.rate).toLocaleString('en-IN')}
                </span>
                <span className="text-ink-400 text-[14px]">/ {unitLabel}</span>
              </div>
            );
          }

          const meta = table.options.meta as LiveRatesTableMeta | undefined;
          const currentEdit = meta?.edits[id]?.rate;
          const displayVal = currentEdit !== undefined ? currentEdit : row.original.rate;

          return (
            <div className="flex items-center space-x-3">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400 text-[14px]">
                  ₹
                </span>
                <input
                  type="number"
                  aria-label={`${row.original.material} ${purityLabel(row.original.purity, row.original.material)} rate`}
                  value={displayVal}
                  onChange={(e) => meta?.handleRateChange(row.original, e.target.value)}
                  className="w-32 bg-canvas border border-fg/10 rounded-lg pl-8 pr-3 py-2 text-[14px] text-heading focus:border-info-500 focus:ring-1 focus:ring-info-500 outline-none transition"
                />
              </div>
              <span className="text-ink-400 text-[14px]">/ {unitLabel}</span>
            </div>
          );
        },
      },
      {
        accessorKey: 'effective_from',
        header: 'Last Updated',
        cell: ({ row }) => (
          <span className="text-ink-400 text-[14px]">
            {new Date(row.original.effective_from).toLocaleString()}
          </span>
        ),
      },
    ];

    if (canEditRates) {
      baseColumns.push({
        id: 'actions',
        header: 'Actions',
        cell: ({ row, table }) => {
          const id = row.original.id;
          const meta = table.options.meta as LiveRatesTableMeta | undefined;
          const hasEdit = Boolean(meta?.edits[id]);
          return (
            <button
              type="button"
              onClick={() => void meta?.handleUpdate(id)}
              disabled={!hasEdit}
              className={`px-4 py-2 rounded-lg text-[14px] font-medium transition ${
                hasEdit
                  ? 'bg-success-500/20 text-success-400 border border-success-500/30 hover:bg-success-500/30'
                  : 'bg-fg/5 text-ink-500 cursor-not-allowed'
              }`}
            >
              Update Rate
            </button>
          );
        },
      });
    }

    return baseColumns;
  }, [canEditRates]);

  return (
    <div className="pb-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-heading mb-2">
            Live Bullion Rates {!canEditRates ? '(View)' : ''}
          </h2>
          <p className="text-ink-400 text-[14px]">
            {canEditRates
              ? 'Manage and update active metal rates across the platform.'
              : 'View current active metal and diamond rates across the platform.'}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          {canEditRates && (
            <button
              type="button"
              onClick={() => void handleUpdateAll()}
              disabled={Object.keys(edits).length === 0 || loading}
              className="flex items-center space-x-2 px-4 py-2 bg-info-600 text-on-color rounded-lg border border-transparent hover:bg-info-700 transition disabled:opacity-50 disabled:hover:bg-info-600 text-[14px]"
            >
              <Save className="w-4 h-4" />
              <span>Update All</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchRates()}
            className="flex items-center space-x-2 px-4 py-2 bg-surface-2 text-heading rounded-lg border border-fg/10 hover:bg-surface-3 transition text-[14px]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <SummaryCards
        cards={[{ label: 'Active Rates', value: rates.length, color: 'text-warning-400' }]}
      />

      {!canEditRates && (
        <div className="bg-warning-500/10 border border-warning-500/20 p-4 rounded-xl mb-6 text-warning-300 text-[14px]">
          Read-only view: Only Super Admin, Price Manager, or Branch Manager can change rates.
          {canApprovePricing && ' You can approve changes that wait below.'}
        </div>
      )}

      {canSeeAll && <RateRequests refreshKey={requestsKey} onChanged={() => void fetchRates()} />}

      {canEditRates && gold24Rate && (
        <div className="bg-inset border border-warning-500/20 rounded-xl p-5 mb-6">
          <label htmlFor="gold24-incl-gst" className="block text-[14px] font-semibold text-warning-300 mb-1">
            Gold 24K rate (incl. {gstRate}% GST)
          </label>
          <p className="text-ink-400 text-[13px] mb-3">
            Type today's 24K price with GST. It is saved without GST. Only 24K changes; 22K, 20K, 18K, 14K
            and 9K stay as they are. GST is added once, on the bill.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400 text-[14px]">₹</span>
              <input
                id="gold24-incl-gst"
                type="number"
                value={gold24Inclusive}
                onChange={(e) => handleGold24InclusiveChange(e.target.value)}
                placeholder={String(addGst(gold24Rate.rate, gstRate))}
                className="w-40 bg-canvas border border-fg/10 rounded-lg pl-8 pr-3 py-2 text-[14px] text-heading focus:border-warning-500 focus:ring-1 focus:ring-warning-500 outline-none transition"
              />
            </div>
            <span className="text-ink-400 text-[13px]">
              Saved now: ₹{Number(gold24Rate.rate).toLocaleString('en-IN')} excl. GST = ₹
              {addGst(gold24Rate.rate, gstRate).toLocaleString('en-IN')} incl. GST
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-danger-500/10 border border-danger-500/20 p-4 rounded-xl mb-8 flex items-start space-x-3 text-danger-400">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {missingPrices.length > 0 && (
        <div role="alert" className="bg-warning-500/10 border border-warning-500/20 p-4 rounded-xl mb-6 flex items-start space-x-3 text-warning-300 text-[14px]">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <p>
            Please set the price first. Products are available but the price is 0:{' '}
            <strong>
              {missingPrices.map((m) => `${m.label} (${m.products} ${m.products === 1 ? 'product' : 'products'})`).join(', ')}
            </strong>
          </p>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-info-500 animate-spin" />
        </div>
      ) : (
        <DataTable
          data={rates}
          columns={columns}
          tableName="LiveRates"
          meta={{ edits, setEdits, handleUpdate, handleRateChange }}
        />
      )}

      {review && (
        <div role="dialog" aria-modal="true" aria-labelledby="rate-review-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-surface border border-fg/10 rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4 text-[14px]">
            <h3 id="rate-review-title" className="text-[18px] font-semibold text-heading">Check before saving</h3>
            <table className="w-full text-left">
              <thead className="text-xs uppercase text-ink-400">
                <tr><th className="py-1">Rate</th><th className="py-1">Now</th><th className="py-1">New</th><th className="py-1">Change in 24 hours</th></tr>
              </thead>
              <tbody className="text-heading">
                {review.changes.map((c) => (
                  <tr key={c.rate_id}>
                    <td className="py-1">{c.label}</td>
                    <td className="py-1">₹{c.old_rate.toLocaleString('en-IN')}</td>
                    <td className="py-1 font-semibold">₹{c.new_rate.toLocaleString('en-IN')}</td>
                    <td className={`py-1 ${c.needs_approval ? 'text-warning-300 font-semibold' : 'text-ink-300'}`}>{c.percent === null ? 'First price' : `${c.percent > 0 ? '+' : ''}${c.percent}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {review.needs_approval && (
              <p role="alert" className="bg-warning-500/10 border border-warning-500/20 rounded-lg p-3 text-warning-300">
                A change above 3% waits for an Admin to approve it. The old rates stay until then.
              </p>
            )}
            <div>
              <p className="text-ink-300">
                Prices that change: <strong className="text-heading">{review.products_changed}</strong> of {review.products_on_sale} products on sale.
              </p>
              {review.examples.length > 0 && (
                <ul className="mt-2 max-h-40 overflow-y-auto divide-y divide-fg/5 text-[13px]">
                  {review.examples.map((p) => (
                    <li key={p.sku} className="py-1 flex justify-between gap-4">
                      <span className="text-ink-300">{p.sku} {p.name}</span>
                      <span className="text-heading whitespace-nowrap">₹{p.old_price.toLocaleString('en-IN')} → ₹{p.new_price.toLocaleString('en-IN')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="rate-start" className="block text-ink-400 mb-1">Start (empty = now)</label>
                <input id="rate-start" type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading" />
              </div>
              <div>
                <label htmlFor="rate-reason" className="block text-ink-400 mb-1">Reason (optional)</label>
                <input id="rate-reason" type="text" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading" />
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setReview(null)} className="px-4 py-2 rounded-lg text-ink-300 hover:text-heading">Cancel</button>
              <button type="button" disabled={loading} onClick={() => void saveReview()} className="px-5 py-2 rounded-lg bg-info-600 hover:bg-info-700 text-on-color font-semibold disabled:opacity-50">
                {review.needs_approval ? 'Send for approval' : startAt ? 'Plan rates' : 'Save rates'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
