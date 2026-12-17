import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Receipt,
  Loader2,
  AlertCircle,
  Search,
  Trash2,
  MapPin,
  CheckCircle2,
  Printer,
  MessageCircle,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { apiRequest, downloadAuthorizedPdf, API_BASE } from '../utils/api';
import {
  formatIndianPhone,
  INDIAN_MOBILE_ERROR,
  isValidIndianMobile,
  normalizeIndianPhone,
} from '../utils/phone';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { PurityInput } from '../components/PurityInput';
import { purityForMaterial } from '../utils/liveRates';

interface BranchOption {
  id: string;
  code: string;
  name: string;
  city?: string;
}

interface WhatsAppDeliveryRow {
  id: string;
  recipientPhone: string;
  status: string;
  attemptNumber: number;
  failureReason?: string | null;
  createdAt: string;
}

interface InvoiceReversalRow {
  id: string;
  reversalNumber: string;
  reason: string;
  restockDecision: string;
}

interface BillingQueueOutward {
  id: string;
  voucher_number: string;
  branch_id: string;
  status: string;
  immediate_handover: boolean;
  customer_name?: string | null;
  customer_phone?: string | null;
  total_pieces: number;
  total_net_weight_gm: number;
  branch: { id: string; code: string; name: string };
  counter: { id: string; code: string; name: string };
  items: Array<{
    id: string;
    piece_id: string;
    barcode_snapshot: string;
    item_status: string;
    cashier_receipt_confirmed: boolean;
    billed_invoice_id?: string | null;
    return_receipt_number?: string | null;
    piece: {
      id: string;
      barcode?: string | null;
      item_name: string;
      material: string;
      purity: string;
      gross_weight_gm: number;
      net_gold_weight_gm: number;
      actual_net_weight_gm?: number | null;
      diamond_weight_ct?: number;
      making_charge_pct?: number | null;
      making_charge_fixed?: number | null;
      stone_charge?: number | null;
      product_id?: string | null;
      pending_invoice_id?: string | null;
      product?: {
        id: string;
        sku: string;
        name: string;
        category?: { name: string } | null;
        components?: Array<{
          component_type: string;
          weight?: number | null;
          fixed_charge?: number | null;
          percentage_charge?: number | null;
        }>;
      } | null;
    };
  }>;
}

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  purchasedAt: string;
  status: string;
  isFinalized?: boolean;
  printCount?: number;
  subtotal?: number;
  makingChargesTotal?: number;
  stoneChargesTotal?: number;
  discountAmount?: number;
  discountPercent?: number;
  gstAmount?: number;
  schemeRedeemedAmount?: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  totalGoldWeightGm: number;
  branch: BranchOption;
  customer?: { id: string; fullName: string; phone: string };
  salesExecutive?: { name: string } | null;
  preparedBy?: { name: string; employeeCode?: string | null } | null;
  cashier?: { name: string } | null;
  discountAppliedBy?: { name: string; role?: string } | null;
  items: Array<{
    id: string;
    pieceId?: string | null;
    barcode?: string | null;
    itemName: string;
    sku?: string | null;
    material: string;
    purity: string;
    grossWeightGm?: number;
    netWeightGm: number;
    ratePerGm?: number;
    makingCharge?: number;
    discountAmount?: number;
    quantity: number;
    lineTotal: number;
  }>;
  whatsappDeliveries?: WhatsAppDeliveryRow[];
  reversals?: InvoiceReversalRow[];
}

interface ItemDraft {
  piece_id?: string;
  barcode?: string;
  product_id?: string;
  category_name?: string;
  item_name: string;
  sku: string;
  material: string;
  purity: string;
  quantity: number;
  gross_weight_gm?: number;
  net_weight_gm: number;
  diamond_weight_ct?: number;
  rate_per_gm: number;
  making_charge_percent: number;
  stone_charge: number;
  discount_amount: number;
}

interface ActivePricingRate {
  material: string;
  purity: string;
  ratePerBaseUnit: number;
}

interface EffectiveBillingPolicy {
  default_gst_rate: number;
  rounding_mode: string;
  default_making_charge_pct: number;
  cashier_max_discount_pct: number;
  allow_manual_rate_override: boolean;
}

const DEFAULT_BILLING_POLICY: EffectiveBillingPolicy = {
  default_gst_rate: 3,
  rounding_mode: 'NEAREST_RUPEE',
  default_making_charge_pct: 12,
  cashier_max_discount_pct: 5,
  allow_manual_rate_override: true,
};


export default function Invoices() {
  const { token, user } = useAuthStore();
  const perms = getRolePermissionSpec(user?.role);
  const isGlobal = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const isSalesExec = user?.role === 'SALES_EXECUTIVE';
  const hasSpecialDayBilling =
    isSalesExec && Boolean(user?.specialPermissions?.includes('SPECIAL_DAY_BILLING'));
  const isCashierOrAbove =
    !isSalesExec &&
    ['SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER', 'CASHIER'].includes(user?.role || '');
  const isManagerOrAbove = ['SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER'].includes(
    user?.role || '',
  );
  const assignedBranches = useMemo(() => user?.assignedBranches || [], [user?.assignedBranches]);

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [billingQueue, setBillingQueue] = useState<BillingQueueOutward[]>([]);
  const [liveRates, setLiveRates] = useState<ActivePricingRate[]>([]);
  const [activeBillingPolicy, setActiveBillingPolicy] =
    useState<EffectiveBillingPolicy>(DEFAULT_BILLING_POLICY);
  const [serverPreview, setServerPreview] = useState<{
    preDiscountTotal: number;
    totalDiscount: number;
    effectivePct: number;
    gstTotal: number;
    roundingAmount: number;
    estimatedTotal: number;
    gstRate: number;
  } | null>(null);
  // "Set the price first" text when an item's Live Rate is 0
  const [previewMessage, setPreviewMessage] = useState('');
  const cashierMaxDiscountPct = activeBillingPolicy.cashier_max_discount_pct ?? 5;
  const canOverrideRate =
    activeBillingPolicy.allow_manual_rate_override || isManagerOrAbove;
  const [selectedQueueBarcodes, setSelectedQueueBarcodes] = useState<Record<string, string[]>>({});
  const [queueScanInput, setQueueScanInput] = useState<Record<string, string>>({});
  const { branches: rawBranches, refreshBranches } = useSyncedBranches();
  const branches = useMemo(() => {
    if (!isGlobal && assignedBranches.length > 0) {
      const allowedSet = new Set(assignedBranches.map((b) => b.branchId));
      return rawBranches.filter((b) => allowedSet.has(b.id));
    }
    return rawBranches;
  }, [rawBranches, isGlobal, assignedBranches]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [branchFilter, setBranchFilter] = useState('');

  // Create / Edit Pending / Finalize Pending Invoice Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'CREATE' | 'EDIT_PENDING' | 'FINALIZE_PENDING'>('CREATE');
  const [activePendingInvoice, setActivePendingInvoice] = useState<InvoiceRow | null>(null);
  const [activeOutwardId, setActiveOutwardId] = useState<string | undefined>(undefined);
  const [discountPercentInput, setDiscountPercentInput] = useState<string>('');
  const [schemeIdInput, setSchemeIdInput] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<string | null>(null);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerId, setCustomerId] = useState<string | undefined>(undefined);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'>('UPI');
  const [txnRef, setTxnRef] = useState('');
  const [useSplitPayments, setUseSplitPayments] = useState(false);
  const [paymentSplits, setPaymentSplits] = useState<
    Array<{ payment_mode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'; amount: string; transaction_reference: string }>
  >([
    { payment_mode: 'CASH', amount: '', transaction_reference: '' },
    { payment_mode: 'UPI', amount: '', transaction_reference: '' },
  ]);
  const [remarks, setRemarks] = useState('');
  const [waModalInvoice, setWaModalInvoice] = useState<InvoiceRow | null>(null);
  const [waPhoneInput, setWaPhoneInput] = useState('');
  const [waSending, setWaSending] = useState(false);
  const [items, setItems] = useState<ItemDraft[]>([
    {
      item_name: '22K Gold Jewellery',
      sku: '',
      material: 'GOLD',
      purity: '22K',
      quantity: 1,
      net_weight_gm: 10,
      rate_per_gm: 7100,
      making_charge_percent: 12,
      stone_charge: 0,
      discount_amount: 0,
    },
  ]);

  const effectiveBranchId = useMemo(() => {
    if (selectedBranchId && branches.some((b) => b.id === selectedBranchId)) {
      return selectedBranchId;
    }
    return branches[0]?.id || '';
  }, [branches, selectedBranchId]);

  const resolveLiveRate = useCallback(
    (material: string, purity: string, ratesSource: ActivePricingRate[] = liveRates): number => {
      const mat = (material || 'GOLD').trim().toUpperCase();
      const pur = (purity || '22K').trim().toUpperCase();
      const exact = ratesSource.find(
        (r) => r.material.toUpperCase() === mat && r.purity.toUpperCase() === pur,
      );
      if (exact) return exact.ratePerBaseUnit;
      if (mat === 'DIAMOND') {
        const anyDiamond = ratesSource.find((r) => r.material.toUpperCase() === 'DIAMOND');
        if (anyDiamond) return anyDiamond.ratePerBaseUnit;
      }
      return mat === 'GOLD' && pur === '22K' ? 7100 : 0;
    },
    [liveRates],
  );

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = branchFilter ? `?branchId=${encodeURIComponent(branchFilter)}` : '';
      const [invRes, queueRes, pricingRes] = await Promise.all([
        fetch(`${API_BASE}/invoices${qs}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_BASE}/invoices/billing-queue${qs}`, {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null),
        fetch(`${API_BASE}/pricing/config${qs}`, {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null),
      ]);
      if (!invRes.ok) {
        const err = await invRes.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to load invoices');
      }
      const invJson = await invRes.json();
      setInvoices(invJson.data || []);
      if (queueRes && queueRes.ok) {
        const qJson = await queueRes.json().catch(() => ({ data: [] }));
        setBillingQueue(qJson.data || []);
      }
      if (pricingRes && pricingRes.ok) {
        const pJson = await pricingRes.json().catch(() => ({ data: null }));
        const payload = pJson.data || pJson;
        if (Array.isArray(payload?.rates)) {
          setLiveRates(payload.rates);
        }
        if (payload?.billingConfig) {
          setActiveBillingPolicy({
            default_gst_rate: payload.billingConfig.default_gst_rate ?? 3,
            rounding_mode: payload.billingConfig.rounding_mode ?? 'NEAREST_RUPEE',
            default_making_charge_pct: payload.billingConfig.default_making_charge_pct ?? 12,
            cashier_max_discount_pct: payload.billingConfig.cashier_max_discount_pct ?? 5,
            allow_manual_rate_override:
              payload.billingConfig.allow_manual_rate_override ?? true,
          });
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [token, branchFilter]);

  useEffect(() => {
    if (!token || !effectiveBranchId) return;
    let active = true;
    fetch(`${API_BASE}/pricing/config?branchId=${encodeURIComponent(effectiveBranchId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const payload = json.data || json;
        if (Array.isArray(payload?.rates)) setLiveRates(payload.rates);
        if (payload?.billingConfig) {
          setActiveBillingPolicy({
            default_gst_rate: payload.billingConfig.default_gst_rate ?? 3,
            rounding_mode: payload.billingConfig.rounding_mode ?? 'NEAREST_RUPEE',
            default_making_charge_pct: payload.billingConfig.default_making_charge_pct ?? 12,
            cashier_max_discount_pct: payload.billingConfig.cashier_max_discount_pct ?? 5,
            allow_manual_rate_override:
              payload.billingConfig.allow_manual_rate_override ?? true,
          });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token, effectiveBranchId]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      await Promise.resolve();
      if (active) await fetchInvoices();
    };
    void load();
    return () => {
      active = false;
    };
  }, [token, fetchInvoices]);

  const handleLookupPhone = async () => {
    if (!customerPhone.trim()) return;
    setLookupStatus('Searching...');
    try {
      const res = await fetch(
        `${API_BASE}/customers/lookup?phone=${encodeURIComponent(customerPhone.trim())}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const data = await res.json();
      if (data.found && data.data) {
        setCustomerId(data.data.id);
        setCustomerName(data.data.fullName || '');
        const taxBadges = [
          data.data.gstNumber ? `GSTIN: ${data.data.gstNumber}` : '',
          data.data.panNumber ? `PAN: ${data.data.panNumber}` : '',
        ]
          .filter(Boolean)
          .join(' • ');
        setLookupStatus(
          `Existing patron found: ${data.data.fullName} (${data.data.schemesCount} schemes, ${data.data.invoicesCount} bills)${taxBadges ? ` • ${taxBadges}` : ''}`,
        );
      } else {
        setCustomerId(undefined);
        setLookupStatus('New walk-in customer — will be registered automatically on bill creation.');
      }
    } catch {
      setLookupStatus('Lookup unavailable');
    }
  };

  useEffect(() => {
    if (!token || !isModalOpen || items.length === 0) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const parsedDiscountPct =
          !isSalesExec && discountPercentInput.trim() !== ''
            ? parseFloat(discountPercentInput)
            : undefined;
        const res = await fetch(`${API_BASE}/pricing/preview`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            branch_id: effectiveBranchId || undefined,
            discount_percent: Number.isFinite(parsedDiscountPct) ? parsedDiscountPct : undefined,
            items: items.map((it) => ({
              piece_id: it.piece_id,
              product_id: it.product_id,
              item_name: it.item_name,
              material: it.material,
              purity: it.purity,
              quantity: it.quantity || 1,
              gross_weight_gm: it.gross_weight_gm,
              net_weight_gm: it.net_weight_gm,
              diamond_weight_ct: it.diamond_weight_ct || 0,
              rate_per_gm: it.rate_per_gm,
              making_charge_percent: it.making_charge_percent,
              stone_charge: it.stone_charge || 0,
              discount_amount: isSalesExec ? 0 : it.discount_amount || 0,
            })),
          }),
        });
        if (cancelled) return;
        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as { message?: unknown } | null;
          const message = typeof errBody?.message === 'string' ? errBody.message : '';
          if (!cancelled) setPreviewMessage(/set the price first/i.test(message) ? message : '');
          return;
        }
        setPreviewMessage('');
        const json = await res.json();
        const data = json.data || json;
        if (!cancelled && data && typeof data.grossBillTotal === 'number') {
          const preDisc = data.preDiscountTotal || 0;
          const totalDisc = data.discountTotal || 0;
          const effectivePct =
            preDisc > 0 ? Number(((totalDisc / preDisc) * 100).toFixed(2)) : 0;
          setServerPreview({
            preDiscountTotal: preDisc,
            totalDiscount: totalDisc,
            effectivePct,
            gstTotal: data.gstTotal || 0,
            roundingAmount: data.roundingAmount || 0,
            estimatedTotal: data.grossBillTotal,
            gstRate: data.billingConfig?.default_gst_rate ?? activeBillingPolicy.default_gst_rate,
          });
        }
      } catch {
        // Keep local policy estimate when preview network call fails
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    token,
    isModalOpen,
    items,
    discountPercentInput,
    effectiveBranchId,
    isSalesExec,
    activeBillingPolicy.default_gst_rate,
  ]);

  const localEstimatedSummary = useMemo(() => {
    const pct = discountPercentInput.trim() ? parseFloat(discountPercentInput) || 0 : undefined;
    const gstRate = activeBillingPolicy.default_gst_rate ?? 3;
    let preDiscountTotal = 0;
    let totalDiscount = 0;
    let gstTotal = 0;
    let rawTotal = 0;

    for (const it of items) {
      const metal = Math.round(it.net_weight_gm * it.rate_per_gm * (it.quantity || 1));
      const making = Math.round((metal * (it.making_charge_percent || 0)) / 100);
      const base = metal + making + (it.stone_charge || 0);
      const disc = pct !== undefined ? Math.round((base * pct) / 100) : Math.round(it.discount_amount || 0);
      const taxable = Math.max(0, base - disc);
      const gst = Math.round((taxable * gstRate) / 100);
      preDiscountTotal += base;
      totalDiscount += disc;
      gstTotal += gst;
      rawTotal += taxable + gst;
    }

    let roundedTotal = rawTotal;
    if (activeBillingPolicy.rounding_mode === 'ROUND_UP') roundedTotal = Math.ceil(rawTotal);
    else if (activeBillingPolicy.rounding_mode === 'ROUND_DOWN') roundedTotal = Math.floor(rawTotal);
    else if (activeBillingPolicy.rounding_mode === 'NONE') roundedTotal = Number(rawTotal.toFixed(2));
    else roundedTotal = Math.round(rawTotal);

    const effectivePct =
      preDiscountTotal > 0 ? Number(((totalDiscount / preDiscountTotal) * 100).toFixed(2)) : 0;
    return {
      preDiscountTotal,
      totalDiscount,
      effectivePct,
      gstTotal,
      roundingAmount: Number((roundedTotal - rawTotal).toFixed(2)),
      estimatedTotal: roundedTotal,
      gstRate,
    };
  }, [items, discountPercentInput, activeBillingPolicy]);

  const estimatedSummary =
    isModalOpen && items.length > 0 && serverPreview ? serverPreview : localEstimatedSummary;

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId && customerPhone.trim() && !isValidIndianMobile(customerPhone)) {
      alert(INDIAN_MOBILE_ERROR);
      return;
    }
    setSaving(true);
    try {
      const parsedDiscountPct =
        !isSalesExec && discountPercentInput.trim() !== ''
          ? parseFloat(discountPercentInput)
          : undefined;
      const sanitizedItems = isSalesExec
        ? items.map((it) => ({ ...it, discount_amount: 0 }))
        : items;

      let paymentPayload: Record<string, unknown> = {};
      if (!isSalesExec && modalMode !== 'EDIT_PENDING') {
        if (useSplitPayments) {
          const validSplits = paymentSplits
            .map((s) => ({
              payment_mode: s.payment_mode,
              amount: parseFloat(s.amount) || 0,
              ...(s.transaction_reference.trim()
                ? { transaction_reference: s.transaction_reference.trim() }
                : {}),
            }))
            .filter((s) => s.amount > 0);
          if (validSplits.length === 0) {
            alert('Enter at least one split payment amount greater than ₹0.');
            setSaving(false);
            return;
          }
          paymentPayload = { payments: validSplits };
        } else {
          paymentPayload = {
            payment_mode: paymentMode,
            transaction_reference: txnRef || undefined,
          };
        }
      }

      let url = `${API_BASE}/invoices`;
      let method = 'POST';
      let payload: Record<string, unknown>;

      if (modalMode === 'EDIT_PENDING' && activePendingInvoice) {
        url = `${API_BASE}/invoices/${activePendingInvoice.id}/pending`;
        method = 'PATCH';
        payload = {
          customer_id: customerId,
          customer_phone: customerPhone.trim() ? normalizeIndianPhone(customerPhone) : undefined,
          customer_name: customerName || undefined,
          discount_percent: parsedDiscountPct,
          scheme_id: schemeIdInput.trim() || undefined,
          remarks: remarks || undefined,
          items: sanitizedItems,
        };
      } else if (modalMode === 'FINALIZE_PENDING' && activePendingInvoice) {
        url = `${API_BASE}/invoices/${activePendingInvoice.id}/finalize`;
        method = 'POST';
        payload = {
          request_key: `fin-${activePendingInvoice.id}-${Date.now()}`,
          customer_id: customerId,
          customer_phone: customerPhone.trim() ? normalizeIndianPhone(customerPhone) : undefined,
          customer_name: customerName || undefined,
          discount_percent: parsedDiscountPct,
          scheme_id: schemeIdInput.trim() || undefined,
          ...paymentPayload,
          remarks: remarks || undefined,
          items: sanitizedItems,
        };
      } else {
        payload = {
          branch_id: effectiveBranchId,
          selling_counter_outward_id: activeOutwardId,
          request_key: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          customer_id: customerId,
          customer_phone: customerPhone.trim() ? normalizeIndianPhone(customerPhone) : undefined,
          customer_name: customerName || undefined,
          ...(isSalesExec
            ? {}
            : {
              discount_percent: parsedDiscountPct,
              scheme_id: schemeIdInput.trim() || undefined,
              ...paymentPayload,
            }),
          remarks: remarks || undefined,
          items: sanitizedItems,
        };
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Operation failed');
      alert(data.message || 'Invoice saved');
      setIsModalOpen(false);
      setModalMode('CREATE');
      setActivePendingInvoice(null);
      setActiveOutwardId(undefined);
      setCustomerId(undefined);
      setCustomerPhone('');
      setCustomerName('');
      setLookupStatus(null);
      setDiscountPercentInput('');
      setSchemeIdInput('');
      setUseSplitPayments(false);
      setTxnRef('');
      setRemarks('');
      await fetchInvoices();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleQueueBarcode = (outwardId: string, barcode: string) => {
    setSelectedQueueBarcodes((prev) => {
      const cur = prev[outwardId] || [];
      return {
        ...prev,
        [outwardId]: cur.includes(barcode) ? cur.filter((b) => b !== barcode) : [...cur, barcode],
      };
    });
  };

  const handleQueueConfirmReceipt = async (outward: BillingQueueOutward) => {
    const typed = (queueScanInput[outward.id] || '').trim().toUpperCase();
    const awaiting = outward.items
      .filter((i) => i.item_status === 'AWAITING_CASHIER_RECEIPT')
      .map((i) => i.barcode_snapshot);
    const checked = (selectedQueueBarcodes[outward.id] || []).filter((b) => awaiting.includes(b));
    const barcodes = typed ? [typed] : checked.length > 0 ? checked : awaiting;
    if (barcodes.length === 0) {
      alert('Scan or select at least one pending barcode to confirm Cashier receipt.');
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>(
        `/selling-counters/outwards/${outward.id}/confirm-cashier-receipt`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ barcodes }),
        },
      );
      alert(res.message);
      setQueueScanInput((prev) => ({ ...prev, [outward.id]: '' }));
      setSelectedQueueBarcodes((prev) => ({ ...prev, [outward.id]: [] }));
      await fetchInvoices();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Cashier receipt confirmation failed');
    }
  };

  const handleQueueRequestReturn = async (outward: BillingQueueOutward) => {
    const openItems = outward.items.filter(
      (i) => i.item_status === 'WITH_CASHIER' || i.item_status === 'AWAITING_CASHIER_RECEIPT',
    );
    if (openItems.length === 0) return;
    const openCodes = openItems.map((i) => i.barcode_snapshot);
    const checkedCodes = (selectedQueueBarcodes[outward.id] || []).filter((b) => openCodes.includes(b));
    const reason = prompt(
      `Enter return reason for ${checkedCodes.length > 0 ? `${checkedCodes.length} selected piece(s)` : `all ${openCodes.length} open piece(s)`}:`,
    );
    if (!reason?.trim()) return;
    try {
      const res = await apiRequest<{ message: string }>(
        `/selling-counters/outwards/${outward.id}/request-return`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            reason: reason.trim(),
            barcodes: checkedCodes.length > 0 ? checkedCodes : undefined,
          }),
        },
      );
      alert(res.message);
      setSelectedQueueBarcodes((prev) => ({ ...prev, [outward.id]: [] }));
      await fetchInvoices();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Return handover request failed');
    }
  };

  const openBillingFromOutward = (outward: BillingQueueOutward) => {
    if (isSalesExec && !hasSpecialDayBilling) {
      alert('Special-Day Billing permission is OFF. Ask Super Admin to enable it first.');
      return;
    }

    const eligibleItems = outward.items.filter((i) => {
      if (i.piece.pending_invoice_id) return false;
      if (isSalesExec) {
        return i.item_status === 'WITH_CASHIER' || i.item_status === 'AWAITING_CASHIER_RECEIPT';
      }
      return i.item_status === 'WITH_CASHIER' && i.cashier_receipt_confirmed;
    });

    if (eligibleItems.length === 0) {
      alert(
        isSalesExec
          ? 'No unreserved open pieces found on this Selling Counter Outward.'
          : 'Cashier must scan and confirm physical receipt of unreserved pieces before billing.',
      );
      return;
    }

    const checked = selectedQueueBarcodes[outward.id] || [];
    const selectedEligible = eligibleItems.filter((i) =>
      checked.includes(i.barcode_snapshot) || checked.includes(i.piece.barcode || ''),
    );
    const itemsToBill = selectedEligible.length > 0 ? selectedEligible : eligibleItems;

    setModalMode('CREATE');
    setActivePendingInvoice(null);
    setActiveOutwardId(outward.id);
    setSelectedBranchId(outward.branch_id);
    setCustomerPhone(outward.customer_phone || '');
    setCustomerName(outward.customer_name || '');
    setCustomerId(undefined);
    setDiscountPercentInput('');
    setSchemeIdInput('');
    setItems(
      itemsToBill.map((oi) => {
        const comps = oi.piece.product?.components || [];
        const makingComp = comps.find((c) => c.component_type === 'MAKING');
        const stoneSum = comps
          .filter((c) => c.component_type === 'STONE' || c.component_type === 'OTHER')
          .reduce((s, c) => s + (c.fixed_charge || 0), 0);
        const diamondCompCt = comps
          .filter((c) => c.component_type === 'DIAMOND')
          .reduce((s, c) => s + (c.weight || 0), 0);
        const diamondCt = diamondCompCt > 0 ? diamondCompCt : oi.piece.diamond_weight_ct ?? 0;
        const diamondRate =
          diamondCt > 0 && oi.piece.material.toUpperCase() !== 'DIAMOND'
            ? resolveLiveRate('DIAMOND', 'VVS')
            : 0;
        const baseStone = stoneSum > 0 ? stoneSum : oi.piece.stone_charge ?? 0;
        const resolvedStone = Math.round(baseStone + diamondCt * diamondRate);

        const ratePerGm = resolveLiveRate(oi.piece.material, oi.piece.purity);
        const netWt = oi.piece.actual_net_weight_gm ?? oi.piece.net_gold_weight_gm;
        const metalVal = netWt * ratePerGm;
        const baseMakingPct =
          makingComp?.percentage_charge ??
          oi.piece.making_charge_pct ??
          activeBillingPolicy.default_making_charge_pct ??
          12;
        const fixedMaking = makingComp?.fixed_charge ?? oi.piece.making_charge_fixed ?? 0;
        const effectiveMakingPct =
          fixedMaking > 0 && metalVal > 0
            ? Number((baseMakingPct + (fixedMaking / metalVal) * 100).toFixed(2))
            : baseMakingPct;

        return {
          piece_id: oi.piece.id,
          barcode: oi.piece.barcode || undefined,
          product_id: oi.piece.product_id || oi.piece.product?.id || undefined,
          category_name: oi.piece.product?.category?.name || undefined,
          item_name: oi.piece.product?.name || oi.piece.item_name,
          sku: oi.piece.product?.sku || oi.piece.barcode || '',
          material: oi.piece.material,
          purity: oi.piece.purity,
          quantity: 1,
          gross_weight_gm: oi.piece.gross_weight_gm,
          net_weight_gm: netWt,
          diamond_weight_ct: diamondCt,
          rate_per_gm: ratePerGm,
          making_charge_percent: effectiveMakingPct,
          stone_charge: resolvedStone,
          discount_amount: 0,
        };
      }),
    );
    setIsModalOpen(true);
  };

  const openPendingInvoiceModal = useCallback(
    (inv: InvoiceRow, mode: 'EDIT_PENDING' | 'FINALIZE_PENDING') => {
      setModalMode(mode);
      setActivePendingInvoice(inv);
      setActiveOutwardId(undefined);
      setSelectedBranchId(inv.branch.id);
      setCustomerId(inv.customer?.id);
      setCustomerPhone(inv.customer?.phone || '');
      setCustomerName(inv.customer?.fullName || '');
      setDiscountPercentInput(inv.discountPercent ? String(inv.discountPercent) : '');
      setSchemeIdInput('');
      setTxnRef('');
      setRemarks('');
      setItems(
        inv.items.map((it) => {
          const effectiveRate = it.ratePerGm || resolveLiveRate(it.material, it.purity);
          const metalVal = (it.netWeightGm || 0) * effectiveRate * (it.quantity || 1);
          const computedMakingPct =
            metalVal > 0 && it.makingCharge !== undefined
              ? Number(((it.makingCharge / metalVal) * 100).toFixed(2))
              : activeBillingPolicy.default_making_charge_pct ?? 12;
          return {
            piece_id: it.pieceId || undefined,
            barcode: it.barcode || undefined,
            item_name: it.itemName,
            sku: it.sku || it.barcode || '',
            material: it.material,
            purity: it.purity,
            quantity: it.quantity || 1,
            gross_weight_gm: it.grossWeightGm ?? it.netWeightGm,
            net_weight_gm: it.netWeightGm,
            rate_per_gm: effectiveRate,
            making_charge_percent: computedMakingPct,
            stone_charge: 0,
            discount_amount: it.discountAmount || 0,
          };
        }),
      );
      setIsModalOpen(true);
    },
    [resolveLiveRate, activeBillingPolicy.default_making_charge_pct],
  );

  const handleCancelPending = useCallback(
    async (inv: InvoiceRow) => {
      const reason = prompt(`Cancel pending invoice ${inv.invoiceNumber}? Enter reason:`, 'Customer changed mind');
      if (reason === null) return;
      try {
        const res = await apiRequest<{ message: string }>(`/invoices/${inv.id}/cancel-pending`, token, {
          method: 'POST',
          body: JSON.stringify({ reason: reason.trim() || 'Cancelled before finalization' }),
        });
        alert(res.message);
        await fetchInvoices();
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to cancel pending invoice');
      }
    },
    [token, fetchInvoices],
  );

  const handleRecordBalancePayment = useCallback(
    async (inv: InvoiceRow) => {
      const rawAmt = prompt(
        `Enter balance payment amount for ${inv.invoiceNumber} (Due: ₹${inv.balanceDue.toLocaleString('en-IN')}):`,
        String(inv.balanceDue),
      );
      if (!rawAmt) return;
      const amount = parseFloat(rawAmt);
      if (!amount || amount <= 0) {
        alert('Enter a valid positive amount');
        return;
      }
      const modeInput = prompt('Enter payment mode (CASH, UPI, CARD, or BANK_TRANSFER):', 'UPI');
      if (!modeInput) return;
      const mode = modeInput.trim().toUpperCase();
      if (!['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'].includes(mode)) {
        alert('Payment mode must be CASH, UPI, CARD, or BANK_TRANSFER');
        return;
      }
      try {
        const res = await apiRequest<{ message: string }>(`/invoices/${inv.id}/payments`, token, {
          method: 'POST',
          body: JSON.stringify({ payment_mode: mode, amount }),
        });
        alert(res.message);
        await fetchInvoices();
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Balance payment failed');
      }
    },
    [token, fetchInvoices],
  );

  const handlePrintPdf = useCallback(
    async (inv: InvoiceRow) => {
      try {
        await downloadAuthorizedPdf(`/invoices/${inv.id}/pdf`, token, `${inv.invoiceNumber}.pdf`);
        await fetchInvoices();
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to generate invoice PDF');
      }
    },
    [token, fetchInvoices],
  );

  const handleSendWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waModalInvoice) return;
    setWaSending(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/invoices/${waModalInvoice.id}/send-whatsapp`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            phone: waPhoneInput.trim() ? normalizeIndianPhone(waPhoneInput) : undefined,
          }),
        },
      );
      alert(res.message);
      await fetchInvoices();
      setWaModalInvoice(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'WhatsApp send failed');
    } finally {
      setWaSending(false);
    }
  };

  const handleRetryWhatsApp = useCallback(
    async (invoiceId: string, attemptId: string) => {
      try {
        const res = await apiRequest<{ message: string }>(
          `/invoices/${invoiceId}/whatsapp/${attemptId}/retry`,
          token,
          { method: 'POST' },
        );
        alert(res.message);
        await fetchInvoices();
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Retry failed');
      }
    },
    [token, fetchInvoices],
  );

  const handleReverseInvoice = useCallback(
    async (inv: InvoiceRow) => {
      const reason = prompt(`Enter reason for reversing / returning ${inv.invoiceNumber}:`);
      if (!reason?.trim()) return;
      try {
        const revRes = await apiRequest<{ message: string; data: { id: string } }>(
          `/invoices/${inv.id}/reverse`,
          token,
          {
            method: 'POST',
            body: JSON.stringify({ reason: reason.trim(), reversal_type: 'RETURN' }),
          },
        );
        const restockNow = confirm(
          'Record physical item inspection as RESTOCK_TO_COUNTER? (Cancel to keep pending inspection)',
        );
        if (restockNow) {
          await apiRequest(`/invoices/reversals/${revRes.data.id}/restock`, token, {
            method: 'POST',
            body: JSON.stringify({
              restock_decision: 'RESTOCK_TO_COUNTER',
              inspection_note: 'Verified physically intact at return desk',
            }),
          });
        }
        alert(revRes.message);
        await fetchInvoices();
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Reversal failed');
      }
    },
    [token, fetchInvoices],
  );

  const columns = useMemo<ColumnDef<InvoiceRow, unknown>[]>(
    () => [
      {
        accessorKey: 'invoiceNumber',
        header: 'Invoice #',
        cell: ({ row }) => (
          <div>
            <p className="font-mono font-bold text-gold-400">{row.original.invoiceNumber}</p>
            <p className="text-xs text-ink-400">
              {new Date(row.original.purchasedAt).toLocaleDateString('en-IN')}
            </p>
          </div>
        ),
      },
      {
        id: 'customer',
        header: 'Customer',
        cell: ({ row }) => (
          <div>
            <p className="font-bold text-heading">{row.original.customer?.fullName || 'Customer'}</p>
            <p className="text-xs text-ink-400 font-mono">{formatIndianPhone(row.original.customer?.phone)}</p>
          </div>
        ),
      },
      {
        id: 'branch',
        header: 'Branch',
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-fg/5 border border-fg/10 text-xs text-ink-200">
            <MapPin className="w-3 h-3 text-gold-400" />
            {row.original.branch.name} ({row.original.branch.code})
          </span>
        ),
      },
      {
        id: 'items',
        header: 'Items',
        cell: ({ row }) => (
          <div className="text-xs text-ink-300">
            {row.original.items.map((it) => `${it.itemName} (${it.netWeightGm}g)`).join(', ')}
          </div>
        ),
      },
      {
        accessorKey: 'totalAmount',
        header: 'Bill Total',
        cell: ({ row }) => (
          <div>
            <p className="font-bold text-success-400">
              ₹{row.original.totalAmount.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-ink-400">{row.original.totalGoldWeightGm} gm</p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status & Actions',
        cell: ({ row }) => {
          const inv = row.original;
          const lastWa = inv.whatsappDeliveries?.[0];
          const isFinalized = inv.isFinalized !== false && inv.status !== 'PENDING' && inv.status !== 'CANCELLED';
          return (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium border ${inv.status === 'PENDING'
                    ? 'bg-warning-500/15 text-warning-300 border-warning-500/30'
                    : inv.status === 'CANCELLED'
                      ? 'bg-danger-500/15 text-danger-300 border-danger-500/30'
                      : 'bg-success-500/10 text-success-400 border-success-500/20'
                    }`}
                >
                  {inv.status}
                </span>
                {lastWa && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-fg/5 text-cyan-300 border border-fg/10">
                    WA: {lastWa.status}
                  </span>
                )}
              </div>
              {(inv.preparedBy || inv.discountAppliedBy || inv.cashier) && (
                <div className="text-[10px] text-ink-400 space-x-2">
                  {inv.preparedBy && <span>Prep: {inv.preparedBy.name}</span>}
                  {inv.discountAppliedBy && (
                    <span className="text-warning-300">Disc: {inv.discountAppliedBy.name}</span>
                  )}
                  {inv.cashier && <span className="text-success-300">Final: {inv.cashier.name}</span>}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {inv.status === 'PENDING' && isCashierOrAbove && (
                  <>
                    <button
                      type="button"
                      onClick={() => openPendingInvoiceModal(inv, 'EDIT_PENDING')}
                      className="px-2 py-1 bg-info-500/20 hover:bg-info-500/30 rounded text-[11px] text-info-300 font-semibold"
                    >
                      Review / Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => openPendingInvoiceModal(inv, 'FINALIZE_PENDING')}
                      className="px-2 py-1 bg-gold-500 hover:bg-gold-400 rounded text-[11px] text-on-accent font-bold"
                    >
                      Collect Payment & Finalize
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCancelPending(inv)}
                      className="px-2 py-1 bg-danger-500/15 hover:bg-danger-500/25 rounded text-[11px] text-danger-300"
                    >
                      Cancel
                    </button>
                  </>
                )}
                {isFinalized && (
                  <>
                    <button
                      type="button"
                      onClick={() => handlePrintPdf(inv)}
                      className="px-2 py-1 bg-fg/10 hover:bg-fg/15 rounded text-[11px] text-heading inline-flex items-center gap-1"
                      title="Print or Reprint PDF"
                    >
                      <Printer className="w-3 h-3" /> {inv.printCount ? `Reprint (${inv.printCount})` : 'Print'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWaModalInvoice(inv);
                        setWaPhoneInput(inv.customer?.phone || '');
                      }}
                      className="px-2 py-1 bg-success-600/20 hover:bg-success-600/30 rounded text-[11px] text-success-300 inline-flex items-center gap-1"
                      title="Send Invoice on WhatsApp (SaraCRM)"
                    >
                      <MessageCircle className="w-3 h-3" /> WhatsApp
                    </button>
                    {lastWa?.status === 'FAILED' && (
                      <button
                        type="button"
                        onClick={() => handleRetryWhatsApp(inv.id, lastWa.id)}
                        className="px-2 py-1 bg-warning-500/20 hover:bg-warning-500/30 rounded text-[11px] text-warning-300 inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Retry WA
                      </button>
                    )}
                    {inv.balanceDue > 0 && isCashierOrAbove && inv.status === 'PARTIALLY_PAID' && (
                      <button
                        type="button"
                        onClick={() => void handleRecordBalancePayment(inv)}
                        className="px-2 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 rounded text-[11px] text-cyan-300 font-semibold"
                      >
                        Pay Balance (₹{inv.balanceDue.toLocaleString('en-IN')})
                      </button>
                    )}
                    {perms.canActAsSupervisor && inv.status !== 'REFUNDED' && (
                      <button
                        type="button"
                        onClick={() => handleReverseInvoice(inv)}
                        className="px-2 py-1 bg-rose-500/15 hover:bg-rose-500/25 rounded text-[11px] text-rose-300 inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Reverse
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        },
      },
    ],
    [
      perms.canActAsSupervisor,
      isCashierOrAbove,
      handlePrintPdf,
      handleRetryWhatsApp,
      handleReverseInvoice,
      handleRecordBalancePayment,
      openPendingInvoiceModal,
      handleCancelPending,
    ],
  );

  const pendingInvoices = useMemo(
    () => invoices.filter((i) => i.status === 'PENDING'),
    [invoices],
  );

  return (
    <div className="pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-heading mb-1 tracking-tight">
            Jewellery Purchases & Invoices
          </h2>
          <p className="text-ink-400 text-sm">
            {isSalesExec
              ? 'Special-Day Billing Mode: Prepare PENDING bills from Selling Counter Outwards (Cashier completes discount & payment).'
              : 'Record itemized showroom bills, review Sales Executive PENDING bills, and manage Cashier payments.'}
          </p>
        </div>
        {isCashierOrAbove && (
          <button
            onClick={() => {
              void refreshBranches();
              setModalMode('CREATE');
              setActivePendingInvoice(null);
              setActiveOutwardId(undefined);
              setDiscountPercentInput('');
              setSchemeIdInput('');
              setItems([
                {
                  item_name: '22K Gold Jewellery',
                  sku: '',
                  material: 'GOLD',
                  purity: '22K',
                  quantity: 1,
                  net_weight_gm: 10,
                  rate_per_gm: resolveLiveRate('GOLD', '22K'),
                  making_charge_percent: activeBillingPolicy.default_making_charge_pct ?? 12,
                  stone_charge: 0,
                  discount_amount: 0,
                },
              ]);
              setIsModalOpen(true);
            }}
            className="flex items-center space-x-2 px-4 py-2.5 bg-gold-500 text-on-accent font-bold rounded-xl hover:bg-gold-400 transition text-sm shadow-lg shadow-gold-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>New Jewellery Bill</span>
          </button>
        )}
      </div>

      {isSalesExec && !hasSpecialDayBilling && (
        <div className="bg-warning-500/10 border border-warning-500/25 rounded-2xl p-4 mb-6 text-xs text-warning-200">
          Special-Day Billing permission is currently <strong>OFF</strong> for your account. Viewing only — invoice preparation requires Super Admin to enable <strong>SPECIAL_DAY_BILLING</strong> in Users &amp; Staff.
        </div>
      )}

      <SummaryCards
        cards={[
          { label: 'Total Invoices', value: invoices.length, color: 'text-gold-400' },
          {
            label: 'Total Sales Value',
            value: `₹${invoices.reduce((s, i) => s + i.totalAmount, 0).toLocaleString('en-IN')}`,
            color: 'text-success-400',
          },
          {
            label: 'Total Collected',
            value: `₹${invoices.reduce((s, i) => s + i.amountPaid, 0).toLocaleString('en-IN')}`,
            color: 'text-info-400',
          },
          {
            label: 'Gold Weight Sold',
            value: `${Number(invoices.reduce((s, i) => s + i.totalGoldWeightGm, 0).toFixed(3))} gm`,
            color: 'text-warning-300',
          },
        ]}
      />

      {billingQueue.length > 0 && (
        <div className="bg-surface border border-gold-500/25 rounded-2xl p-5 mb-6 space-y-3">
          <h3 className="text-sm font-bold uppercase text-gold-400">
            Cashier Billing Queue — Selling Counter Outwards ({billingQueue.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {billingQueue.map((q) => {
              const checked = selectedQueueBarcodes[q.id] || [];
              const awaitingItems = q.items.filter((i) => i.item_status === 'AWAITING_CASHIER_RECEIPT');
              const confirmedItems = q.items.filter(
                (i) => i.item_status === 'WITH_CASHIER' && i.cashier_receipt_confirmed,
              );
              const openItems = q.items.filter(
                (i) => i.item_status === 'WITH_CASHIER' || i.item_status === 'AWAITING_CASHIER_RECEIPT',
              );

              return (
                <div
                  key={q.id}
                  className="bg-canvas border border-fg/10 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <div>
                      <div className="font-mono font-bold text-gold-400">{q.voucher_number}</div>
                      <div className="text-heading font-semibold">
                        {q.branch.code} • {q.counter.code} • {q.total_pieces} piece(s) ({q.total_net_weight_gm}g net)
                      </div>
                      <div className="text-ink-400">
                        {q.customer_name || 'Walk-in'} {q.customer_phone || ''}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-fg/10 font-mono text-[10px] text-ink-200">
                      {q.status}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {q.items.map((item) => {
                      const canToggle =
                        item.item_status === 'WITH_CASHIER' ||
                        item.item_status === 'AWAITING_CASHIER_RECEIPT';
                      const isChecked = checked.includes(item.barcode_snapshot);
                      return (
                        <label
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-surface border border-fg/5 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            {canToggle && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleQueueBarcode(q.id, item.barcode_snapshot)}
                                className="accent-gold-500"
                              />
                            )}
                            <span className="font-mono font-bold text-cyan-300">{item.barcode_snapshot}</span>
                            <span className="text-ink-300">{item.piece.item_name}</span>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${item.item_status === 'WITH_CASHIER'
                              ? 'bg-success-500/20 text-success-300'
                              : item.item_status === 'AWAITING_CASHIER_RECEIPT'
                                ? 'bg-warning-500/20 text-warning-300'
                                : 'bg-fg/10 text-ink-400'
                              }`}
                          >
                            {item.item_status}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {awaitingItems.length > 0 && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Scan barcode to confirm Cashier receipt..."
                        value={queueScanInput[q.id] || ''}
                        onChange={(e) =>
                          setQueueScanInput((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        className="flex-1 bg-surface border border-warning-500/30 rounded-lg px-2.5 py-1.5 text-xs text-heading font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleQueueConfirmReceipt(q)}
                        className="px-3 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-semibold rounded-lg text-xs shrink-0"
                      >
                        Confirm Receipt
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {openItems.length > 0 && isCashierOrAbove && (
                      <button
                        type="button"
                        onClick={() => handleQueueRequestReturn(q)}
                        className="px-3 py-1.5 bg-warning-500/15 hover:bg-warning-500/25 text-warning-300 font-semibold rounded-lg text-xs inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Record Return
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={
                        isSalesExec
                          ? !hasSpecialDayBilling || openItems.filter((i) => !i.piece.pending_invoice_id).length === 0
                          : confirmedItems.filter((i) => !i.piece.pending_invoice_id).length === 0
                      }
                      onClick={() => openBillingFromOutward(q)}
                      className="px-3.5 py-1.5 bg-gold-500 hover:bg-gold-400 disabled:opacity-40 text-on-accent font-bold rounded-lg text-xs shrink-0"
                    >
                      {isSalesExec
                        ? 'Prepare Pending Bill'
                        : checked.length > 0
                          ? 'Bill Selected'
                          : 'Finalize Bill'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {pendingInvoices.length > 0 && (
        <div className="bg-surface border border-warning-500/25 rounded-2xl p-5 mb-6 space-y-3">
          <h3 className="text-sm font-bold uppercase text-warning-300">
            Pending Special-Day Invoices ({pendingInvoices.length}) — Awaiting Cashier Payment & Finalization
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingInvoices.map((inv) => (
              <div
                key={inv.id}
                className="bg-canvas border border-fg/10 rounded-xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-warning-300">{inv.invoiceNumber}</div>
                    <div className="text-heading font-semibold">
                      {inv.customer?.fullName || 'Patron'} • {inv.customer?.phone}
                    </div>
                    <div className="text-ink-400">
                      Prepared by: {inv.preparedBy?.name || inv.salesExecutive?.name || 'Sales Exec'} • ₹
                      {inv.totalAmount.toLocaleString('en-IN')}
                      {inv.discountAppliedBy && ` (Disc approved by ${inv.discountAppliedBy.name})`}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-warning-500/15 text-warning-300 font-mono text-[10px]">
                    PENDING
                  </span>
                </div>
                {isCashierOrAbove && (
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openPendingInvoiceModal(inv, 'EDIT_PENDING')}
                      className="px-3 py-1.5 bg-info-500/20 hover:bg-info-500/30 text-info-300 font-semibold rounded-lg"
                    >
                      Review / Edit &amp; Discount
                    </button>
                    <button
                      type="button"
                      onClick={() => openPendingInvoiceModal(inv, 'FINALIZE_PENDING')}
                      className="px-3 py-1.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-lg"
                    >
                      Collect Payment &amp; Finalize
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCancelPending(inv)}
                      className="px-3 py-1.5 bg-danger-500/15 hover:bg-danger-500/25 text-danger-300 font-semibold rounded-lg"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {branches.length > 1 && (
        <div className="mb-6">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="bg-surface border border-fg/10 rounded-xl px-4 py-2 text-sm text-ink-200 outline-none focus:border-gold-500"
          >
            <option value="">{isGlobal ? 'All Branches' : 'All My Assigned Branches'}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <div className="bg-danger-500/10 border border-danger-500/20 p-4 rounded-xl mb-6 flex items-center gap-3 text-danger-400">
          <AlertCircle className="w-5 h-5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-gold-500 animate-spin" />
        </div>
      ) : (
        <DataTable data={invoices} columns={columns} tableName="Jewellery_Invoices" />
      )}

      {/* Create Invoice Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/80 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <h3 className="text-lg font-bold text-heading flex items-center gap-2">
                <Receipt className="w-5 h-5 text-gold-400" />
                <span>
                  {isSalesExec
                    ? 'Prepare Special-Day Pending Invoice'
                    : modalMode === 'EDIT_PENDING'
                      ? `Review / Edit Pending Bill ${activePendingInvoice?.invoiceNumber || ''}`
                      : modalMode === 'FINALIZE_PENDING'
                        ? `Collect Payment & Finalize ${activePendingInvoice?.invoiceNumber || ''}`
                        : 'Create Itemized Jewellery Invoice'}
                </span>
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-ink-400 hover:text-heading text-2xl">
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="p-6 space-y-5 overflow-y-auto">
              {/* Customer & Branch */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                    Customer Mobile *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        setCustomerId(undefined);
                      }}
                      placeholder="+91 98980 45120"
                      className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleLookupPhone}
                      className="px-3 bg-info-600 hover:bg-info-700 text-on-color rounded-lg text-xs font-bold"
                      title="Lookup existing customer"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in Patron"
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                    Showroom Branch *
                  </label>
                  <select
                    required
                    value={effectiveBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {lookupStatus && (
                <div className="text-xs text-success-400 bg-success-500/10 border border-success-500/20 px-3 py-2 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{lookupStatus}</span>
                </div>
              )}

              {/* Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gold-400 uppercase">Jewellery Items</h4>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        {
                          item_name: '',
                          sku: '',
                          material: 'GOLD',
                          purity: '22K',
                          quantity: 1,
                          net_weight_gm: 5,
                          rate_per_gm: resolveLiveRate('GOLD', '22K'),
                          making_charge_percent: activeBillingPolicy.default_making_charge_pct ?? 12,
                          stone_charge: 0,
                          discount_amount: 0,
                        },
                      ])
                    }
                    className="text-xs text-info-400 hover:text-info-300 font-semibold"
                  >
                    + Add Another Item
                  </button>
                </div>

                {items.map((it, idx) => (
                  <div key={idx} className="bg-canvas border border-fg/10 rounded-xl p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-ink-400 mb-1">Item Name *</label>
                        <input
                          type="text"
                          required
                          value={it.item_name}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...it, item_name: e.target.value };
                            setItems(next);
                          }}
                          className="w-full bg-surface border border-fg/10 rounded px-3 py-1.5 text-heading text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-400 mb-1">Material</label>
                        <select
                          value={it.material}
                          onChange={(e) => {
                            const nextMat = e.target.value;
                            const nextPurity = purityForMaterial(nextMat, it.purity);
                            const next = [...items];
                            next[idx] = {
                              ...it,
                              material: nextMat,
                              purity: nextPurity,
                              rate_per_gm: resolveLiveRate(nextMat, nextPurity),
                            };
                            setItems(next);
                          }}
                          className="w-full bg-surface border border-fg/10 rounded px-3 py-1.5 text-heading text-sm"
                        >
                          <option value="GOLD">GOLD</option>
                          <option value="DIAMOND">DIAMOND</option>
                          <option value="SILVER">SILVER</option>
                          <option value="PLATINUM">PLATINUM</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-400 mb-1">Purity</label>
                        <PurityInput
                          material={it.material}
                          value={it.purity}
                          onChange={(nextPurity) => {
                            const next = [...items];
                            next[idx] = {
                              ...it,
                              purity: nextPurity,
                              rate_per_gm: resolveLiveRate(it.material, nextPurity) || it.rate_per_gm,
                            };
                            setItems(next);
                          }}
                          className="w-full bg-surface border border-fg/10 rounded px-3 py-1.5 text-heading text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
                      <div>
                        <label className="block text-[11px] text-ink-400 mb-1">Net Wt (gm)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.net_weight_gm}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...it, net_weight_gm: parseFloat(e.target.value) || 0 };
                            setItems(next);
                          }}
                          className="w-full bg-surface border border-fg/10 rounded px-3 py-1.5 text-heading text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-400 mb-1">
                          Rate/gm (₹) {!canOverrideRate ? '• Locked' : ''}
                        </label>
                        <input
                          type="number"
                          min="0"
                          disabled={!canOverrideRate}
                          value={it.rate_per_gm}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...it, rate_per_gm: parseFloat(e.target.value) || 0 };
                            setItems(next);
                          }}
                          className="w-full bg-surface border border-fg/10 rounded px-3 py-1.5 text-heading disabled:opacity-60 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-ink-400 mb-1">Making %</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={it.making_charge_percent}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx] = { ...it, making_charge_percent: parseFloat(e.target.value) || 0 };
                            setItems(next);
                          }}
                          className="w-full bg-surface border border-fg/10 rounded px-3 py-1.5 text-heading text-sm"
                        />
                      </div>
                      {!isSalesExec && (
                        <div>
                          <label className="block text-[11px] text-ink-400 mb-1">Discount (₹)</label>
                          <input
                            type="number"
                            min="0"
                            disabled={discountPercentInput.trim() !== ''}
                            value={it.discount_amount}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx] = { ...it, discount_amount: parseFloat(e.target.value) || 0 };
                              setItems(next);
                            }}
                            className="w-full bg-surface border border-fg/10 rounded px-3 py-1.5 text-heading disabled:opacity-40 text-sm"
                          />
                        </div>
                      )}
                      <div className="flex justify-end">
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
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

              {/* Cashier/Manager Discount & Scheme + Payment */}
              {!isSalesExec ? (
                <div className="space-y-4 pt-2 border-t border-fg/5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                        Overall Discount % {!isManagerOrAbove && `(Cashier Max ${cashierMaxDiscountPct}%)`}
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        value={discountPercentInput}
                        onChange={(e) => setDiscountPercentInput(e.target.value)}
                        placeholder="Optional % override"
                        className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
                      />
                      {!isManagerOrAbove &&
                        estimatedSummary.effectivePct > cashierMaxDiscountPct + 0.001 && (
                          <p className="text-[11px] text-warning-300 mt-1">
                            {estimatedSummary.effectivePct}% exceeds Cashier limit ({cashierMaxDiscountPct}%). Only a Manager can apply higher discount.
                          </p>
                        )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                        Gold SIP Scheme ID (Optional)
                      </label>
                      <input
                        type="text"
                        value={schemeIdInput}
                        onChange={(e) => setSchemeIdInput(e.target.value)}
                        placeholder="Optional matured scheme UUID"
                        className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
                      />
                    </div>
                    <div className="bg-canvas border border-gold-500/30 rounded-lg px-4 py-2 flex flex-col justify-center">
                      <span className="text-[11px] text-ink-400 uppercase">
                        Estimated Total (Disc {estimatedSummary.effectivePct}% + {estimatedSummary.gstRate}% GST)
                      </span>
                      <span className="text-lg font-extrabold text-gold-400">
                        ₹{estimatedSummary.estimatedTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {modalMode !== 'EDIT_PENDING' && (
                    <div className="space-y-3 bg-canvas border border-fg/10 rounded-xl p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-ink-300 uppercase">
                          Payment Collection
                        </span>
                        <label className="inline-flex items-center gap-2 text-xs text-gold-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={useSplitPayments}
                            onChange={(e) => setUseSplitPayments(e.target.checked)}
                            className="accent-gold-500"
                          />
                          <span>Split / Mixed Payment (Cash + Card / UPI)</span>
                        </label>
                      </div>

                      {!useSplitPayments ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                              Payment Mode
                            </label>
                            <select
                              value={paymentMode}
                              onChange={(e) => setPaymentMode(e.target.value as typeof paymentMode)}
                              className="w-full bg-surface border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
                            >
                              <option value="UPI">UPI</option>
                              <option value="CASH">Cash</option>
                              <option value="CARD">Card</option>
                              <option value="BANK_TRANSFER">Bank Transfer</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                              Txn Ref (Optional)
                            </label>
                            <input
                              type="text"
                              value={txnRef}
                              onChange={(e) => setTxnRef(e.target.value)}
                              placeholder="UPI/Card ref"
                              className="w-full bg-surface border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {paymentSplits.map((sp, sIdx) => (
                            <div key={sIdx} className="grid grid-cols-12 gap-2 items-center">
                              <select
                                value={sp.payment_mode}
                                onChange={(e) => {
                                  const next = [...paymentSplits];
                                  next[sIdx] = {
                                    ...sp,
                                    payment_mode: e.target.value as typeof sp.payment_mode,
                                  };
                                  setPaymentSplits(next);
                                }}
                                className="col-span-4 bg-surface border border-fg/10 rounded-lg px-2.5 py-2 text-heading text-xs"
                              >
                                <option value="CASH">Cash</option>
                                <option value="UPI">UPI</option>
                                <option value="CARD">Card</option>
                                <option value="BANK_TRANSFER">Bank Transfer</option>
                              </select>
                              <input
                                type="number"
                                min="0"
                                placeholder="Amount (₹)"
                                value={sp.amount}
                                onChange={(e) => {
                                  const next = [...paymentSplits];
                                  next[sIdx] = { ...sp, amount: e.target.value };
                                  setPaymentSplits(next);
                                }}
                                className="col-span-3 bg-surface border border-fg/10 rounded-lg px-2.5 py-2 text-heading text-xs"
                              />
                              <input
                                type="text"
                                placeholder="Txn ref"
                                value={sp.transaction_reference}
                                onChange={(e) => {
                                  const next = [...paymentSplits];
                                  next[sIdx] = { ...sp, transaction_reference: e.target.value };
                                  setPaymentSplits(next);
                                }}
                                className="col-span-4 bg-surface border border-fg/10 rounded-lg px-2.5 py-2 text-heading text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setPaymentSplits((prev) =>
                                    prev.length > 1 ? prev.filter((_, i) => i !== sIdx) : prev,
                                  )
                                }
                                className="col-span-1 text-danger-400 hover:text-danger-300 text-xs font-bold"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                          <div className="flex items-center justify-between text-xs pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPaymentSplits((prev) => [
                                  ...prev,
                                  { payment_mode: 'CARD', amount: '', transaction_reference: '' },
                                ])
                              }
                              className="text-info-400 hover:text-info-300 font-semibold"
                            >
                              + Add Payment Split
                            </button>
                            <span className="text-ink-300 font-mono">
                              Split Sum: ₹
                              {paymentSplits
                                .reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0)
                                .toLocaleString('en-IN')}{' '}
                              / Payable ₹{estimatedSummary.estimatedTotal.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-warning-500/10 border border-warning-500/25 rounded-lg p-3 flex items-center justify-between text-xs text-warning-200">
                  <span>
                    Saved as <strong>PENDING</strong> — Discounts, Gold SIP redemption &amp; payment collection are locked for Cashier.
                  </span>
                  <span className="text-sm font-extrabold text-gold-400">
                    ₹{estimatedSummary.estimatedTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              )}

              {previewMessage && items.length > 0 && (
                <p role="alert" className="bg-warning-500/10 border border-warning-500/25 rounded-lg p-3 text-sm text-warning-300">
                  {previewMessage}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-fg/5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-ink-400 hover:text-heading text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-gold-500 text-on-accent font-bold rounded-lg hover:bg-gold-400 text-sm"
                >
                  {saving
                    ? 'Processing...'
                    : isSalesExec
                      ? 'Submit Pending Invoice'
                      : modalMode === 'EDIT_PENDING'
                        ? 'Save Pending Updates'
                        : modalMode === 'FINALIZE_PENDING'
                          ? 'Collect Payment & Finalize'
                          : 'Save Jewellery Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* WhatsApp Send Modal (SaraCRM) */}
      {waModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/80 backdrop-blur-sm">
          <form
            onSubmit={handleSendWhatsApp}
            className="bg-surface border border-fg/10 rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-heading flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-success-400" />
              <span>Send {waModalInvoice.invoiceNumber} on WhatsApp</span>
            </h3>
            <p className="text-xs text-ink-400">
              Only send when requested by the customer. Delivered via SaraCRM WhatsApp API with invoice PDF attached.
            </p>
            <div>
              <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                Confirmed Customer WhatsApp Number *
              </label>
              <input
                type="tel"
                required
                value={waPhoneInput}
                onChange={(e) => setWaPhoneInput(e.target.value)}
                placeholder="+91 98980 45120"
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWaModalInvoice(null)}
                className="px-4 py-2 text-ink-400 hover:text-heading text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={waSending}
                className="px-4 py-2 bg-success-600 hover:bg-success-700 text-on-color font-bold rounded-xl text-sm"
              >
                {waSending ? 'Sending...' : 'Send Invoice PDF'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
