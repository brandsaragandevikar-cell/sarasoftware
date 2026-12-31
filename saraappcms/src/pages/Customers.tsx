import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  UserPlus,
  History,
  Loader2,
  AlertCircle,
  MapPin,
  Phone,
  CheckCircle2,
  Clock,
  ShoppingBag,
  Coins,
  Building2,
  Edit2,
  Trash2,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import {
  formatIndianPhone,
  INDIAN_MOBILE_ERROR,
  isValidIndianMobile,
  normalizeIndianPhone,
} from '../utils/phone';
import { apiRequest } from '../utils/api';
import { DataTable, type Column, type ServerSource } from '../components/DataTable/DataTable';
import { serverList } from '../components/DataTable/serverSource';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { API_BASE } from '../utils/api';
import { purityLabel } from '../utils/liveRates';
import { showDateTime } from '../utils/date';
import { askConfirm, askText } from '../store/askStore';
import { notify } from '../utils/notify';
import { useNewInAddress } from '../utils/useNewInAddress';

interface BranchSummary {
  id: string;
  code: string;
  name: string;
  city?: string;
}

interface CustomerRow {
  id: string;
  phone: string;
  fullName: string;
  email: string | null;
  city: string | null;
  membershipTier: string;
  isPhoneVerified: boolean;
  hasPinSet: boolean;
  registrationSource: 'SELF_APP' | 'STAFF_ASSISTED' | 'ADMIN_PANEL';
  preferredBranch: BranchSummary | null;
  createdByEmployee: { id: string; name: string; employee_code: string | null } | null;
  status: string;
  createdAt: string;
  address?: string | null;
  pincode?: string | null;
  dateOfBirth?: string | null;
  maritalStatus?: 'MARRIED' | 'UNMARRIED' | null;
  anniversaryDate?: string | null;
  panNumber?: string | null;
  hasGst?: boolean;
  gstNumber?: string | null;
  canDelete?: boolean;
  linkedCounts?: { invoices: number; schemes: number; payments: number };
  stats: {
    invoicesCount: number;
    totalSpentINR: number;
    totalGoldBoughtGm: number;
    schemesCount: number;
    totalSchemePaidINR: number;
    branchesVisited: BranchSummary[];
  };
}

interface DeletionRequestRow {
  id: string;
  customer_id?: string | null;
  customer_phone: string;
  customer_name?: string | null;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  review_note?: string | null;
  created_at: string;
  reviewed_at?: string | null;
  requested_by?: { id: string; name: string; employee_code?: string | null };
  reviewed_by?: { id: string; name: string; employee_code?: string | null } | null;
  customer?: {
    id: string;
    _count?: { invoices: number; schemes: number; invoicePayments: number; payments: number };
  } | null;
}

interface HistoryDetail {
  customer: CustomerRow & { address?: string | null; pincode?: string | null };
  summary: {
    selectedBranchId: string;
    totalInvoices: number;
    totalSpentINR: number;
    totalPaidINR: number;
    totalBalanceDueINR: number;
    totalGoldBoughtGm: number;
    branchesVisitedCount: number;
    schemesCount: number;
    totalSchemePaidINR: number;
    totalSchemeGoldGm: number;
  };
  branchBreakdown: Array<{
    branchId: string;
    branchCode: string;
    branchName: string;
    city: string | null;
    invoicesCount: number;
    totalSpentINR: number;
    totalPaidINR: number;
    totalGoldBoughtGm: number;
    schemesCount: number;
    totalSchemePaidINR: number;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    purchasedAt: string;
    status: string;
    branch: BranchSummary;
    salesExecutive: { name: string; employee_code: string | null } | null;
    cashier: { name: string; employee_code: string | null } | null;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    totalGoldWeightGm: number;
    schemeRedeemedAmount: number;
    items: Array<{
      id: string;
      sku: string | null;
      item_name: string;
      material: string;
      purity: string;
      quantity: number;
      net_weight_gm: number;
      rate_per_gm: number;
      making_charge: number;
      gst_amount: number;
      line_total: number;
    }>;
    payments: Array<{
      id: string;
      receiptNumber: string;
      amount: number;
      paymentMode: string;
      paidAt: string;
      recordedBy: string;
    }>;
  }>;
  schemes: Array<{
    id: string;
    schemeNumber: string;
    schemeName: string;
    status: string;
    monthlyInstallment: number;
    totalInstallmentsPaid: number;
    totalAmountPaid: number;
    totalGoldWeightGm: number;
    openingSource: string;
    branch: BranchSummary;
  }>;
}


const SOURCE_LABELS: Record<string, { label: string; cls: string }> = {
  SELF_APP: { label: 'Mobile App Self', cls: 'bg-info-500/15 text-info-300 border-info-500/30' },
  STAFF_ASSISTED: { label: 'Store Staff Created', cls: 'bg-warning-500/15 text-warning-300 border-warning-500/30' },
  ADMIN_PANEL: { label: 'Admin Created', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
};

/** The staff list has fewer details than the list for Admins */
/** The customers table reads its rows from the server, so it gets no list from here */
const NO_CUSTOMER_ROWS: never[] = [];

const withDefaults = (c: CustomerRow): CustomerRow => ({
  ...c,
  registrationSource: c.registrationSource || 'STAFF_ASSISTED',
  isPhoneVerified: c.isPhoneVerified ?? false,
  hasPinSet: c.hasPinSet ?? false,
  membershipTier: c.membershipTier || 'SARA Privilege Member',
  createdByEmployee: c.createdByEmployee || null,
  stats: c.stats || {
    invoicesCount: c.linkedCounts?.invoices || 0,
    totalSpentINR: 0,
    totalGoldBoughtGm: 0,
    schemesCount: c.linkedCounts?.schemes || 0,
    totalSchemePaidINR: 0,
    branchesVisited: c.preferredBranch ? [c.preferredBranch] : [],
  },
  canDelete:
    c.canDelete ??
    ((c.stats?.invoicesCount || 0) === 0 && (c.stats?.schemesCount || 0) === 0),
});

export default function Customers() {
  const { token, user } = useAuthStore();
  const isAdminTier = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const isSalesExec = user?.role === 'SALES_EXECUTIVE';
  const hasSpecialDayBilling =
    isSalesExec && Boolean(user?.specialPermissions?.includes('SPECIAL_DAY_BILLING'));
  const canCreateOrEdit = !isSalesExec || hasSpecialDayBilling;
  const canDeleteDirectly =
    !isSalesExec &&
    ['SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER', 'CASHIER'].includes(user?.role || '');

  const { branches, refreshBranches } = useSyncedBranches();

  const [deletionRequests, setDeletionRequests] = useState<DeletionRequestRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [branchFilter, setBranchFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');

  // Create customer modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [createForm, setCreateForm] = useState({
    phone: '',
    full_name: '',
    email: '',
    city: '',
    address: '',
    pincode: '',
    date_of_birth: '',
    marital_status: '' as '' | 'MARRIED' | 'UNMARRIED',
    anniversary_date: '',
    pan_number: '',
    has_gst: false,
    gst_number: '',
    preferred_branch_id: '',
  });

  // 360 Cross-Branch History modal
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [historyBranchFilter, setHistoryBranchFilter] = useState('');
  const [historyData, setHistoryData] = useState<HistoryDetail | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // The customers table itself asks the server for each page (see customerServer); here the cards and requests
  const [summary, setSummary] = useState<{ customers: number; selfApp: number; spent: number; multiBranch: number } | null>(null);
  const [tableVersion, setTableVersion] = useState(0);
  const latestLoad = useRef<AbortController | null>(null);
  const fetchCustomers = useCallback(async () => {
    // A newer load replaces one that is still running
    latestLoad.current?.abort();
    const current = new AbortController();
    latestLoad.current = current;
    setError(null);
    setTableVersion((v) => v + 1);
    try {
      const params = new URLSearchParams();
      if (branchFilter) params.set('branchId', branchFilter);
      if (sourceFilter) params.set('registrationSource', sourceFilter);
      const qs = params.toString();

      const [countRes, reqRes] = await Promise.all([
        // Super Admin and Admin get the numbers for the cards; other staff only the count
        isAdminTier
          ? apiRequest<{ customers: number; selfApp: number; spent: number; multiBranch: number }>(`/admin/customers/summary?${qs}`, token!, { signal: current.signal }).catch(() => null)
          : apiRequest<{ total: number }>(`/customers?${[qs, 'limit=1'].filter(Boolean).join('&')}`, token!, { signal: current.signal })
              .then((r) => ({ customers: r.total, selfApp: 0, spent: 0, multiBranch: 0 }))
              .catch(() => null),
        fetch(`${API_BASE}/customers/deletion-requests`, {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null),
      ]);
      if (current.signal.aborted) return;
      if (countRes) setSummary(countRes);
      if (reqRes && reqRes.ok) {
        const reqJson = await reqRes.json().catch(() => ({ data: [] }));
        setDeletionRequests(reqJson.data || []);
      }
    } catch (err: unknown) {
      if (!current.signal.aborted) setError(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {

    }
  }, [token, branchFilter, sourceFilter, isAdminTier]);

  const customerServer = useMemo<ServerSource<CustomerRow>>(() => {
    const params = [branchFilter ? `branchId=${encodeURIComponent(branchFilter)}` : '', sourceFilter ? `registrationSource=${sourceFilter}` : ''].filter(Boolean).join('&');
    return serverList<CustomerRow>({
      base: params,
      list: (qs, signal) => apiRequest(`${isAdminTier ? '/admin/customers' : '/customers'}?${qs}`, token!, { signal }),
      totals: (qs, signal) =>
        isAdminTier
          ? apiRequest(`/admin/customers/totals?${qs}`, token!, { signal })
          : apiRequest<{ total: number }>(`/customers?${[qs, 'limit=1'].filter(Boolean).join('&')}`, token!, { signal }).then((r) => ({ count: r.total, sums: {} })),
      choices: (column, signal) =>
        apiRequest<{ data: Array<{ value: string; count: number }> }>(`/admin/customers/choices?${new URLSearchParams({ column })}`, token!, { signal }).then((r) => r.data),
      rowOf: withDefaults,
    });
  }, [token, branchFilter, sourceFilter, isAdminTier]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      await Promise.resolve();
      if (active) await fetchCustomers();
    };
    void load();
    return () => {
      active = false;
    };
  }, [token, fetchCustomers]);

  const loadCustomerHistory = useCallback(async (customerId: string, filterBranchId = '') => {
    setSelectedCustomerId(customerId);
    setHistoryBranchFilter(filterBranchId);
    setLoadingHistory(true);
    try {
      const qs = filterBranchId ? `?branchId=${encodeURIComponent(filterBranchId)}` : '';
      const res = await fetch(`${API_BASE}/admin/customers/${customerId}/history${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to load customer history');
      setHistoryData(json.data);
    } catch (err: unknown) {
      notify.error(err, 'Error loading history');
    } finally {
      setLoadingHistory(false);
    }
  }, [token]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingCustomer) {
        const res = await fetch(`${API_BASE}/customers/${editingCustomer.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            full_name: createForm.full_name,
            email: createForm.email.trim(),
            city: createForm.city.trim(),
            address: createForm.address.trim(),
            pincode: createForm.pincode.trim(),
            date_of_birth: createForm.date_of_birth || '',
            ...(createForm.marital_status ? { marital_status: createForm.marital_status } : {}),
            anniversary_date:
              createForm.marital_status === 'MARRIED' ? createForm.anniversary_date || '' : '',
            pan_number: createForm.pan_number.trim().toUpperCase(),
            has_gst: createForm.has_gst,
            gst_number: createForm.has_gst ? createForm.gst_number.trim().toUpperCase() : '',
            preferred_branch_id: createForm.preferred_branch_id || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to update customer');
        notify.done(data.message);
        setEditingCustomer(null);
        setIsCreateOpen(false);
      } else {
        if (!isValidIndianMobile(createForm.phone)) {
          notify.check(INDIAN_MOBILE_ERROR);
          setSaving(false);
          return;
        }
        const res = await fetch(`${API_BASE}/customers`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            phone: normalizeIndianPhone(createForm.phone),
            full_name: createForm.full_name,
            email: createForm.email.trim() || undefined,
            city: createForm.city.trim() || undefined,
            address: createForm.address.trim() || undefined,
            pincode: createForm.pincode.trim() || undefined,
            date_of_birth: createForm.date_of_birth || undefined,
            ...(createForm.marital_status ? { marital_status: createForm.marital_status } : {}),
            anniversary_date:
              createForm.marital_status === 'MARRIED' && createForm.anniversary_date
                ? createForm.anniversary_date
                : undefined,
            pan_number: createForm.pan_number.trim().toUpperCase() || undefined,
            has_gst: createForm.has_gst,
            gst_number:
              createForm.has_gst && createForm.gst_number.trim()
                ? createForm.gst_number.trim().toUpperCase()
                : undefined,
            preferred_branch_id: createForm.preferred_branch_id || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to register customer');
        if (data.alreadyExists) notify.check(data.message);
        else notify.done(data.message);
        setIsCreateOpen(false);
      }
      setCreateForm({
        phone: '',
        full_name: '',
        email: '',
        city: '',
        address: '',
        pincode: '',
        date_of_birth: '',
        marital_status: '',
        anniversary_date: '',
        pan_number: '',
        has_gst: false,
        gst_number: '',
        preferred_branch_id: '',
      });
      await fetchCustomers();
    } catch (err: unknown) {
      notify.error(err, 'Failed to save customer');
    } finally {
      setSaving(false);
    }
  };

  const openNewCustomer = () => {
    void refreshBranches();
    setEditingCustomer(null);
    setCreateForm({
      phone: '',
      full_name: '',
      email: '',
      city: '',
      address: '',
      pincode: '',
      date_of_birth: '',
      marital_status: '',
      anniversary_date: '',
      pan_number: '',
      has_gst: false,
      gst_number: '',
      preferred_branch_id: '',
    });
    setIsCreateOpen(true);
  };
  useNewInAddress(() => {
    if (canCreateOrEdit) openNewCustomer();
  });

  const handleOpenEditCustomer = useCallback(
    (c: CustomerRow) => {
      void refreshBranches();
      setEditingCustomer(c);
      setCreateForm({
        phone: c.phone,
        full_name: c.fullName || '',
        email: c.email || '',
        city: c.city || '',
        address: c.address || '',
        pincode: c.pincode || '',
        date_of_birth: c.dateOfBirth || '',
        marital_status: c.maritalStatus || '',
        anniversary_date: c.anniversaryDate || '',
        pan_number: c.panNumber || '',
        has_gst: Boolean(c.hasGst || c.gstNumber),
        gst_number: c.gstNumber || '',
        preferred_branch_id: c.preferredBranch?.id || '',
      });
      setIsCreateOpen(true);
    },
    [refreshBranches],
  );

  const handleRequestDeletion = useCallback(
    async (c: CustomerRow) => {
      const reason = await askText({
        title: 'Ask to delete this customer?',
        text: `Submit deletion request for ${c.fullName} (${c.phone})?`,
        label: 'Enter reason:',
        required: true,
        yes: 'Send request',
      });
      if (reason === null) return;
      try {
        const res = await fetch(`${API_BASE}/customers/${c.id}/deletion-requests`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ reason }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Deletion request failed');
        notify.done(data.message);
        await fetchCustomers();
      } catch (err: unknown) {
        notify.error(err, 'Deletion request failed');
      }
    },
    [token, fetchCustomers],
  );

  const handleDeleteCustomer = useCallback(
    async (c: CustomerRow) => {
      const text = `Permanently delete ${c.fullName} (${c.phone})? Only customers with 0 invoices, schemes & payments can be deleted.`;
      if (!(await askConfirm({ title: 'Delete this customer?', text, yes: 'Delete', danger: true }))) return;
      try {
        const res = await fetch(`${API_BASE}/customers/${c.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Delete failed');
        notify.done(data.message);
        await fetchCustomers();
      } catch (err: unknown) {
        notify.error(err, 'Delete failed');
      }
    },
    [token, fetchCustomers],
  );

  const handleReviewDeletionRequest = useCallback(
    async (req: DeletionRequestRow, action: 'APPROVE' | 'REJECT') => {
      const who = req.customer_name || req.customer_phone;
      const note = await askText(
        action === 'APPROVE'
          ? { title: 'Delete this customer permanently?', text: `Confirm approving permanent deletion of ${who}?`, label: 'Optional audit note:', yes: 'Approve and delete', danger: true }
          : { title: 'Reject this request?', text: `Reject deletion request for ${who}?`, label: 'Enter note (optional):', yes: 'Reject' },
      );
      if (note === null) return;
      try {
        const res = await fetch(`${API_BASE}/customers/deletion-requests/${req.id}/review`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action, note: note || undefined }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Review failed');
        notify.done(data.message);
        await fetchCustomers();
      } catch (err: unknown) {
        notify.error(err, 'Review failed');
      }
    },
    [token, fetchCustomers],
  );

  const columns = useMemo<Column<CustomerRow>[]>(
    () => [
      {
        id: 'name',
        header: 'Customer',
        type: 'text',
        value: (c) => c.fullName,
        cell: (row) => (
          <div>
            <p className="font-bold text-heading">{row.fullName}</p>
            <div className="flex items-center gap-1.5 text-xs text-ink-300 font-mono mt-0.5">
              <Phone className="w-3 h-3 text-gold-400" />
              <span className="whitespace-nowrap">{formatIndianPhone(row.phone)}</span>
              {row.isPhoneVerified ? (
                <span className="inline-flex items-center gap-0.5 text-success-400 text-[11px]">
                  <CheckCircle2 className="w-3 h-3" /> Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-warning-400 text-[11px]">
                  <Clock className="w-3 h-3" /> App OTP Pending
                </span>
              )}
            </div>
            {(row.panNumber || row.gstNumber) && (
              <div className="flex flex-wrap gap-1 mt-1">
                {row.panNumber && (
                  <span className="px-1.5 py-0.5 rounded bg-fg/5 border border-fg/10 text-[10px] font-mono text-ink-300">PAN: {row.panNumber}</span>
                )}
                {row.gstNumber && (
                  <span className="px-1.5 py-0.5 rounded bg-success-500/10 border border-success-500/30 text-[10px] font-mono text-success-300">
                    GSTIN: {row.gstNumber}
                  </span>
                )}
              </div>
            )}
          </div>
        ),
      },
      { id: 'phone', header: 'Phone', type: 'text', value: (c) => formatIndianPhone(c.phone), hidden: true },
      { id: 'email', header: 'Email', type: 'text', value: (c) => c.email, hidden: true },
      { id: 'city', header: 'City', type: 'choice', value: (c) => c.city, hidden: true },
      { id: 'pan', header: 'PAN', type: 'text', value: (c) => c.panNumber, hidden: true },
      { id: 'gstin', header: 'GSTIN', type: 'text', value: (c) => c.gstNumber, hidden: true },
      {
        id: 'source',
        header: 'Registered Via',
        type: 'choice',
        value: (c) => (SOURCE_LABELS[c.registrationSource] || SOURCE_LABELS.SELF_APP).label,
        cell: (row) => {
          const meta = SOURCE_LABELS[row.registrationSource] || SOURCE_LABELS.SELF_APP;
          return (
            <div>
              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${meta.cls}`}>{meta.label}</span>
              {row.createdByEmployee && <p className="text-[11px] text-ink-400 mt-1">By: {row.createdByEmployee.name}</p>}
            </div>
          );
        },
      },
      { id: 'created', header: 'Registered On', type: 'date', value: (c) => c.createdAt },
      {
        id: 'branches',
        header: 'Branches Shopped / Enrolled',
        type: 'choice',
        value: (c) => c.stats.branchesVisited.map((b) => b.code),
        cell: (row) => {
          const list = row.stats.branchesVisited;
          if (!list.length) return <span className="text-xs text-ink-500 italic">No branch activity yet</span>;
          return (
            <div className="flex flex-wrap gap-1.5">
              {list.map((b) => (
                <span key={b.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-fg/5 border border-fg/10 text-xs text-ink-200">
                  <MapPin className="w-3 h-3 text-gold-400" />
                  {b.code}
                </span>
              ))}
            </div>
          );
        },
      },
      { id: 'bills', header: 'Bills', type: 'number', value: (c) => c.stats.invoicesCount, total: true, hidden: true },
      {
        id: 'spent',
        header: 'Total Buying',
        type: 'money',
        value: (c) => c.stats.totalSpentINR,
        total: true,
        cell: (row) => (
          <div>
            <p className="font-bold text-success-400">₹{row.stats.totalSpentINR.toLocaleString('en-IN')}</p>
            <p className="text-xs text-ink-400">
              {row.stats.invoicesCount} Bill(s) • {row.stats.totalGoldBoughtGm} gm
            </p>
          </div>
        ),
      },
      { id: 'gold', header: 'Gold Bought', type: 'weight', value: (c) => c.stats.totalGoldBoughtGm, total: true, hidden: true },
      {
        id: 'schemes',
        header: 'Gold SIP',
        type: 'number',
        value: (c) => c.stats.schemesCount,
        total: true,
        cell: (row) => (
          <div>
            <p className="text-sm font-semibold text-gold-400">{row.stats.schemesCount} Scheme(s)</p>
            <p className="text-xs text-ink-400">₹{row.stats.totalSchemePaidINR.toLocaleString('en-IN')} paid</p>
          </div>
        ),
      },
      { id: 'scheme_paid', header: 'Gold SIP Paid', type: 'money', value: (c) => c.stats.totalSchemePaidINR, total: true, hidden: true },
    ],
    [],
  );

  const rowActions = (row: CustomerRow) => (
    <div className="flex flex-wrap items-center gap-1.5">
      {isAdminTier && (
        <button
          onClick={() => loadCustomerHistory(row.id)}
          className="px-2.5 py-1.5 bg-gold-500/10 hover:bg-gold-500/20 text-gold-400 text-xs font-bold rounded-lg border border-gold-500/30 transition inline-flex items-center gap-1"
        >
          <History className="w-3.5 h-3.5" />
          <span>360°</span>
        </button>
      )}
      {canCreateOrEdit && (
        <button
          onClick={() => handleOpenEditCustomer(row)}
          className="px-2.5 py-1.5 bg-fg/5 hover:bg-fg/10 text-ink-200 text-xs font-semibold rounded-lg border border-fg/10 inline-flex items-center gap-1"
        >
          <Edit2 className="w-3.5 h-3.5" />
          <span>Edit</span>
        </button>
      )}
      {isSalesExec && hasSpecialDayBilling && (
        <button
          onClick={() => void handleRequestDeletion(row)}
          className="px-2.5 py-1.5 bg-warning-500/15 hover:bg-warning-500/25 text-warning-300 text-xs font-semibold rounded-lg border border-warning-500/30 inline-flex items-center gap-1"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Request Delete</span>
        </button>
      )}
      {canDeleteDirectly && (
        <button
          disabled={!row.canDelete}
          onClick={() => void handleDeleteCustomer(row)}
          title={row.canDelete ? 'Permanently delete (0 invoices/schemes/payments)' : 'Blocked: customer has linked invoices, schemes, or payments'}
          className="px-2.5 py-1.5 bg-danger-500/15 hover:bg-danger-500/25 disabled:opacity-35 text-danger-300 text-xs font-semibold rounded-lg border border-danger-500/25 inline-flex items-center gap-1"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-heading mb-1 tracking-tight">
            Customers & Cross-Branch History
          </h2>
          <p className="text-ink-400 text-sm">
            Unified patron directory across Mobile App self-registrations and all showroom branches.
          </p>
        </div>
        <button
          disabled={!canCreateOrEdit}
          onClick={openNewCustomer}
          className="flex items-center space-x-2 px-4 py-2.5 bg-gold-500 text-on-accent font-bold rounded-xl hover:bg-gold-400 disabled:opacity-40 transition text-sm shadow-lg shadow-gold-500/20"
        >
          <UserPlus className="w-4 h-4" />
          <span>Register Customer</span>
        </button>
      </div>

      <SummaryCards
        cards={[
          { label: 'Total Customers', value: summary?.customers ?? 0, color: 'text-gold-400' },
          {
            label: 'Multi-Branch Shoppers',
            value: summary?.multiBranch ?? 0,
            color: 'text-purple-400',
          },
          {
            label: 'App Self-Registered',
            value: summary?.selfApp ?? 0,
            color: 'text-info-400',
          },
          {
            label: 'Lifetime Jewellery Spend',
            value: `₹${(summary?.spent ?? 0).toLocaleString('en-IN')}`,
            color: 'text-success-400',
          },
        ]}
      />

      <div className="flex flex-wrap gap-3 mb-6">
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="bg-surface border border-fg/10 rounded-xl px-4 py-2 text-sm text-ink-200 outline-none focus:border-gold-500"
        >
          <option value="">All Branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="bg-surface border border-fg/10 rounded-xl px-4 py-2 text-sm text-ink-200 outline-none focus:border-gold-500"
        >
          <option value="">All Registration Sources</option>
          <option value="SELF_APP">Mobile App Self-Registered</option>
          <option value="STAFF_ASSISTED">Created by Manager / Sales Exec</option>
          <option value="ADMIN_PANEL">Created by Admin</option>
        </select>
      </div>

      {deletionRequests.length > 0 && (
        <div className="bg-surface border border-warning-500/25 rounded-2xl p-5 mb-6 space-y-3">
          <h3 className="text-sm font-bold uppercase text-warning-300">
            Customer Deletion Requests ({deletionRequests.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {deletionRequests.map((req) => (
              <div
                key={req.id}
                className="bg-canvas border border-fg/10 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-heading">
                    {req.customer_name || 'Patron'} • <span className="font-mono text-gold-400">{req.customer_phone}</span>
                  </div>
                  <div className="text-ink-400">
                    Reason: {req.reason} • By: {req.requested_by?.name || 'Staff'}
                  </div>
                  <div className="font-mono text-[11px] text-cyan-300">
                    Status: {req.status} {req.review_note ? `(${req.review_note})` : ''}
                  </div>
                </div>
                {canDeleteDirectly && req.status === 'PENDING' && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleReviewDeletionRequest(req, 'APPROVE')}
                      className="px-2.5 py-1.5 bg-danger-600 hover:bg-danger-700 text-on-color font-bold rounded-lg"
                    >
                      Approve & Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewDeletionRequest(req, 'REJECT')}
                      className="px-2.5 py-1.5 bg-fg/10 hover:bg-fg/20 text-ink-200 font-semibold rounded-lg"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="bg-danger-500/10 border border-danger-500/20 p-4 rounded-xl mb-6 flex items-center gap-3 text-danger-400">
          <AlertCircle className="w-5 h-5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      <DataTable name="customers" title="Customers" data={NO_CUSTOMER_ROWS} server={customerServer} refreshKey={tableVersion} columns={columns} actions={rowActions} canExport={isAdminTier} />

      {/* Register Customer Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/80 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <h3 className="text-lg font-bold text-heading">
                {editingCustomer ? 'Edit Customer Details' : 'Register / Link Customer'}
              </h3>
              <button
                onClick={() => {
                  setIsCreateOpen(false);
                  setEditingCustomer(null);
                }}
                className="text-ink-400 hover:text-heading text-2xl"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  required
                  disabled={Boolean(editingCustomer)}
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                  placeholder="+91 98980 45120"
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading disabled:opacity-60 focus:border-gold-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={createForm.full_name}
                  onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })}
                  placeholder="e.g. Ramesh Patel"
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">City</label>
                  <input
                    type="text"
                    value={createForm.city}
                    onChange={(e) => setCreateForm({ ...createForm, city: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Pincode</label>
                  <input
                    type="text"
                    value={createForm.pincode}
                    onChange={(e) => setCreateForm({ ...createForm, pincode: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Address</label>
                <input
                  type="text"
                  value={createForm.address}
                  onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={createForm.date_of_birth}
                    onChange={(e) => setCreateForm({ ...createForm, date_of_birth: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Marital Status</label>
                  <select
                    value={createForm.marital_status}
                    onChange={(e) => {
                      const next = e.target.value as '' | 'MARRIED' | 'UNMARRIED';
                      setCreateForm({
                        ...createForm,
                        marital_status: next,
                        anniversary_date: next === 'MARRIED' ? createForm.anniversary_date : '',
                      });
                    }}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  >
                    <option value="">Not specified</option>
                    <option value="UNMARRIED">Unmarried</option>
                    <option value="MARRIED">Married</option>
                  </select>
                </div>
              </div>
              {createForm.marital_status === 'MARRIED' && (
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Anniversary Date</label>
                  <input
                    type="date"
                    value={createForm.anniversary_date}
                    onChange={(e) => setCreateForm({ ...createForm, anniversary_date: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">PAN Card Number</label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="ABCDE1234F"
                    value={createForm.pan_number}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        pan_number: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                      })
                    }
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading font-mono uppercase focus:border-gold-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Has GST Number?</label>
                  <select
                    value={createForm.has_gst ? 'YES' : 'NO'}
                    onChange={(e) => {
                      const yes = e.target.value === 'YES';
                      setCreateForm({
                        ...createForm,
                        has_gst: yes,
                        gst_number: yes ? createForm.gst_number : '',
                      });
                    }}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  >
                    <option value="NO">No GST</option>
                    <option value="YES">Yes (GST Return Benefit)</option>
                  </select>
                </div>
              </div>
              {createForm.has_gst && (
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">GST Number (GSTIN) *</label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    placeholder="24ABCDE1234F1Z5"
                    value={createForm.gst_number}
                    onChange={(e) =>
                      setCreateForm({
                        ...createForm,
                        gst_number: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                      })
                    }
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading font-mono uppercase focus:border-gold-500 outline-none"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Preferred Branch</label>
                <select
                  value={createForm.preferred_branch_id}
                  onChange={(e) => setCreateForm({ ...createForm, preferred_branch_id: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                >
                  <option value="">Not specified</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-ink-400">
                If this mobile number already exists from the Mobile App or another showroom, the existing customer profile is safely linked without overwriting their MPIN.
              </p>
              <div className="flex justify-end gap-3 pt-3 border-t border-fg/5">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-ink-400 hover:text-heading text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-gold-500 text-on-accent font-bold rounded-lg hover:bg-gold-400 text-sm"
                >
                  {saving ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 360 Cross-Branch Buying History Modal */}
      {selectedCustomerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/85 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden shadow-2xl flex flex-col">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <div>
                <h3 className="text-xl font-bold text-heading flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-gold-400" />
                  <span>
                    Cross-Branch Buying History:{' '}
                    {historyData?.customer?.fullName || 'Loading...'}
                  </span>
                </h3>
                {historyData && (
                  <p className="text-xs text-ink-400 mt-1">
                    {formatIndianPhone(historyData.customer.phone)} • Source:{' '}
                    {SOURCE_LABELS[historyData.customer.registrationSource]?.label ||
                      historyData.customer.registrationSource}{' '}
                    • {historyData.customer.isPhoneVerified ? 'App Phone Verified' : 'Walk-in (OTP Pending)'}
                  </p>
                )}
              </div>
              <button
                onClick={() => {
                  setSelectedCustomerId(null);
                  setHistoryData(null);
                }}
                className="text-ink-400 hover:text-heading text-2xl"
              >
                &times;
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {loadingHistory || !historyData ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="w-7 h-7 text-gold-400 animate-spin" />
                </div>
              ) : (
                <>
                  {/* Combined Totals */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-surface-2 border border-fg/5 rounded-xl p-4">
                      <p className="text-xs text-ink-400">Combined Spend</p>
                      <p className="text-2xl font-extrabold text-success-400 mt-1">
                        ₹{historyData.summary.totalSpentINR.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-ink-500 mt-0.5">
                        Across {historyData.summary.branchesVisitedCount} branch(es)
                      </p>
                    </div>
                    <div className="bg-surface-2 border border-fg/5 rounded-xl p-4">
                      <p className="text-xs text-ink-400">Total Jewellery Bills</p>
                      <p className="text-2xl font-extrabold text-heading mt-1">
                        {historyData.summary.totalInvoices}
                      </p>
                      <p className="text-[11px] text-ink-500 mt-0.5">
                        Balance Due: ₹{historyData.summary.totalBalanceDueINR.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="bg-surface-2 border border-fg/5 rounded-xl p-4">
                      <p className="text-xs text-ink-400">Gold Weight Bought</p>
                      <p className="text-2xl font-extrabold text-gold-400 mt-1">
                        {historyData.summary.totalGoldBoughtGm} gm
                      </p>
                      <p className="text-[11px] text-ink-500 mt-0.5">Direct Jewellery Purchases</p>
                    </div>
                    <div className="bg-surface-2 border border-fg/5 rounded-xl p-4">
                      <p className="text-xs text-ink-400">Gold SIP Savings</p>
                      <p className="text-2xl font-extrabold text-info-400 mt-1">
                        ₹{historyData.summary.totalSchemePaidINR.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-ink-500 mt-0.5">
                        {historyData.summary.schemesCount} Scheme(s) • {historyData.summary.totalSchemeGoldGm} gm
                      </p>
                    </div>
                  </div>

                  {/* Patron Profile, KYC & GST Info */}
                  <div className="bg-surface-2 border border-fg/5 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-ink-400">Email:</span>{' '}
                      <span className="text-heading font-medium">{historyData.customer.email || '-'}</span>
                    </div>
                    <div>
                      <span className="text-ink-400">Address:</span>{' '}
                      <span className="text-heading font-medium">
                        {[historyData.customer.address, historyData.customer.city, historyData.customer.pincode]
                          .filter(Boolean)
                          .join(', ') || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-400">DOB / Marital:</span>{' '}
                      <span className="text-heading font-medium">
                        {historyData.customer.dateOfBirth || '-'}
                        {historyData.customer.maritalStatus
                          ? ` • ${historyData.customer.maritalStatus === 'MARRIED' ? 'Married' : 'Unmarried'}`
                          : ''}
                        {historyData.customer.maritalStatus === 'MARRIED' && historyData.customer.anniversaryDate
                          ? ` (Anniv: ${historyData.customer.anniversaryDate})`
                          : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-400">PAN Card:</span>{' '}
                      <span className="font-mono text-gold-400 font-semibold">
                        {historyData.customer.panNumber || '-'}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-ink-400">GSTIN (GST Return Benefit):</span>{' '}
                      {historyData.customer.gstNumber ? (
                        <span className="font-mono text-success-400 font-semibold">
                          {historyData.customer.gstNumber} (GST Benefit Enabled)
                        </span>
                      ) : (
                        <span className="text-ink-500">Not Registered</span>
                      )}
                    </div>
                  </div>

                  {/* Branch-wise Breakdown */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-bold text-gold-400 uppercase tracking-wider flex items-center gap-2">
                        <Building2 className="w-4 h-4" /> Branch-wise Buying Breakdown
                      </h4>
                      {historyBranchFilter && (
                        <button
                          onClick={() => loadCustomerHistory(selectedCustomerId, '')}
                          className="text-xs text-info-400 hover:underline"
                        >
                          Show All Branches Combined
                        </button>
                      )}
                    </div>
                    {historyData.branchBreakdown.length === 0 ? (
                      <p className="text-sm text-ink-500 italic">No purchases or schemes recorded yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {historyData.branchBreakdown.map((br) => {
                          const isSelected = historyBranchFilter === br.branchId;
                          return (
                            <button
                              key={br.branchId}
                              onClick={() =>
                                loadCustomerHistory(selectedCustomerId, isSelected ? '' : br.branchId)
                              }
                              className={`text-left p-4 rounded-xl border transition ${isSelected
                                  ? 'bg-gold-500/10 border-gold-500/50'
                                  : 'bg-surface-2 border-fg/5 hover:border-fg/20'
                                }`}
                            >
                              <div className="flex justify-between items-start">
                                <div>
                                  <p className="font-bold text-heading text-sm">{br.branchName}</p>
                                  <p className="text-xs text-ink-400">
                                    {br.branchCode}{br.city ? ` • ${br.city}` : ''}
                                  </p>
                                </div>
                                <span className="text-sm font-extrabold text-success-400">
                                  ₹{br.totalSpentINR.toLocaleString('en-IN')}
                                </span>
                              </div>
                              <p className="text-xs text-ink-300 mt-2">
                                {br.invoicesCount} Bill(s) ({br.totalGoldBoughtGm} gm) •{' '}
                                {br.schemesCount} Scheme(s) (₹{br.totalSchemePaidINR.toLocaleString('en-IN')})
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Itemized Invoices */}
                  <div>
                    <h4 className="text-sm font-bold text-heading uppercase tracking-wider mb-3">
                      Jewellery Purchase Invoices ({historyData.invoices.length})
                    </h4>
                    {historyData.invoices.length === 0 ? (
                      <div className="bg-canvas border border-fg/5 rounded-xl p-6 text-center text-ink-500 text-sm">
                        No jewellery invoices found for the selected filter.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {historyData.invoices.map((inv) => (
                          <div key={inv.id} className="bg-surface-2 border border-fg/10 rounded-xl p-4">
                            <div className="flex flex-wrap justify-between items-start gap-2 pb-3 border-b border-fg/5">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-gold-400">
                                    {inv.invoiceNumber}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-fg/5 text-xs text-ink-200">
                                    {inv.branch.name} ({inv.branch.code})
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-success-500/10 text-success-400 text-xs">
                                    {inv.status}
                                  </span>
                                </div>
                                <p className="text-xs text-ink-400 mt-1">
                                  {showDateTime(inv.purchasedAt)}
                                  {inv.salesExecutive ? ` • Sales: ${inv.salesExecutive.name}` : ''}
                                  {inv.cashier ? ` • Cashier: ${inv.cashier.name}` : ''}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-lg font-extrabold text-heading">
                                  ₹{inv.totalAmount.toLocaleString('en-IN')}
                                </p>
                                <p className="text-xs text-ink-400">
                                  Paid: ₹{inv.amountPaid.toLocaleString('en-IN')}
                                  {inv.balanceDue > 0 ? ` • Due: ₹${inv.balanceDue.toLocaleString('en-IN')}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 space-y-1.5">
                              {inv.items.map((item) => (
                                <div key={item.id} className="flex justify-between text-xs text-ink-300">
                                  <span>
                                    {item.item_name} ({item.material} {purityLabel(item.purity, item.material)} • {item.net_weight_gm}g × {item.quantity})
                                  </span>
                                  <span className="font-semibold text-heading">
                                    ₹{item.line_total.toLocaleString('en-IN')}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Gold Schemes */}
                  {historyData.schemes.length > 0 && (
                    <div>
                      <h4 className="text-sm font-bold text-gold-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Coins className="w-4 h-4" /> Gold SIP Schemes ({historyData.schemes.length})
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {historyData.schemes.map((s) => (
                          <div key={s.id} className="bg-surface-2 border border-fg/5 rounded-xl p-4">
                            <div className="flex justify-between">
                              <span className="font-mono font-bold text-heading text-sm">{s.schemeNumber}</span>
                              <span className="text-xs px-2 py-0.5 rounded bg-gold-500/10 text-gold-400">
                                {s.status}
                              </span>
                            </div>
                            <p className="text-xs text-ink-400 mt-1">
                              {s.branch.name} ({s.branch.code}) • {s.openingSource}
                            </p>
                            <p className="text-xs text-ink-200 mt-2">
                              EMI: ₹{s.monthlyInstallment.toLocaleString('en-IN')} • {s.totalInstallmentsPaid}/10 Paid •{' '}
                              <span className="text-success-400 font-semibold">
                                ₹{s.totalAmountPaid.toLocaleString('en-IN')}
                              </span>{' '}
                              ({s.totalGoldWeightGm} gm)
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
