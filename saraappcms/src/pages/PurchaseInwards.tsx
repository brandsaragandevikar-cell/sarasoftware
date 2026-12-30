import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, Loader2, PackagePlus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { apiRequest } from '../utils/api';
import { PurityInput } from '../components/PurityInput';
import { purityForMaterial, purityLabel } from '../utils/liveRates';
import { indiaDay, showDate } from '../utils/date';
import { askText } from '../store/askStore';
import { notify } from '../utils/notify';

interface Supplier {
  id: string;
  code: string;
  name: string;
}

interface PurchaseLineForm {
  item_name: string;
  design_code: string;
  material: string;
  purity: string;
  pieces_count: number;
  gross_weight_gm: number;
  net_gold_weight_gm: number;
  stone_weight_gm: number;
  diamond_weight_ct: number;
  huid: string;
  purchase_value: number;
}

interface PurchaseVoucher {
  id: string;
  voucherNumber: string;
  status: string;
  supplier: Supplier;
  supplierBillNumber: string;
  supplierBillDate: string;
  totalPieces: number;
  totalGrossWeightGm: number;
  totalNetWeightGm: number;
  totalStoneWeightGm: number;
  totalPurchaseValue?: number;
  acceptedByBarcodeCount: number;
  remainingInPurchaseCount: number;
  lines: Array<{
    id: string;
    lineNo: number;
    itemName: string;
    purity: string;
    piecesCount: number;
    grossWeightGm: number;
    netGoldWeightGm: number;
    stoneWeightGm: number;
    huid?: string;
    purchaseValue?: number;
    acceptedByBarcodeCount: number;
    remainingInPurchaseCount: number;
  }>;
  pieces: Array<{
    id: string;
    pieceCode: string;
    barcode?: string | null;
    itemName: string;
    purity: string;
    grossWeightGm: number;
    netGoldWeightGm: number;
    currentStatus: string;
  }>;
}

export default function PurchaseInwards() {
  const { token, user } = useAuthStore();
  const perms = getRolePermissionSpec(user?.role);

  const [vouchers, setVouchers] = useState<PurchaseVoucher[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVoucher, setSelectedVoucher] = useState<PurchaseVoucher | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [supplierId, setSupplierId] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(() => indiaDay());
  const [remarks, setRemarks] = useState('');
  const [lines, setLines] = useState<PurchaseLineForm[]>([
    {
      item_name: '22K Gold Necklace',
      design_code: '',
      material: 'GOLD',
      purity: '22K',
      pieces_count: 1,
      gross_weight_gm: 15.5,
      net_gold_weight_gm: 14.8,
      stone_weight_gm: 0.7,
      diamond_weight_ct: 0,
      huid: '',
      purchase_value: 105000,
    },
  ]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, sRes] = await Promise.all([
        apiRequest<{ data: PurchaseVoucher[] }>('/purchase-inwards', token),
        apiRequest<{ data: Supplier[] }>('/masters/suppliers?activeOnly=true', token).catch(() => ({
          data: [],
        })),
      ]);
      setVouchers(vRes.data || []);
      setSuppliers(sRes.data || []);
      if (!supplierId && sRes.data?.length) {
        setSupplierId(sRes.data[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [token, supplierId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleViewVoucher = async (id: string) => {
    try {
      const res = await apiRequest<{ data: PurchaseVoucher }>(`/purchase-inwards/${id}`, token);
      setSelectedVoucher(res.data);
    } catch (err) {
      notify.error(err, 'Failed to load voucher');
    }
  };

  const handleSubmit = async (postNow: boolean) => {
    if (!supplierId || !billNumber.trim()) {
      notify.check('Select supplier and enter supplier bill number.');
      return;
    }
    setSaving(true);
    try {
      const requestKey = `pinv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await apiRequest<{ message: string }>('/purchase-inwards', token, {
        method: 'POST',
        body: JSON.stringify({
          supplier_id: supplierId,
          supplier_bill_number: billNumber.trim(),
          supplier_bill_date: billDate,
          remarks: remarks || undefined,
          post_now: postNow,
          request_key: requestKey,
          lines,
        }),
      });
      notify.done(res.message);
      setIsCreateOpen(false);
      setBillNumber('');
      setRemarks('');
      await loadData();
    } catch (err) {
      notify.error(err, 'Failed to create Purchase Inward');
    } finally {
      setSaving(false);
    }
  };

  const handlePostDraft = async (id: string) => {
    try {
      const res = await apiRequest<{ message: string }>(`/purchase-inwards/${id}/post`, token, {
        method: 'POST',
      });
      notify.done(res.message);
      await loadData();
      if (selectedVoucher?.id === id) {
        await handleViewVoucher(id);
      }
    } catch (err) {
      notify.error(err, 'Failed to post voucher');
    }
  };

  const handleReverse = async (id: string) => {
    const reason = await askText({ title: 'Reverse this purchase?', label: 'Enter mandatory correction/reversal reason:', required: true, yes: 'Reverse', danger: true });
    if (reason === null) return;
    try {
      const res = await apiRequest<{ message: string }>(`/purchase-inwards/${id}/reverse`, token, {
        method: 'POST',
        body: JSON.stringify({ correction_reason: reason }),
      });
      notify.done(res.message);
      await loadData();
      if (selectedVoucher?.id === id) {
        await handleViewVoucher(id);
      }
    } catch (err) {
      notify.error(err, 'Reversal failed');
    }
  };

  return (
    <div className="pb-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-semibold text-heading tracking-tight">
            Purchase Inward (MAIN Gold Section)
          </h2>
          <p className="text-sm text-ink-400 mt-1">
            Record supplier purchases, auto-generate Piece IDs in MAIN Purchase, and track Barcode Department intake.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
        >
          <Plus className="w-4 h-4" />
          <span>New Purchase Inward</span>
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-gold-500 animate-spin" />
        </div>
      ) : (
        <div className="bg-surface border border-fg/10 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase text-ink-400">
              <tr>
                <th className="px-4 py-3">Voucher #</th>
                <th className="px-4 py-3">Supplier & Bill</th>
                <th className="px-4 py-3">Weights (gm)</th>
                <th className="px-4 py-3">Barcode Progress</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fg/5">
              {vouchers.map((v) => (
                <tr key={v.id} className="hover:bg-fg/[0.02]">
                  <td className="px-4 py-3 font-mono font-bold text-gold-400">{v.voucherNumber}</td>
                  <td className="px-4 py-3">
                    <p className="text-heading font-semibold">{v.supplier.name}</p>
                    <p className="text-xs text-ink-400">
                      Bill: {v.supplierBillNumber} • {showDate(v.supplierBillDate)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-ink-300">
                    <div>{v.totalPieces} pcs • Net {v.totalNetWeightGm}g</div>
                    <div className="text-xs text-ink-500">Gross {v.totalGrossWeightGm}g • Stone {v.totalStoneWeightGm}g</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-success-400 font-semibold">{v.acceptedByBarcodeCount}</span>
                    <span className="text-ink-500"> accepted / </span>
                    <span className="text-warning-300 font-semibold">{v.remainingInPurchaseCount}</span>
                    <span className="text-ink-500"> in Purchase</span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                        v.status === 'POSTED'
                          ? 'bg-success-500/10 text-success-400 border-success-500/20'
                          : v.status === 'DRAFT'
                            ? 'bg-warning-500/10 text-warning-300 border-warning-500/20'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                      }`}
                    >
                      {v.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => handleViewVoucher(v.id)}
                      className="px-2.5 py-1.5 bg-fg/5 hover:bg-fg/10 rounded-lg text-xs text-ink-200 inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> Detail
                    </button>
                    {v.status === 'DRAFT' && (
                      <button
                        type="button"
                        onClick={() => handlePostDraft(v.id)}
                        className="px-2.5 py-1.5 bg-success-600 hover:bg-success-700 rounded-lg text-xs text-on-color font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Post
                      </button>
                    )}
                    {perms.canActAsSupervisor && v.status !== 'REVERSED' && v.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => handleReverse(v.id)}
                        className="px-2.5 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 rounded-lg text-xs text-rose-300 inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reverse
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {vouchers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-ink-500">
                    No Purchase Inward vouchers yet. Create one to add pieces to MAIN Purchase.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail Modal */}
      {selectedVoucher && (
        <div className="fixed inset-0 z-50 bg-scrim/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex justify-between items-start border-b border-fg/10 pb-4">
              <div>
                <h3 className="text-xl font-bold text-heading flex items-center gap-2">
                  <PackagePlus className="w-5 h-5 text-gold-400" />
                  <span>{selectedVoucher.voucherNumber}</span>
                </h3>
                <p className="text-xs text-ink-400 mt-1">
                  Supplier: {selectedVoucher.supplier.name} • Bill: {selectedVoucher.supplierBillNumber}
                  {selectedVoucher.totalPurchaseValue !== undefined
                    ? ` • Purchase Value: ₹${selectedVoucher.totalPurchaseValue.toLocaleString('en-IN')}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVoucher(null)}
                className="text-2xl text-ink-400 hover:text-heading"
              >
                &times;
              </button>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-gold-400 mb-2">Purchase Lines</h4>
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas text-ink-400">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Item & Purity</th>
                    <th className="px-3 py-2">Pcs</th>
                    <th className="px-3 py-2">Gross / Net / Stone (gm)</th>
                    <th className="px-3 py-2">Accepted vs Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fg/5">
                  {selectedVoucher.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2">{l.lineNo}</td>
                      <td className="px-3 py-2 text-heading font-semibold">
                        {l.itemName} ({purityLabel(l.purity)})
                      </td>
                      <td className="px-3 py-2">{l.piecesCount}</td>
                      <td className="px-3 py-2">
                        {l.grossWeightGm} / {l.netGoldWeightGm} / {l.stoneWeightGm}
                      </td>
                      <td className="px-3 py-2">
                        <span className="text-success-400">{l.acceptedByBarcodeCount} accepted</span> •{' '}
                        <span className="text-warning-300">{l.remainingInPurchaseCount} in Purchase</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase text-gold-400 mb-2">
                Generated Piece IDs ({selectedVoucher.pieces.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                {selectedVoucher.pieces.map((p) => (
                  <div
                    key={p.id}
                    className="bg-canvas border border-fg/10 rounded-lg px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-mono text-gold-400 font-bold">{p.pieceCode}</span>
                      {p.barcode && <span className="ml-2 font-mono text-cyan-300">[{p.barcode}]</span>}
                      <p className="text-ink-400">
                        {p.itemName} • Net {p.netGoldWeightGm}g
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-fg/5 text-ink-200 font-mono">
                      {p.currentStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Purchase Inward Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-scrim/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6 space-y-5">
            <div className="flex justify-between items-center border-b border-fg/10 pb-4">
              <h3 className="text-lg font-bold text-heading">Create Purchase Inward</h3>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-2xl text-ink-400 hover:text-heading"
              >
                &times;
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Supplier *</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                  Supplier Bill # *
                </label>
                <input
                  type="text"
                  required
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  placeholder="SB-2026-001"
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                  Bill Date *
                </label>
                <input
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase text-gold-400">Item Lines (Weights in grams)</h4>
                <button
                  type="button"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      {
                        item_name: '',
                        design_code: '',
                        material: 'GOLD',
                        purity: '22K',
                        pieces_count: 1,
                        gross_weight_gm: 10,
                        net_gold_weight_gm: 9.5,
                        stone_weight_gm: 0.5,
                        diamond_weight_ct: 0,
                        huid: '',
                        purchase_value: 65000,
                      },
                    ])
                  }
                  className="text-xs font-semibold text-info-400 hover:text-info-300"
                >
                  + Add Line
                </button>
              </div>

              {lines.map((ln, idx) => (
                <div key={idx} className="bg-canvas border border-fg/10 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      placeholder="Item / Design Name *"
                      value={ln.item_name}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...ln, item_name: e.target.value };
                        setLines(next);
                      }}
                      className="sm:col-span-2 bg-surface border border-fg/10 rounded px-3 py-1.5 text-sm text-heading"
                    />
                    <select
                      aria-label="Material"
                      value={ln.material}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...ln, material: e.target.value, purity: purityForMaterial(e.target.value, ln.purity) };
                        setLines(next);
                      }}
                      className="bg-surface border border-fg/10 rounded px-3 py-1.5 text-sm text-heading"
                    >
                      <option value="GOLD">GOLD</option>
                      <option value="SILVER">SILVER</option>
                      <option value="PLATINUM">PLATINUM</option>
                      <option value="DIAMOND">DIAMOND</option>
                    </select>
                    <PurityInput
                      material={ln.material}
                      placeholder="Purity (22K)"
                      value={ln.purity}
                      onChange={(purity) => {
                        const next = [...lines];
                        next[idx] = { ...ln, purity: purity.toUpperCase() };
                        setLines(next);
                      }}
                      className="bg-surface border border-fg/10 rounded px-3 py-1.5 text-sm text-heading"
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-end">
                    <div>
                      <label className="block text-[11px] text-ink-400 mb-1">Pieces</label>
                      <input
                        type="number"
                        min={1}
                        value={ln.pieces_count}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...ln, pieces_count: parseInt(e.target.value, 10) || 1 };
                          setLines(next);
                        }}
                        className="w-full bg-surface border border-fg/10 rounded px-2 py-1.5 text-sm text-heading"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-ink-400 mb-1">Gross (gm)</label>
                      <input
                        type="number"
                        step="0.001"
                        value={ln.gross_weight_gm}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...ln, gross_weight_gm: parseFloat(e.target.value) || 0 };
                          setLines(next);
                        }}
                        className="w-full bg-surface border border-fg/10 rounded px-2 py-1.5 text-sm text-heading"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-ink-400 mb-1">Net Gold (gm)</label>
                      <input
                        type="number"
                        step="0.001"
                        value={ln.net_gold_weight_gm}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...ln, net_gold_weight_gm: parseFloat(e.target.value) || 0 };
                          setLines(next);
                        }}
                        className="w-full bg-surface border border-fg/10 rounded px-2 py-1.5 text-sm text-heading"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-ink-400 mb-1">Stone (gm)</label>
                      <input
                        type="number"
                        step="0.001"
                        value={ln.stone_weight_gm}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...ln, stone_weight_gm: parseFloat(e.target.value) || 0 };
                          setLines(next);
                        }}
                        className="w-full bg-surface border border-fg/10 rounded px-2 py-1.5 text-sm text-heading"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-ink-400 mb-1">Diamond (ct)</label>
                      <input
                        type="number"
                        step="0.001"
                        min={0}
                        value={ln.diamond_weight_ct}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...ln, diamond_weight_ct: parseFloat(e.target.value) || 0 };
                          setLines(next);
                        }}
                        className="w-full bg-surface border border-fg/10 rounded px-2 py-1.5 text-sm text-heading"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-ink-400 mb-1">Purchase Value (₹)</label>
                      <input
                        type="number"
                        value={ln.purchase_value}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...ln, purchase_value: parseFloat(e.target.value) || 0 };
                          setLines(next);
                        }}
                        className="w-full bg-surface border border-fg/10 rounded px-2 py-1.5 text-sm text-heading"
                      />
                    </div>
                    <div className="flex items-center gap-1 justify-end">
                      <input
                        type="text"
                        placeholder="HUID"
                        value={ln.huid}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...ln, huid: e.target.value.toUpperCase() };
                          setLines(next);
                        }}
                        className="w-24 bg-surface border border-fg/10 rounded px-2 py-1.5 text-xs text-heading font-mono"
                      />
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-2 text-danger-400 hover:bg-danger-500/10 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-fg/10">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 text-ink-400 hover:text-heading text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit(false)}
                className="px-4 py-2 bg-fg/10 hover:bg-fg/15 text-heading font-semibold rounded-xl text-sm"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit(true)}
                className="px-5 py-2 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
              >
                {saving ? 'Posting...' : 'Post Purchase Inward'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
