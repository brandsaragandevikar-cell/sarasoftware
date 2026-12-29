import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, CheckCircle2, Loader2, RotateCcw, Store } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { apiRequest } from '../utils/api';
import { purityLabel } from '../utils/liveRates';
import { askText } from '../store/askStore';
import { notify } from '../utils/notify';

interface CounterOption {
  id: string;
  branch_id: string;
  code: string;
  name: string;
}

interface PendingDispatch {
  id: string;
  voucherNumber: string;
  fromBranch?: { id: string; code: string; name: string };
  toBranch: { id: string; code: string; name: string };
  toCounter: { id: string; code: string; name: string };
  expectedPieces: number;
  receivedPieces: number;
  pendingPieces: number;
  items: Array<{
    pieceId: string;
    barcode: string;
    itemName: string;
    purity: string;
    netGoldWeightGm: number;
    receiptStatus: string;
  }>;
}

interface CounterPiece {
  id: string;
  pieceCode: string;
  barcode?: string | null;
  itemName: string;
  purity: string;
  netGoldWeightGm: number;
  currentStatus: string;
}

interface CounterOutwardItemRow {
  id: string;
  piece_id: string;
  barcode_snapshot: string;
  item_status: string;
  cashier_receipt_confirmed: boolean;
  billed_invoice_id?: string | null;
  return_receipt_number?: string | null;
  return_reason?: string | null;
}

interface CounterOutwardRow {
  id: string;
  voucher_number: string;
  status: string;
  immediate_handover: boolean;
  total_pieces: number;
  total_net_weight_gm: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  counter: { code: string; name: string };
  invoices?: Array<{ id: string; invoice_number: string; status: string; total_amount: number }>;
  items: CounterOutwardItemRow[];
}

export default function SellingCounter() {
  const { token, user } = useAuthStore();
  const isGlobal = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'SUPERVISOR';
  const assignedBranches = useMemo(() => user?.assignedBranches || [], [user?.assignedBranches]);
  const { branches: rawBranches } = useSyncedBranches();

  const branches = useMemo(() => {
    if (!isGlobal && assignedBranches.length > 0) {
      const allowed = new Set(assignedBranches.map((b) => b.branchId));
      return rawBranches.filter((b) => allowed.has(b.id));
    }
    return rawBranches;
  }, [rawBranches, isGlobal, assignedBranches]);

  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedCounterId, setSelectedCounterId] = useState('');
  const [counters, setCounters] = useState<CounterOption[]>([]);
  const [pendingInwards, setPendingInwards] = useState<PendingDispatch[]>([]);
  const [availableStock, setAvailableStock] = useState<CounterPiece[]>([]);
  const [outwards, setOutwards] = useState<CounterOutwardRow[]>([]);
  const [activeTab, setActiveTab] = useState<'INWARD' | 'HANDOVER' | 'RETURNS'>('INWARD');
  const [loading, setLoading] = useState(true);

  const [scanInput, setScanInput] = useState('');
  const [handoverScanInput, setHandoverScanInput] = useState('');
  const [immediateHandover, setImmediateHandover] = useState(true);
  const [selectedAcceptBarcodes, setSelectedAcceptBarcodes] = useState<Record<string, string[]>>({});
  const [selectedOutwardBarcodes, setSelectedOutwardBarcodes] = useState<Record<string, string[]>>({});
  const [selectedHandoverIds, setSelectedHandoverIds] = useState<string[]>([]);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');

  const effectiveBranchId = useMemo(() => {
    if (selectedBranchId && branches.some((b) => b.id === selectedBranchId)) return selectedBranchId;
    return branches[0]?.id || '';
  }, [branches, selectedBranchId]);

  const branchCounters = useMemo(
    () => counters.filter((c) => c.branch_id === effectiveBranchId),
    [counters, effectiveBranchId],
  );

  const effectiveCounterId = useMemo(() => {
    if (selectedCounterId && branchCounters.some((c) => c.id === selectedCounterId)) {
      return selectedCounterId;
    }
    return branchCounters[0]?.id || '';
  }, [branchCounters, selectedCounterId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const ctrRes = await apiRequest<{ data: CounterOption[] }>('/masters/counters?activeOnly=true', token);
      setCounters(ctrRes.data || []);

      if (!effectiveBranchId) return;
      const bq = `branchId=${encodeURIComponent(effectiveBranchId)}`;
      const cq = effectiveCounterId ? `&counterId=${encodeURIComponent(effectiveCounterId)}` : '';
      const [pendRes, stkRes, outRes] = await Promise.all([
        apiRequest<{ data: PendingDispatch[] }>(`/selling-counters/pending-inwards?${bq}`, token),
        apiRequest<{ data: CounterPiece[] }>(`/selling-counters/stock?${bq}${cq}`, token),
        apiRequest<{ data: CounterOutwardRow[] }>(`/selling-counters/outwards?${bq}`, token),
      ]);
      setPendingInwards(pendRes.data || []);
      setAvailableStock(stkRes.data || []);
      setOutwards(outRes.data || []);
    } finally {
      setLoading(false);
    }
  }, [token, effectiveBranchId, effectiveCounterId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleReceive = async (dispatch: PendingDispatch) => {
    const accepted = selectedAcceptBarcodes[dispatch.id] || [];
    if (accepted.length === 0) {
      notify.check('Select or scan at least one pending barcode to accept.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/selling-counters/inwards', token, {
        method: 'POST',
        body: JSON.stringify({
          barcode_outward_id: dispatch.id,
          counter_id: effectiveCounterId || dispatch.toCounter.id,
          accepted_barcodes: accepted,
          request_key: `cinw-${dispatch.id}-${Date.now()}`,
        }),
      });
      notify.done(res.message);
      setSelectedAcceptBarcodes((prev) => ({ ...prev, [dispatch.id]: [] }));
      await loadAll();
    } catch (err) {
      notify.error(err, 'Counter Inward failed');
    }
  };

  const handleHandoverScanAdd = () => {
    const code = handoverScanInput.trim().toUpperCase();
    if (!code) return;
    const match = availableStock.find(
      (p) => (p.barcode || '').toUpperCase() === code || p.pieceCode.toUpperCase() === code,
    );
    if (!match) {
      notify.check(`Piece '${code}' is not Available at this Selling Counter.`);
      return;
    }
    if (selectedHandoverIds.includes(match.id)) notify.check(`Duplicate scan ignored: ${match.barcode || match.pieceCode}`);
    else setSelectedHandoverIds((prev) => [...prev, match.id]);
    setHandoverScanInput('');
  };

  const handleCreateHandover = async () => {
    if (!effectiveCounterId || selectedHandoverIds.length === 0) {
      notify.check('Select a Selling Counter and at least one Available piece.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>('/selling-counters/outwards', token, {
        method: 'POST',
        body: JSON.stringify({
          branch_id: effectiveBranchId,
          counter_id: effectiveCounterId,
          piece_ids: selectedHandoverIds,
          customer_name: custName || undefined,
          customer_phone: custPhone || undefined,
          immediate_handover: immediateHandover,
          request_key: `cout-${Date.now()}`,
        }),
      });
      notify.done(res.message);
      setSelectedHandoverIds([]);
      setCustName('');
      setCustPhone('');
      setImmediateHandover(true);
      await loadAll();
    } catch (err) {
      notify.error(err, 'Handover failed');
    }
  };

  const toggleOutwardBarcode = (outwardId: string, barcode: string) => {
    setSelectedOutwardBarcodes((prev) => {
      const cur = prev[outwardId] || [];
      return {
        ...prev,
        [outwardId]: cur.includes(barcode) ? cur.filter((x) => x !== barcode) : [...cur, barcode],
      };
    });
  };

  const handleConfirmCashierReceipt = async (o: CounterOutwardRow) => {
    const selected = selectedOutwardBarcodes[o.id] || [];
    const awaiting = o.items
      .filter((i) => i.item_status === 'AWAITING_CASHIER_RECEIPT')
      .map((i) => i.barcode_snapshot);
    const barcodes = selected.filter((b) => awaiting.includes(b));
    const targets = barcodes.length > 0 ? barcodes : awaiting;
    if (targets.length === 0) {
      notify.check('No pieces are awaiting Cashier receipt confirmation.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>(
        `/selling-counters/outwards/${o.id}/confirm-cashier-receipt`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ barcodes: targets }),
        },
      );
      notify.done(res.message);
      setSelectedOutwardBarcodes((prev) => ({ ...prev, [o.id]: [] }));
      await loadAll();
    } catch (err) {
      notify.error(err, 'Cashier receipt confirmation failed');
    }
  };

  const handleRequestReturn = async (o: CounterOutwardRow) => {
    const selected = selectedOutwardBarcodes[o.id] || [];
    const openBarcodes = o.items
      .filter((i) => i.item_status === 'WITH_CASHIER' || i.item_status === 'AWAITING_CASHIER_RECEIPT')
      .map((i) => i.barcode_snapshot);
    const chosenBarcodes = selected.filter((b) => openBarcodes.includes(b));
    if (openBarcodes.length === 0) {
      notify.check('No open pieces left to return on this Outward.');
      return;
    }
    const reason = await askText({
      title: 'Return pieces to the counter?',
      label: `Enter return reason (${chosenBarcodes.length > 0 ? `${chosenBarcodes.length} selected piece(s)` : 'all open pieces'}):`,
      required: true,
      yes: 'Return pieces',
    });
    if (reason === null) return;
    try {
      const res = await apiRequest<{ message: string }>(`/selling-counters/outwards/${o.id}/request-return`, token, {
        method: 'POST',
        body: JSON.stringify({
          reason,
          barcodes: chosenBarcodes.length > 0 ? chosenBarcodes : undefined,
        }),
      });
      notify.done(res.message);
      setSelectedOutwardBarcodes((prev) => ({ ...prev, [o.id]: [] }));
      await loadAll();
    } catch (err) {
      notify.error(err, 'Return request failed');
    }
  };

  const handleConfirmReturn = async (o: CounterOutwardRow) => {
    const selected = selectedOutwardBarcodes[o.id] || [];
    const returnableBarcodes = o.items
      .filter((i) => i.item_status === 'RETURN_REQUESTED' || i.item_status === 'WITH_CASHIER' || i.item_status === 'AWAITING_CASHIER_RECEIPT')
      .map((i) => i.barcode_snapshot);
    const chosenBarcodes = selected.filter((b) => returnableBarcodes.includes(b));
    try {
      const res = await apiRequest<{ message: string; returnReceiptNumber?: string }>(
        `/selling-counters/outwards/${o.id}/confirm-return`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            barcodes: chosenBarcodes.length > 0 ? chosenBarcodes : undefined,
          }),
        },
      );
      notify.done(res.message);
      setSelectedOutwardBarcodes((prev) => ({ ...prev, [o.id]: [] }));
      await loadAll();
    } catch (err) {
      notify.error(err, 'Confirm return failed');
    }
  };

  const handleBarcodeQuickSelect = (dispatch: PendingDispatch) => {
    const code = scanInput.trim().toUpperCase();
    if (!code) return;
    const match = dispatch.items.find(
      (i) => i.barcode.toUpperCase() === code && i.receiptStatus === 'PENDING',
    );
    if (!match) {
      notify.check(`Barcode '${code}' is not pending in ${dispatch.voucherNumber}`);
      return;
    }
    if (selectedAcceptBarcodes[dispatch.id]?.includes(match.barcode)) notify.check(`Duplicate scan rejected: ${match.barcode}`);
    else setSelectedAcceptBarcodes((prev) => ({ ...prev, [dispatch.id]: [...(prev[dispatch.id] || []), match.barcode] }));
    setScanInput('');
  };

  return (
    <div className="pb-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-semibold text-heading tracking-tight flex items-center gap-2">
            <Store className="w-5 h-5 text-gold-400" />
            <span>Branch Selling Counter</span>
          </h2>
          <p className="text-sm text-ink-400 mt-1">
            Select Branch Unit & Selling Counter to receive MAIN dispatches, hand over pieces to Cashier, and confirm return handovers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={effectiveBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="bg-surface border border-fg/10 rounded-xl px-3 py-2 text-sm text-heading"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
          <select
            value={effectiveCounterId}
            onChange={(e) => setSelectedCounterId(e.target.value)}
            className="bg-surface border border-fg/10 rounded-xl px-3 py-2 text-sm text-heading"
          >
            {branchCounters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'INWARD' as const, label: `Counter Inward (${pendingInwards.length} pending)` },
          { id: 'HANDOVER' as const, label: `Handover to Cashier (${availableStock.length} available)` },
          { id: 'RETURNS' as const, label: `Handover Queue & Returns (${outwards.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
              activeTab === t.id
                ? 'bg-gold-500 text-on-accent border-gold-500'
                : 'bg-surface text-ink-300 border-fg/10'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-gold-500 animate-spin" />
        </div>
      ) : activeTab === 'INWARD' ? (
        <div className="space-y-4">
          {pendingInwards.map((d) => {
            const pendingItems = d.items.filter((i) => i.receiptStatus === 'PENDING');
            const chosen = selectedAcceptBarcodes[d.id] || [];
            return (
              <div key={d.id} className="bg-surface border border-fg/10 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-gold-400 text-lg">{d.voucherNumber}</span>
                    <p className="text-xs text-ink-400">
                      From {d.fromBranch?.code || 'MAIN'} → {d.toBranch.name} ({d.toCounter.code}) •{' '}
                      {d.receivedPieces}/{d.expectedPieces} received ({d.pendingPieces} pending)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Scan barcode..."
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleBarcodeQuickSelect(d);
                          // The next scan replaces a code that was not found
                          e.currentTarget.select();
                        }
                      }}
                      className="bg-canvas border border-fg/10 rounded-lg px-3 py-1.5 text-xs text-heading font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleBarcodeQuickSelect(d)}
                      className="px-3 py-1.5 bg-info-600 text-on-color rounded-lg text-xs font-bold"
                    >
                      Scan
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {pendingItems.map((item) => {
                    const checked = chosen.includes(item.barcode);
                    return (
                      <label
                        key={item.pieceId}
                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer text-xs ${
                          checked
                            ? 'bg-success-500/10 border-success-500/40 text-heading'
                            : 'bg-canvas border-fg/10 text-ink-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedAcceptBarcodes((prev) => {
                                const cur = prev[d.id] || [];
                                return {
                                  ...prev,
                                  [d.id]: cur.includes(item.barcode)
                                    ? cur.filter((x) => x !== item.barcode)
                                    : [...cur, item.barcode],
                                };
                              })
                            }
                            className="accent-success-500"
                          />
                          <span className="font-mono font-bold text-cyan-300">{item.barcode}</span>
                          <span>{item.itemName}</span>
                        </div>
                        <span className="font-mono">{item.netGoldWeightGm}g</span>
                      </label>
                    );
                  })}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleReceive(d)}
                    className="px-4 py-2 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-xs inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Accept {chosen.length} Scanned Piece(s) into Counter</span>
                  </button>
                </div>
              </div>
            );
          })}
          {pendingInwards.length === 0 && (
            <div className="bg-surface border border-fg/10 rounded-2xl p-12 text-center text-ink-500">
              No pending Barcode Outward transfers for this branch.
            </div>
          )}
        </div>
      ) : activeTab === 'HANDOVER' ? (
        <div className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              placeholder="Customer Name (Optional)"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              className="bg-canvas border border-fg/10 rounded-xl px-4 py-2.5 text-sm text-heading"
            />
            <input
              type="tel"
              placeholder="Customer Phone (Optional)"
              value={custPhone}
              onChange={(e) => setCustPhone(e.target.value)}
              className="bg-canvas border border-fg/10 rounded-xl px-4 py-2.5 text-sm text-heading"
            />
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Scan barcode to select piece..."
                value={handoverScanInput}
                onChange={(e) => setHandoverScanInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleHandoverScanAdd();
                    // The next scan replaces a code that was not found
                    e.currentTarget.select();
                  }
                }}
                className="flex-1 bg-canvas border border-fg/10 rounded-xl px-4 py-2.5 text-sm text-heading font-mono"
              />
              <button
                type="button"
                onClick={handleHandoverScanAdd}
                className="px-3 py-2 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-semibold rounded-xl text-xs"
              >
                Scan
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-canvas border border-fg/10 text-xs">
            <span className="text-ink-400 font-semibold">Custody Mode:</span>
            <label className="inline-flex items-center gap-2 cursor-pointer text-ink-200">
              <input
                type="radio"
                checked={immediateHandover}
                onChange={() => setImmediateHandover(true)}
                className="accent-gold-500"
              />
              <span>Immediate Handover (Custody moves to Cashier now)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-ink-200">
              <input
                type="radio"
                checked={!immediateHandover}
                onChange={() => setImmediateHandover(false)}
                className="accent-gold-500"
              />
              <span>Deferred Receipt (Cashier must scan & confirm receipt before billing)</span>
            </label>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {availableStock.map((p) => {
              const checked = selectedHandoverIds.includes(p.id);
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
                        setSelectedHandoverIds((prev) =>
                          prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                        )
                      }
                      className="accent-gold-500"
                    />
                    <span className="font-mono font-bold text-cyan-300">{p.barcode || p.pieceCode}</span>
                    <span>{p.itemName}</span>
                    <span className="text-xs text-ink-400">({purityLabel(p.purity)})</span>
                  </div>
                  <span className="font-mono text-xs">{p.netGoldWeightGm}g</span>
                </label>
              );
            })}
            {availableStock.length === 0 && (
              <p className="text-center text-ink-500 py-6">No Available pieces at this Selling Counter.</p>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={selectedHandoverIds.length === 0}
              onClick={handleCreateHandover}
              className="px-5 py-2.5 bg-gold-500 hover:bg-gold-400 disabled:opacity-40 text-on-accent font-bold rounded-xl text-sm inline-flex items-center gap-2"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>
                {immediateHandover
                  ? `Post Outward & Hand Over ${selectedHandoverIds.length} Piece(s) to Cashier`
                  : `Post Billing Ref (${selectedHandoverIds.length} Piece(s) Awaiting Cashier Scan)`}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-surface border border-fg/10 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase text-ink-400">
              <tr>
                <th className="px-4 py-3">Outward #</th>
                <th className="px-4 py-3">Counter & Customer</th>
                <th className="px-4 py-3">Piece-wise Custody, Invoices & Returns</th>
                <th className="px-4 py-3">Voucher Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fg/5">
              {outwards.map((o) => {
                const selectedBarcodes = selectedOutwardBarcodes[o.id] || [];
                const hasAwaiting = o.items.some((i) => i.item_status === 'AWAITING_CASHIER_RECEIPT');
                const hasOpen = o.items.some(
                  (i) => i.item_status === 'WITH_CASHIER' || i.item_status === 'AWAITING_CASHIER_RECEIPT',
                );
                const hasReturnable = o.items.some(
                  (i) =>
                    i.item_status === 'RETURN_REQUESTED' ||
                    i.item_status === 'WITH_CASHIER' ||
                    i.item_status === 'AWAITING_CASHIER_RECEIPT',
                );
                const invoiceById = new Map((o.invoices || []).map((inv) => [inv.id, inv.invoice_number]));

                return (
                  <tr key={o.id}>
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono font-bold text-gold-400">{o.voucher_number}</div>
                      <div className="text-[11px] text-ink-500 mt-0.5">
                        {o.immediate_handover ? 'Immediate Handover' : 'Deferred Receipt'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-300 align-top">
                      <div>{o.counter.name} ({o.counter.code})</div>
                      <div className="text-xs text-ink-500">
                        {o.customer_name || 'Walk-in'} {o.customer_phone || ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top space-y-1.5">
                      {o.items.map((item) => {
                        const actionable = item.item_status !== 'BILLED' && item.item_status !== 'RETURNED';
                        const checked = selectedBarcodes.includes(item.barcode_snapshot);
                        const linkedInv = item.billed_invoice_id
                          ? invoiceById.get(item.billed_invoice_id)
                          : undefined;
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center gap-2 text-xs bg-canvas border border-fg/10 rounded-lg px-2.5 py-1.5"
                          >
                            {actionable && (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleOutwardBarcode(o.id, item.barcode_snapshot)}
                                className="accent-gold-500"
                              />
                            )}
                            <span className="font-mono font-bold text-cyan-300">{item.barcode_snapshot}</span>
                            <span className="px-1.5 py-0.5 rounded bg-fg/10 text-[10px] font-mono text-ink-200">
                              {item.item_status}
                            </span>
                            {linkedInv && (
                              <span className="text-[10px] font-mono text-success-400">
                                Inv: {linkedInv}
                              </span>
                            )}
                            {item.return_receipt_number && (
                              <span className="text-[10px] font-mono text-warning-300">
                                Return: {item.return_receipt_number}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-heading align-top">{o.status}</td>
                    <td className="px-4 py-3 text-right align-top">
                      <div className="flex flex-col items-end gap-1.5">
                        {hasAwaiting && (
                          <button
                            type="button"
                            onClick={() => handleConfirmCashierReceipt(o)}
                            className="px-2.5 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 rounded-lg text-xs inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Cashier Scan
                          </button>
                        )}
                        {hasOpen && (
                          <button
                            type="button"
                            onClick={() => handleRequestReturn(o)}
                            className="px-2.5 py-1.5 bg-warning-500/15 hover:bg-warning-500/25 text-warning-300 rounded-lg text-xs inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Record Return Handover
                          </button>
                        )}
                        {hasReturnable && (
                          <button
                            type="button"
                            onClick={() => handleConfirmReturn(o)}
                            className="px-2.5 py-1.5 bg-success-600 hover:bg-success-700 text-on-color rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Physical Return
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
