import { useState, useEffect, useMemo, useCallback } from 'react';
import { RefreshCw, Save, AlertCircle, Loader2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { API_BASE } from '../utils/api';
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
  const canEditRates = getRolePermissionSpec(user?.role).canEditRates;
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
      const res = await fetch(`${API_BASE}/rates`);
      if (!res.ok) throw new Error('Failed to fetch rates');
      const data = await res.json();
      setRates(sortRates(data.data || data));
      void fetchMissingPrices();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch rates');
    } finally {
      setLoading(false);
    }
  }, [fetchMissingPrices]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchRates();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRates]);

  const handleUpdate = useCallback(
    async (id: string) => {
      if (!canEditRates) return;
      if (!token) {
        alert('Please sign in to update rates.');
        return;
      }

      // Saving 24K typed in the table also saves the gold rates recalculated from it;
      // 24K typed in the "incl. GST" box saves on its own
      const ids = rateIdsToSave(rates, edits, id, gold24Inclusive !== '');
      const updates = ids.map((rateId) => ({ id: rateId, rate: parseFloat(String(edits[rateId]?.rate ?? '')) }));
      const problem = rates
        .filter((r) => ids.includes(r.id))
        .map((r) => rateError(r, edits[r.id]?.rate))
        .find(Boolean);
      if (problem) {
        alert(problem);
        return;
      }

      try {
        await Promise.all(
          updates.map(async (u) => {
            const res = await fetch(`${API_BASE}/admin/rates/${u.id}`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ rate: u.rate }),
            });
            if (!res.ok) {
              const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
              throw new Error(errBody?.message || 'Failed to update rate');
            }
          }),
        );

        alert(ids.length > 1 ? 'All gold rates updated successfully!' : 'Rate updated successfully!');
        setEdits((prev) => {
          const next = { ...prev };
          ids.forEach((rateId) => delete next[rateId]);
          return next;
        });
        if (id === gold24Rate?.id) setGold24Inclusive('');
        await fetchRates();
      } catch (err: unknown) {
        alert(`Error updating rate: ${err instanceof Error ? err.message : 'Update failed'}`);
      }
    },
    [canEditRates, rates, edits, token, gold24Rate, gold24Inclusive, fetchRates],
  );

  const handleUpdateAll = async () => {
    if (!canEditRates) return;
    const idsToUpdate = Object.keys(edits).filter(
      (id) => edits[id] && edits[id].rate !== undefined && edits[id].rate !== '',
    );
    if (idsToUpdate.length === 0) {
      alert('No rates modified to update.');
      return;
    }
    if (!token) {
      alert('Please sign in to update rates.');
      return;
    }

    const problem = rates
      .filter((r) => idsToUpdate.includes(r.id))
      .map((r) => rateError(r, edits[r.id]?.rate))
      .find(Boolean);
    if (problem) {
      alert(problem);
      return;
    }

    try {
      setLoading(true);
      await Promise.all(
        idsToUpdate.map(async (id) => {
          const edit = edits[id];
          const parsedRate = parseFloat(edit.rate.toString());
          const res = await fetch(`${API_BASE}/admin/rates/${id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ rate: parsedRate }),
          });
          if (!res.ok) {
            const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
            throw new Error(errBody?.message || `Failed to update rate for ID ${id}`);
          }
        }),
      );

      alert('All rates updated successfully!');
      setEdits({});
      setGold24Inclusive('');
      await fetchRates();
    } catch (err: unknown) {
      alert(`Error updating rates: ${err instanceof Error ? err.message : 'Update failed'}`);
      setLoading(false);
    }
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
          Read-only view: Only Super Admin, Price Manager, or Branch Manager can modify live bullion
          rates.
        </div>
      )}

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
    </div>
  );
}
