import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  Loader2,
  Printer,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { apiRequest } from '../utils/api';
import { purityLabel } from '../utils/liveRates';
import { notify } from '../utils/notify';
import { WeightDialog } from '../components/WeightDialog';

interface PieceRow {
  id: string;
  pieceCode: string;
  barcode?: string | null;
  labelPrintCount: number;
  purchaseInwardId: string;
  purchaseInwardLineId: string;
  purchaseVoucherNumber?: string;
  itemName: string;
  material?: string;
  purity: string;
  grossWeightGm: number;
  netGoldWeightGm: number;
  stoneWeightGm: number;
  diamondWeightCt?: number;
  actualGrossWeightGm?: number | null;
  actualNetWeightGm?: number | null;
  actualStoneWeightGm?: number | null;
  makingChargePct?: number | null;
  makingChargeFixed?: number | null;
  stoneCharge?: number | null;
  productId?: string | null;
  isCatalogReady?: boolean;
  currentStatus: string;
  isBlockedForDispatch: boolean;
  blockReason?: string | null;
  product?: {
    id: string;
    sku: string;
    name: string;
    status: string;
    category?: { id: string; name: string } | null;
    collection?: { id: string; name: string } | null;
    images?: Array<{ image_url: string }>;
  } | null;
  livePrice?: number | null;
  priceBreakup?: {
    rate_per_gm: number;
    metal_value: number;
    making_charge: number;
    stone_charge: number;
    gst_rate: number;
    gst_amount: number;
    line_total: number;
  } | null;
}

interface PurchaseInwardSummary {
  id: string;
  voucherNumber: string;
  status: string;
  supplier: { name: string };
  totalPieces: number;
  remainingInPurchaseCount: number;
  pieces: PieceRow[];
}

interface CounterOption {
  id: string;
  branch_id: string;
  code: string;
  name: string;
}

interface OutwardRow {
  id: string;
  voucher_number: string;
  status: string;
  total_pieces: number;
  total_net_weight_gm: number;
  posted_at?: string;
  to_branch: { id: string; code: string; name: string };
  to_counter: { id: string; code: string; name: string };
  items: Array<{ barcode_snapshot: string; piece: { item_name: string; purity: string } }>;
}

export default function BarcodeDept() {
  const { token, user } = useAuthStore();
  const perms = getRolePermissionSpec(user?.role);
  const { branches } = useSyncedBranches();

  const [activeTab, setActiveTab] = useState<'INWARD' | 'TAGGING' | 'OUTWARD'>('INWARD');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [purchases, setPurchases] = useState<PurchaseInwardSummary[]>([]);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState('');
  const [selectedInwardPieceIds, setSelectedInwardPieceIds] = useState<string[]>([]);

  const [barcodePieces, setBarcodePieces] = useState<PieceRow[]>([]);
  const [counters, setCounters] = useState<CounterOption[]>([]);
  const [outwards, setOutwards] = useState<OutwardRow[]>([]);

  const [tagTarget, setTagTarget] = useState<PieceRow | null>(null);
  const [tagForm, setTagForm] = useState({
    actual_gross_weight_gm: 0,
    actual_net_weight_gm: 0,
    actual_stone_weight_gm: 0,
    actual_diamond_weight_ct: 0,
    /** Empty: the pricing rules decide */
    making_charge_pct: null as number | null,
    making_charge_fixed: null as number | null,
    stone_charge: 0,
    huid: '',
    mismatch_reason: '',
  });

  const [destBranchId, setDestBranchId] = useState('');
  const [destCounterId, setDestCounterId] = useState('');
  const [selectedOutwardIds, setSelectedOutwardIds] = useState<string[]>([]);
  const [weightTarget, setWeightTarget] = useState<PieceRow | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, bpRes, ctrRes, outRes] = await Promise.all([
        apiRequest<{ data: PurchaseInwardSummary[] }>('/purchase-inwards?status=POSTED', token).catch(() => ({
          data: [],
        })),
        apiRequest<{ data: PieceRow[] }>('/barcode-dept/pieces', token).catch(() => ({ data: [] })),
        apiRequest<{ data: CounterOption[] }>('/masters/counters?activeOnly=true', token).catch(() => ({
          data: [],
        })),
        apiRequest<{ data: OutwardRow[] }>('/barcode-dept/outwards', token).catch(() => ({ data: [] })),
      ]);

      const purchaseList = (pRes.data || []).filter((p) => p.remainingInPurchaseCount > 0);
      setPurchases(purchaseList);
      if (purchaseList.length > 0 && !selectedPurchaseId) {
        setSelectedPurchaseId(purchaseList[0].id);
      }

      setBarcodePieces(bpRes.data || []);
      setCounters(ctrRes.data || []);
      setOutwards(outRes.data || []);
    } finally {
      setLoading(false);
    }
  }, [token, selectedPurchaseId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedPurchaseDetail = useMemo(
    () => purchases.find((p) => p.id === selectedPurchaseId) || null,
    [purchases, selectedPurchaseId],
  );

  const [pendingPurchasePieces, setPendingPurchasePieces] = useState<PieceRow[]>([]);
  useEffect(() => {
    if (!selectedPurchaseId) {
      setPendingPurchasePieces([]);
      return;
    }
    apiRequest<{ data: PurchaseInwardSummary }>(`/purchase-inwards/${selectedPurchaseId}`, token)
      .then((res) => {
        const remaining = (res.data.pieces || []).filter((p) => p.currentStatus === 'MAIN_PURCHASE');
        setPendingPurchasePieces(remaining);
        setSelectedInwardPieceIds(remaining.map((p) => p.id));
      })
      .catch(() => setPendingPurchasePieces([]));
  }, [selectedPurchaseId, token]);

  const effectiveDestBranchId =
    destBranchId || branches.find((b) => b.code !== 'GLD')?.id || branches[0]?.id || '';
  const availableCounters = useMemo(
    () => counters.filter((c) => c.branch_id === effectiveDestBranchId),
    [counters, effectiveDestBranchId],
  );
  const effectiveDestCounterId =
    availableCounters.some((c) => c.id === destCounterId)
      ? destCounterId
      : availableCounters[0]?.id || '';

  const dispatchablePieces = useMemo(
    () =>
      barcodePieces.filter(
        (p) =>
          p.currentStatus === 'MAIN_BARCODE' &&
          Boolean(p.barcode) &&
          !p.isBlockedForDispatch &&
          Boolean(p.isCatalogReady),
      ),
    [barcodePieces],
  );

  const awaitingCatalogPieces = useMemo(
    () =>
      barcodePieces.filter(
        (p) =>
          p.currentStatus === 'MAIN_BARCODE' &&
          Boolean(p.barcode) &&
          !p.isBlockedForDispatch &&
          !p.isCatalogReady,
      ),
    [barcodePieces],
  );

  // Priced by the server with the same formula and rules as the bill
  const [modalEstimatedPrice, setModalEstimatedPrice] = useState<{
    matchedRate: number;
    metalValue: number;
    makingCharge: number;
    stoneAndDiamond: number;
    gstRate: number;
    total: number;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!tagTarget) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const metal = { material: tagTarget.material || 'GOLD', purity: tagTarget.purity || '22K' };
      const hasMaking = tagForm.making_charge_pct !== null || tagForm.making_charge_fixed !== null;
      try {
        const res = await apiRequest<any>('/pricing/product-preview', token, {
          method: 'POST',
          body: JSON.stringify({
            category_id: tagTarget.product?.category?.id,
            components: [
              { component_type: 'METAL', ...metal, weight: tagForm.actual_net_weight_gm, weight_unit: 'GM' },
              ...(tagForm.actual_diamond_weight_ct > 0
                ? [{ component_type: 'DIAMOND', weight: tagForm.actual_diamond_weight_ct, weight_unit: 'CT' }]
                : []),
              { component_type: 'STONE', fixed_charge: tagForm.stone_charge },
              ...(hasMaking
                ? [
                    {
                      component_type: 'MAKING',
                      percentage_charge: tagForm.making_charge_pct ?? 0,
                      fixed_charge: tagForm.making_charge_fixed ?? 0,
                    },
                  ]
                : []),
            ],
          }),
        });
        const data = res.data ?? res;
        const b = data.price_breakup;
        if (cancelled) return;
        setModalEstimatedPrice({
          matchedRate: data.metal_rate ?? 0,
          metalValue: b.gold,
          makingCharge: b.making,
          stoneAndDiamond: b.stone + b.diamond,
          gstRate: data.gst_rate,
          total: data.price,
          message: data.rate_missing ?? '',
        });
      } catch {
        if (!cancelled) setModalEstimatedPrice(null);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tagTarget, tagForm, token]);

  const handlePostBarcodeInward = async () => {
    if (!selectedPurchaseId || selectedInwardPieceIds.length === 0) {
      notify.check('Select at least one piece to accept into MAIN Barcode.');
      return;
    }
    setSaving(true);
    try {
      const selected = pendingPurchasePieces.filter((p) => selectedInwardPieceIds.includes(p.id));
      const res = await apiRequest<{ message: string }>('/barcode-dept/inwards', token, {
        method: 'POST',
        body: JSON.stringify({
          purchase_inward_id: selectedPurchaseId,
          post_now: true,
          request_key: `binw-${Date.now()}`,
          items: selected.map((p) => ({
            piece_id: p.id,
            received_gross_weight_gm: p.grossWeightGm,
            received_net_weight_gm: p.netGoldWeightGm,
            received_stone_weight_gm: p.stoneWeightGm,
          })),
        }),
      });
      notify.done(res.message);
      await loadAll();
    } catch (err) {
      notify.error(err, 'Barcode Inward failed');
    } finally {
      setSaving(false);
    }
  };

  const handleTagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagTarget) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string; blockedForDispatch?: boolean }>(`/barcode-dept/pieces/${tagTarget.id}/tag`, token, {
        method: 'POST',
        body: JSON.stringify({
          actual_gross_weight_gm: tagForm.actual_gross_weight_gm,
          actual_net_weight_gm: tagForm.actual_net_weight_gm,
          actual_stone_weight_gm: tagForm.actual_stone_weight_gm,
          actual_diamond_weight_ct: tagForm.actual_diamond_weight_ct,
          making_charge_pct: tagForm.making_charge_pct ?? undefined,
          making_charge_fixed: tagForm.making_charge_fixed ?? undefined,
          stone_charge: tagForm.stone_charge,
          huid: tagForm.huid || undefined,
          mismatch_reason: tagForm.mismatch_reason || undefined,
        }),
      });
      // Tagged, but a supervisor must correct the weight first: this message stays
      if (res.blockedForDispatch) notify.error(res.message);
      else notify.done(res.message);
      setTagTarget(null);
      await loadAll();
    } catch (err) {
      notify.error(err, 'Tagging failed');
    } finally {
      setSaving(false);
    }
  };

  const handleReprint = async (pieceId: string) => {
    try {
      const res = await apiRequest<{ message: string; data: { barcode: string; labelPrintCount: number } }>(
        `/barcode-dept/pieces/${pieceId}/reprint`,
        token,
        { method: 'POST' },
      );
      notify.done(res.message);
      await loadAll();
    } catch (err) {
      notify.error(err, 'Reprint failed');
    }
  };

  /** Throws when the server refuses, so the window stays open and shows why */
  const saveWeight = async (piece: PieceRow, v: { net: number; gross: number; reason: string }) => {
    const res = await apiRequest<{ message: string }>(`/barcode-dept/pieces/${piece.id}/correct-weight`, token, {
      method: 'POST',
      body: JSON.stringify({ corrected_gross_weight_gm: v.gross, corrected_net_weight_gm: v.net, reason: v.reason }),
    });
    setWeightTarget(null);
    notify.done(res.message);
    await loadAll();
  };

  const handlePostOutward = async () => {
    if (!effectiveDestBranchId || !effectiveDestCounterId || selectedOutwardIds.length === 0) {
      notify.check('Select destination branch, selling counter, and at least one tagged piece.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/barcode-dept/outwards', token, {
        method: 'POST',
        body: JSON.stringify({
          to_branch_id: effectiveDestBranchId,
          to_counter_id: effectiveDestCounterId,
          piece_ids: selectedOutwardIds,
          post_now: true,
          request_key: `bout-${Date.now()}`,
        }),
      });
      notify.done(res.message);
      setSelectedOutwardIds([]);
      await loadAll();
    } catch (err) {
      notify.error(err, 'Dispatch failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-8 space-y-6">
      <div>
        <h2 className="text-[20px] font-semibold text-heading tracking-tight">
          Barcode Department (MAIN Gold Section)
        </h2>
        <p className="text-sm text-ink-400 mt-1">
          Accept pieces from Purchase Inward, tag unique barcodes, handle weight audits, and dispatch to Branch Selling Counters.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'INWARD' as const, label: `1. Barcode Inward (${purchases.length} pending)` },
          { id: 'TAGGING' as const, label: `2. Tagging & Labels (${barcodePieces.length})` },
          { id: 'OUTWARD' as const, label: `3. Barcode Outward (${dispatchablePieces.length} ready)` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition ${
              activeTab === tab.id
                ? 'bg-gold-500 text-on-accent border-gold-500'
                : 'bg-surface text-ink-300 border-fg/10 hover:border-fg/25'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-gold-500 animate-spin" />
        </div>
      ) : activeTab === 'INWARD' ? (
        <div className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-bold uppercase text-ink-400 mb-1">
                Select Posted Purchase Inward
              </label>
              <select
                value={selectedPurchaseId}
                onChange={(e) => setSelectedPurchaseId(e.target.value)}
                className="w-full bg-canvas border border-fg/10 rounded-xl px-4 py-2.5 text-sm text-heading"
              >
                {purchases.length === 0 && <option value="">All purchase pieces received</option>}
                {purchases.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.voucherNumber} • {p.supplier.name} ({p.remainingInPurchaseCount} remaining)
                  </option>
                ))}
              </select>
            </div>
            {selectedPurchaseDetail && (
              <div className="text-xs text-ink-400 bg-canvas border border-fg/5 rounded-xl px-4 py-2.5">
                Total: <span className="text-heading font-bold">{selectedPurchaseDetail.totalPieces}</span> • Remaining in Purchase:{' '}
                <span className="text-warning-300 font-bold">{selectedPurchaseDetail.remainingInPurchaseCount}</span>
              </div>
            )}
          </div>

          {pendingPurchasePieces.length > 0 && (
            <>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {pendingPurchasePieces.map((p) => {
                  const checked = selectedInwardPieceIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer text-sm ${
                        checked
                          ? 'bg-gold-500/10 border-gold-500/40 text-heading'
                          : 'bg-canvas border-fg/10 text-ink-400'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedInwardPieceIds((prev) =>
                              prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                            )
                          }
                          className="accent-gold-500"
                        />
                        <div>
                          <span className="font-mono font-bold text-gold-400">{p.pieceCode}</span>
                          <span className="ml-2 text-heading">{p.itemName}</span>
                          <span className="ml-2 text-xs text-ink-400">({purityLabel(p.purity, p.material)})</span>
                        </div>
                      </div>
                      <span className="text-xs font-mono">
                        Gross {p.grossWeightGm}g / Net {p.netGoldWeightGm}g
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handlePostBarcodeInward}
                  className="px-5 py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm inline-flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {saving ? 'Posting...' : `Accept ${selectedInwardPieceIds.length} Piece(s) into MAIN Barcode`}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      ) : activeTab === 'TAGGING' ? (
        <div className="bg-surface border border-fg/10 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase text-ink-400">
              <tr>
                <th className="px-4 py-3">Piece ID / Barcode</th>
                <th className="px-4 py-3">Item & Purity</th>
                <th className="px-4 py-3">Expected vs Actual (gm)</th>
                <th className="px-4 py-3">Live Price & Catalog</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fg/5">
              {barcodePieces.map((p) => (
                <tr key={p.id} className="hover:bg-fg/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-gold-400">{p.pieceCode}</div>
                    <div className="font-mono text-xs text-cyan-300">
                      {p.barcode ? `${p.barcode} (Prints: ${p.labelPrintCount})` : 'Untagged'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-heading font-semibold">{p.itemName}</div>
                    <div className="text-xs text-ink-400">
                      {p.material || 'GOLD'} {purityLabel(p.purity, p.material)} • {p.purchaseVoucherNumber}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-ink-300">
                    <div>Exp: G {p.grossWeightGm}g / N {p.netGoldWeightGm}g</div>
                    <div>
                      Act: G {p.actualGrossWeightGm ?? p.grossWeightGm}g / N {p.actualNetWeightGm ?? p.netGoldWeightGm}g
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {p.livePrice ? (
                      <div className="font-bold text-gold-400">₹{p.livePrice.toLocaleString('en-IN')}</div>
                    ) : (
                      <div className="text-ink-500">—</div>
                    )}
                    {p.barcode ? (
                      p.isCatalogReady ? (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-success-500/15 text-success-300 border border-success-500/30 font-medium">
                          Catalog Ready {p.product?.category?.name ? `• ${p.product.category.name}` : ''}
                        </span>
                      ) : (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-warning-500/15 text-warning-300 border border-warning-500/30 font-medium">
                          Awaiting Product Mgr
                        </span>
                      )
                    ) : (
                      <span className="text-[11px] text-ink-500">Draft after tag</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {p.isBlockedForDispatch ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                        <AlertTriangle className="w-3.5 h-3.5" /> Blocked
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-success-500/10 text-success-400 border border-success-500/20">
                        {p.currentStatus}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {p.currentStatus === 'MAIN_BARCODE' && (
                      <button
                        type="button"
                        onClick={() => {
                          setTagTarget(p);
                          setTagForm({
                            actual_gross_weight_gm: p.actualGrossWeightGm ?? p.grossWeightGm,
                            actual_net_weight_gm: p.actualNetWeightGm ?? p.netGoldWeightGm,
                            actual_stone_weight_gm: p.actualStoneWeightGm ?? p.stoneWeightGm,
                            actual_diamond_weight_ct: p.diamondWeightCt ?? 0,
                            making_charge_pct: p.makingChargePct ?? null,
                            making_charge_fixed: p.makingChargeFixed ?? null,
                            stone_charge: p.stoneCharge ?? 0,
                            huid: '',
                            mismatch_reason: '',
                          });
                        }}
                        className="px-2.5 py-1.5 bg-info-600 hover:bg-info-700 text-on-color rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Barcode className="w-3.5 h-3.5" /> {p.barcode ? 'Verify' : 'Tag'}
                      </button>
                    )}
                    {p.barcode && (
                      <button
                        type="button"
                        onClick={() => handleReprint(p.id)}
                        className="px-2.5 py-1.5 bg-fg/10 hover:bg-fg/15 text-ink-200 rounded-lg text-xs inline-flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" /> Reprint
                      </button>
                    )}
                    {p.isBlockedForDispatch && perms.canActAsSupervisor && (
                      <button
                        type="button"
                        onClick={() => setWeightTarget(p)}
                        className="px-2.5 py-1.5 bg-warning-500/20 hover:bg-warning-500/30 text-warning-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Fix Weight
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold uppercase text-gold-400">
              Dispatch Tagged Pieces to Branch Selling Counter
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <select
                value={effectiveDestBranchId}
                onChange={(e) => setDestBranchId(e.target.value)}
                className="bg-canvas border border-fg/10 rounded-xl px-4 py-2.5 text-sm text-heading"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
              <select
                value={effectiveDestCounterId}
                onChange={(e) => setDestCounterId(e.target.value)}
                className="bg-canvas border border-fg/10 rounded-xl px-4 py-2.5 text-sm text-heading"
              >
                {availableCounters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {dispatchablePieces.map((p) => {
                const checked = selectedOutwardIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer text-sm ${
                      checked
                        ? 'bg-gold-500/10 border-gold-500/40 text-heading'
                        : 'bg-canvas border-fg/10 text-ink-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedOutwardIds((prev) =>
                            prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                          )
                        }
                        className="accent-gold-500"
                      />
                      <span className="font-mono font-bold text-cyan-300">{p.barcode}</span>
                      <span>{p.itemName}</span>
                    </div>
                    <span className="font-mono text-xs">Net {p.actualNetWeightGm ?? p.netGoldWeightGm}g</span>
                  </label>
                );
              })}
              {dispatchablePieces.length === 0 && (
                <p className="text-sm text-ink-500 py-4 text-center">
                  No catalog-ready pieces yet. Tag pieces in Tab 2, then Product Manager publishes Category/Collection/Images before outward dispatch.
                </p>
              )}
            </div>

            {awaitingCatalogPieces.length > 0 && (
              <div className="bg-warning-500/10 border border-warning-500/25 rounded-xl p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-warning-300">
                  Awaiting Product Manager Enrichment ({awaitingCatalogPieces.length})
                </div>
                <p className="text-xs text-ink-300">
                  These tagged pieces are priced and linked to draft catalog items, and will unlock for outward once Product Manager assigns Categories, Collections, Images, Recommendations &amp; publishes them.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {awaitingCatalogPieces.map((p) => (
                    <span
                      key={p.id}
                      className="px-2.5 py-1 rounded-lg bg-canvas border border-warning-500/30 text-xs font-mono text-warning-200"
                    >
                      {p.barcode} • {p.itemName} ({p.livePrice ? `₹${p.livePrice.toLocaleString('en-IN')}` : 'Priced'})
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving || selectedOutwardIds.length === 0}
                onClick={handlePostOutward}
                className="px-5 py-2.5 bg-gold-500 hover:bg-gold-400 disabled:opacity-40 text-on-accent font-bold rounded-xl text-sm inline-flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>Post Barcode Outward ({selectedOutwardIds.length})</span>
              </button>
            </div>
          </div>

          <div className="bg-surface border border-fg/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-fg/5 text-xs font-bold uppercase text-ink-400">
              Recent Barcode Outwards
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2 text-xs uppercase text-ink-400">
                <tr>
                  <th className="px-4 py-3">Voucher #</th>
                  <th className="px-4 py-3">Destination Branch & Counter</th>
                  <th className="px-4 py-3">Pieces / Net Wt</th>
                  <th className="px-4 py-3">Barcodes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-fg/5">
                {outwards.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono font-bold text-gold-400">{o.voucher_number}</td>
                    <td className="px-4 py-3 text-heading">
                      {o.to_branch.name} ({o.to_branch.code}) • {o.to_counter.code}
                    </td>
                    <td className="px-4 py-3 text-ink-300">
                      {o.total_pieces} pcs • {o.total_net_weight_gm}g
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-cyan-300">
                      {o.items.map((i) => i.barcode_snapshot).join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tagging Modal */}
      {tagTarget && (
        <div className="fixed inset-0 z-50 bg-scrim/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleTagSubmit}
            className="bg-surface border border-fg/10 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div>
              <h3 className="text-lg font-bold text-heading">
                Tag &amp; Verify Physical Weight ({tagTarget.pieceCode})
              </h3>
              <p className="text-xs text-ink-400 mt-0.5">
                {tagTarget.itemName} • {tagTarget.material || 'GOLD'} {purityLabel(tagTarget.purity, tagTarget.material)} — Pricing Engine will create/update the draft Product automatically.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-ink-400 mb-1">Actual Gross (gm)</label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={tagForm.actual_gross_weight_gm}
                  onChange={(e) =>
                    setTagForm({ ...tagForm, actual_gross_weight_gm: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-400 mb-1">Actual Net Gold (gm)</label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={tagForm.actual_net_weight_gm}
                  onChange={(e) =>
                    setTagForm({ ...tagForm, actual_net_weight_gm: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-400 mb-1">Actual Stone (gm)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={tagForm.actual_stone_weight_gm}
                  onChange={(e) =>
                    setTagForm({ ...tagForm, actual_stone_weight_gm: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-400 mb-1">Diamond (ct)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={tagForm.actual_diamond_weight_ct}
                  onChange={(e) =>
                    setTagForm({ ...tagForm, actual_diamond_weight_ct: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-400 mb-1">Making Charge (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={tagForm.making_charge_pct ?? ''}
                  placeholder="Empty = pricing rule"
                  onChange={(e) => {
                    const typed = parseFloat(e.target.value);
                    setTagForm({ ...tagForm, making_charge_pct: Number.isNaN(typed) ? null : typed });
                  }}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-400 mb-1">Stone / Extra Charge (₹)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={tagForm.stone_charge}
                  onChange={(e) =>
                    setTagForm({ ...tagForm, stone_charge: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                />
              </div>
            </div>

            {modalEstimatedPrice && (
              <div className="bg-canvas border border-gold-500/25 rounded-xl p-3 space-y-2 text-xs">
                <div className="flex justify-between items-center text-gold-400 font-bold uppercase tracking-wider">
                  <span>Live Pricing Engine Preview</span>
                  <span>Rate ₹{modalEstimatedPrice.matchedRate.toLocaleString('en-IN')}/g</span>
                </div>
                {modalEstimatedPrice.message && (
                  <p role="alert" className="text-sm text-warning-300">{modalEstimatedPrice.message}</p>
                )}
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <span className="text-ink-500 block">Metal</span>
                    <span className="text-heading font-semibold">₹{modalEstimatedPrice.metalValue.toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-ink-500 block">Making</span>
                    <span className="text-heading font-semibold">₹{modalEstimatedPrice.makingCharge.toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-ink-500 block">Stone/Dia</span>
                    <span className="text-heading font-semibold">₹{modalEstimatedPrice.stoneAndDiamond.toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-ink-500 block">Total ({modalEstimatedPrice.gstRate}% GST)</span>
                    <span className="text-gold-400 font-bold">₹{modalEstimatedPrice.total.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            )}

            <input
              type="text"
              placeholder="HUID (if stamped)"
              value={tagForm.huid}
              onChange={(e) => setTagForm({ ...tagForm, huid: e.target.value.toUpperCase() })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading font-mono"
            />
            <input
              type="text"
              placeholder="Weight mismatch note (if difference > 0.02g)"
              value={tagForm.mismatch_reason}
              onChange={(e) => setTagForm({ ...tagForm, mismatch_reason: e.target.value })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTagTarget(null)}
                className="px-4 py-2 text-sm text-ink-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-gold-500 text-on-accent font-bold rounded-xl text-sm"
              >
                {saving ? 'Tagging & Pricing...' : 'Generate Barcode, Price & Save Draft'}
              </button>
            </div>
          </form>
        </div>
      )}

      {weightTarget && (
        <WeightDialog
          net={weightTarget.actualNetWeightGm ?? weightTarget.netGoldWeightGm}
          gross={weightTarget.actualGrossWeightGm ?? weightTarget.grossWeightGm}
          onSave={(v) => saveWeight(weightTarget, v)}
          onCancel={() => setWeightTarget(null)}
        />
      )}
    </div>
  );
}
