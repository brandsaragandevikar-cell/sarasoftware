import { useCallback, useEffect, useState } from 'react';
import { History, Loader2, Search } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { apiRequest } from '../utils/api';

interface StockSummaryData {
  totalLivePieces: number;
  totalLiveNetWeightGm: number;
  soldPiecesExcludedFromLiveStock: number;
  byStatus: Record<string, { pieces: number; grossWeightGm: number; netGoldWeightGm: number }>;
}

interface PieceRow {
  id: string;
  pieceCode: string;
  barcode?: string | null;
  itemName: string;
  purity: string;
  grossWeightGm: number;
  netGoldWeightGm: number;
  currentStatus: string;
  currentBranch?: { code: string; name: string } | null;
  currentCounter?: { code: string; name: string } | null;
  isBlockedForDispatch: boolean;
  isBlockedForBilling: boolean;
}

interface PieceHistoryPayload {
  piece: PieceRow;
  origin: {
    purchaseVoucherNumber: string;
    supplier: { name: string };
    supplierBillNumber: string;
  };
  ledger: Array<{
    id: string;
    from_status?: string | null;
    to_status: string;
    voucher_type: string;
    voucher_number: string;
    notes?: string | null;
    created_at: string;
    performed_by?: { name: string };
  }>;
}

export default function StockLedger() {
  const { token } = useAuthStore();
  const [summary, setSummary] = useState<StockSummaryData | null>(null);
  const [pieces, setPieces] = useState<PieceRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [includeSold, setIncludeSold] = useState(false);
  const [loading, setLoading] = useState(true);
  const [historyData, setHistoryData] = useState<PieceHistoryPayload | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      if (includeSold) params.set('includeSold', 'true');

      const [sumRes, pcsRes] = await Promise.all([
        apiRequest<{ data: StockSummaryData }>('/stock-ledger/summary', token),
        apiRequest<{ data: PieceRow[] }>(`/stock-ledger/pieces?${params.toString()}`, token),
      ]);
      setSummary(sumRes.data);
      setPieces(pcsRes.data || []);
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, search, includeSold]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openHistory = async (identifier: string) => {
    try {
      const res = await apiRequest<{ data: PieceHistoryPayload }>(
        `/stock-ledger/pieces/${encodeURIComponent(identifier)}/history`,
        token,
      );
      setHistoryData(res.data);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to load piece history');
    }
  };

  const statusBuckets = [
    { key: 'MAIN_PURCHASE', label: 'MAIN Purchase' },
    { key: 'MAIN_BARCODE', label: 'MAIN Barcode' },
    { key: 'IN_TRANSIT', label: 'In Transit' },
    { key: 'COUNTER_AVAILABLE', label: 'Counter Available' },
    { key: 'PENDING_BILLING', label: 'Pending Billing' },
    { key: 'DISCREPANCY_HOLD', label: 'Discrepancy Hold' },
  ];

  return (
    <div className="max-w-7xl mx-auto pb-8 space-y-6">
      <div>
        <h2 className="text-[20px] font-semibold text-white tracking-tight">
          Stock Ledger & Piece Traceability
        </h2>
        <p className="text-sm text-gray-400 mt-1">
          One piece, one current location & status. Sold pieces are excluded from live stock totals.
        </p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {statusBuckets.map((b) => {
            const stat = summary.byStatus[b.key] || { pieces: 0, netGoldWeightGm: 0 };
            return (
              <button
                key={b.key}
                type="button"
                onClick={() => setStatusFilter(statusFilter === b.key ? '' : b.key)}
                className={`text-left p-4 rounded-2xl border transition ${
                  statusFilter === b.key
                    ? 'bg-yellow-500/15 border-yellow-500/50'
                    : 'bg-[#141414] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="text-[11px] uppercase font-bold text-gray-400">{b.label}</div>
                <div className="text-2xl font-extrabold text-white mt-1">{stat.pieces}</div>
                <div className="text-xs text-yellow-400 font-mono">{stat.netGoldWeightGm}g net</div>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search by Barcode, Piece ID, Item, or HUID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#141414] border border-white/10 rounded-xl pl-9 pr-4 py-2 text-sm text-white"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-gray-300 bg-[#141414] border border-white/10 rounded-xl px-3 py-2.5">
          <input
            type="checkbox"
            checked={includeSold}
            onChange={(e) => setIncludeSold(e.target.checked)}
            className="accent-yellow-500"
          />
          <span>Include Sold ({summary?.soldPiecesExcludedFromLiveStock ?? 0})</span>
        </label>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-yellow-500 animate-spin" />
        </div>
      ) : (
        <div className="bg-[#141414] border border-white/10 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#1a1a1a] text-xs uppercase text-gray-400">
              <tr>
                <th className="px-4 py-3">Barcode / Piece ID</th>
                <th className="px-4 py-3">Item & Purity</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {pieces.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-cyan-300">{p.barcode || p.pieceCode}</div>
                    <div className="font-mono text-xs text-gray-500">{p.pieceCode}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-white font-semibold">{p.itemName}</div>
                    <div className="text-xs text-gray-400">
                      {p.purity} • Gross {p.grossWeightGm}g • Net {p.netGoldWeightGm}g
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-300 text-xs">
                    {p.currentBranch?.name || '-'} {p.currentCounter ? `• ${p.currentCounter.code}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-white/5 text-yellow-300 border border-white/10">
                      {p.currentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openHistory(p.barcode || p.pieceCode)}
                      className="px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <History className="w-3.5 h-3.5" /> Trace
                    </button>
                  </td>
                </tr>
              ))}
              {pieces.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-gray-500">
                    No matching jewellery pieces found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {historyData && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141414] border border-white/10 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex justify-between items-start border-b border-white/10 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Lifecycle Trace: {historyData.piece.barcode || historyData.piece.pieceCode}
                </h3>
                <p className="text-xs text-gray-400">
                  Origin: {historyData.origin.purchaseVoucherNumber} • {historyData.origin.supplier.name} (Bill:{' '}
                  {historyData.origin.supplierBillNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryData(null)}
                className="text-2xl text-gray-400 hover:text-white"
              >
                &times;
              </button>
            </div>

            <div className="space-y-2">
              {historyData.ledger.map((entry) => (
                <div key={entry.id} className="bg-[#0a0a0a] border border-white/10 rounded-xl p-3 text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-bold text-yellow-400">{entry.voucher_type}</span>
                    <span className="text-gray-500">
                      {new Date(entry.created_at).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="text-white">
                    {entry.from_status || 'NEW'} → <span className="text-emerald-400 font-bold">{entry.to_status}</span> •{' '}
                    <span className="font-mono text-cyan-300">{entry.voucher_number}</span>
                  </div>
                  {entry.notes && <div className="text-gray-400">{entry.notes}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
