import { useState, useMemo } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Loader2,
  AlertCircle,
  MapPin,
  Users,
  ArrowRightLeft,
  History,
  Building2,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import type { BranchRecord as Branch } from '../store/branchStore';
import {
  formatIndianPhone,
  INDIAN_MOBILE_ERROR,
  isValidIndianMobile,
  normalizeIndianPhone,
} from '../utils/phone';
import { DataTable, type Column } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { API_BASE } from '../utils/api';
import { PasswordInput } from '../components/PasswordInput';
import { ImageField } from './website/ImageField';
import { indiaDay, indiaInputToIso, showDate } from '../utils/date';
import { askConfirm } from '../store/askStore';
import { notify } from '../utils/notify';

const EMPTY_WEB = { slug: '', whatsapp: '', email: '', opening_hours: '', map_url: '', latitude: '', longitude: '', image_url: '', website_description: '' };
type WebFields = typeof EMPTY_WEB;
const webInput = 'w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none';

interface BranchStaffMember {
  assignmentId: string;
  employeeId: string;
  name: string;
  email: string | null;
  mobile: string | null;
  employeeCode: string;
  assignedRole: string;
  isPrimary: boolean;
  effectiveFrom: string;
}

const BRANCH_STAFF_ROLES = [
  {
    key: 'salesExecutives',
    role: 'SALES_EXECUTIVE',
    shortLabel: 'Sales',
    label: 'Sales Executives',
    optionLabel: 'Sales Executive',
    badgeClass: 'bg-info-500/10 text-info-400 border-info-500/20',
    headingClass: 'text-info-400',
  },
  {
    key: 'cashiers',
    role: 'CASHIER',
    shortLabel: 'Cashier',
    label: 'Cashiers',
    optionLabel: 'Cashier',
    badgeClass: 'bg-success-500/10 text-success-400 border-success-500/20',
    headingClass: 'text-success-400',
  },
  {
    key: 'managers',
    role: 'MANAGER',
    shortLabel: 'Mgr',
    label: 'Branch Managers',
    optionLabel: 'Branch Manager',
    badgeClass: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    headingClass: 'text-purple-400',
  },
  {
    key: 'supervisors',
    role: 'SUPERVISOR',
    shortLabel: 'Supervisor',
    label: 'Supervisors',
    optionLabel: 'Supervisor',
    badgeClass: 'bg-fuchsia-500/10 text-fuchsia-300 border-fuchsia-500/20',
    headingClass: 'text-fuchsia-300',
  },
  {
    key: 'purchaseOperators',
    role: 'PURCHASE_OPERATOR',
    shortLabel: 'Purchase Op',
    label: 'Purchase Operators',
    optionLabel: 'Purchase Operator',
    badgeClass: 'bg-warning-500/10 text-warning-300 border-warning-500/20',
    headingClass: 'text-warning-300',
  },
  {
    key: 'barcodeOperators',
    role: 'BARCODE_OPERATOR',
    shortLabel: 'Barcode Op',
    label: 'Barcode Operators',
    optionLabel: 'Barcode Operator',
    badgeClass: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20',
    headingClass: 'text-cyan-300',
  },
  {
    key: 'productManagers',
    role: 'PRODUCT_MANAGER',
    shortLabel: 'Product Mgr',
    label: 'Product Managers',
    optionLabel: 'Product Manager',
    badgeClass: 'bg-info-500/10 text-info-300 border-info-500/20',
    headingClass: 'text-info-300',
  },
  {
    key: 'priceManagers',
    role: 'PRICE_MANAGER',
    shortLabel: 'Price Mgr',
    label: 'Price Managers',
    optionLabel: 'Price Manager',
    badgeClass: 'bg-warning-500/10 text-warning-300 border-warning-500/20',
    headingClass: 'text-warning-300',
  },
] as const;

type BranchRoleKey = (typeof BRANCH_STAFF_ROLES)[number]['key'];

function getRoleMeta(role: string) {
  return BRANCH_STAFF_ROLES.find((item) => item.role === role);
}

export default function Branches() {
  const { token, user } = useAuthStore();
  const isSuperOrAdmin = !user || user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  const { branches, loading, error, refreshBranches } = useSyncedBranches();

  // Add/Edit Branch Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    address: '',
    city: '',
    phone: '',
    status: 'ACTIVE',
  });
  const [webData, setWebData] = useState<WebFields>(EMPTY_WEB);
  const [showWeb, setShowWeb] = useState(false);
  const [saving, setSaving] = useState(false);

  // Branch Staff Roster Modal
  const [selectedBranchForStaff, setSelectedBranchForStaff] = useState<Branch | null>(null);
  const [rosterData, setRosterData] = useState<any | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(false);

  // Assign Existing Employee Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [availableStaff, setAvailableStaff] = useState<any[]>([]);
  const [assignForm, setAssignForm] = useState({
    employee_id: '',
    role: 'SALES_EXECUTIVE',
    is_primary: true,
  });
  const [assigning, setAssigning] = useState(false);

  // Create & Assign New Staff Modal (directly from selected branch)
  const [isCreateStaffModalOpen, setIsCreateStaffModalOpen] = useState(false);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [newStaffForm, setNewStaffForm] = useState({
    name: '',
    mobile: '',
    password: '',
    role: 'SALES_EXECUTIVE',
    employee_code: '',
  });

  // Transfer Employee Modal
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferTargetEmployee, setTransferTargetEmployee] = useState<any | null>(null);
  const [transferForm, setTransferForm] = useState({
    destination_branch_id: '',
    effective_date: indiaDay(),
    reason: '',
  });
  const [transferring, setTransferring] = useState(false);

  // Transfer History Modal
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [transferHistoryList, setTransferHistoryList] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const handleOpenModal = (branch?: Branch) => {
    if (branch) {
      setEditingId(branch.id);
      setFormData({
        code: branch.code || '',
        name: branch.name,
        address: branch.address || '',
        city: branch.city || '',
        phone: branch.phone || '',
        status: branch.status || 'ACTIVE',
      });
      setWebData(
        Object.fromEntries(
          (Object.keys(EMPTY_WEB) as (keyof WebFields)[]).map((k) => [k, branch[k] === null || branch[k] === undefined ? '' : String(branch[k])]),
        ) as WebFields,
      );
    } else {
      setEditingId(null);
      setFormData({ code: '', name: '', address: '', city: '', phone: '', status: 'ACTIVE' });
      setWebData(EMPTY_WEB);
    }
    setShowWeb(false);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return notify.error('No auth token found. Please log in again.');

    setSaving(true);
    try {
      const url = editingId
        ? `${API_BASE}/admin/branches/${editingId}`
        : `${API_BASE}/admin/branches`;

      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...formData,
          ...webData,
          latitude: webData.latitude.trim() === '' ? null : Number(webData.latitude),
          longitude: webData.longitude.trim() === '' ? null : Number(webData.longitude),
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Failed to save');
      }

      setIsModalOpen(false);
      await refreshBranches();
    } catch (err: any) {
      notify.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return notify.error('No auth token found.');
    const text = 'Are you sure you want to deactivate this branch? Schemes and payments will remain preserved.';
    if (!(await askConfirm({ title: 'Deactivate this branch?', text, yes: 'Deactivate', danger: true }))) return;

    try {
      const res = await fetch(`${API_BASE}/admin/branches/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Failed to delete');
      }

      await refreshBranches();
    } catch (err: any) {
      notify.error(err);
    }
  };

  const handleOpenStaffRoster = async (branch: Branch) => {
    setSelectedBranchForStaff(branch);
    setLoadingRoster(true);
    try {
      const res = await fetch(`${API_BASE}/admin/branches/${branch.id}/staff`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setRosterData(data);
    } catch (e) {
      notify.error('Failed to load staff roster');
    } finally {
      setLoadingRoster(false);
    }
  };

  const handleOpenAssignModal = async () => {
    try {
      const res = await fetch(`${API_BASE}/admin/branches/available-staff`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setAvailableStaff(data.data || []);
      if (data.data?.length > 0) {
        const firstEmp = data.data[0];
        setAssignForm((prev) => ({
          ...prev,
          employee_id: firstEmp.id,
          role: firstEmp.role || prev.role,
        }));
      }
      setIsAssignModalOpen(true);
    } catch (e) {
      notify.error('Failed to load available staff');
    }
  };

  const handleAssignSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchForStaff) return;
    setAssigning(true);
    try {
      const res = await fetch(`${API_BASE}/admin/branches/assign-employee`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          branch_id: selectedBranchForStaff.id,
          employee_id: assignForm.employee_id,
          role: assignForm.role,
          is_primary: assignForm.is_primary,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to assign staff');
      }

      setIsAssignModalOpen(false);
      handleOpenStaffRoster(selectedBranchForStaff);
      await refreshBranches();
    } catch (err: any) {
      notify.error(err);
    } finally {
      setAssigning(false);
    }
  };

  const handleCreateStaffForBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBranchForStaff) return;
    if (!isValidIndianMobile(newStaffForm.mobile)) {
      notify.check(INDIAN_MOBILE_ERROR);
      return;
    }
    setCreatingStaff(true);
    try {
      const res = await fetch(`${API_BASE}/admin/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...newStaffForm,
          mobile: normalizeIndianPhone(newStaffForm.mobile),
          employee_code: newStaffForm.employee_code || undefined,
          branch_id: selectedBranchForStaff.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to create staff member');
      }
      setIsCreateStaffModalOpen(false);
      setNewStaffForm({
        name: '',
        mobile: '',
        password: '',
        role: 'SALES_EXECUTIVE',
        employee_code: '',
      });
      handleOpenStaffRoster(selectedBranchForStaff);
      await refreshBranches();
    } catch (err: any) {
      notify.error(err);
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleOpenTransferModal = (emp: any) => {
    setTransferTargetEmployee(emp);
    const dest = branches.find((b) => b.id !== selectedBranchForStaff?.id);
    setTransferForm({
      destination_branch_id: dest?.id || '',
      effective_date: indiaDay(),
      reason: '',
    });
    setIsTransferModalOpen(true);
  };

  const handleTransferSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTargetEmployee) return;
    setTransferring(true);
    try {
      const res = await fetch(`${API_BASE}/admin/branches/transfer-employee`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          employee_id: transferTargetEmployee.employeeId,
          destination_branch_id: transferForm.destination_branch_id,
          // Midnight in India; the server reads a day without a time as 5:30 am
          effective_date: indiaInputToIso(`${transferForm.effective_date}T00:00`),
          reason: transferForm.reason,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to transfer employee');
      }

      setIsTransferModalOpen(false);
      if (selectedBranchForStaff) {
        handleOpenStaffRoster(selectedBranchForStaff);
      }
      await refreshBranches();
      notify.done('Employee transferred successfully. Historical attribution remains preserved.');
    } catch (err: any) {
      notify.error(err);
    } finally {
      setTransferring(false);
    }
  };

  const handleOpenHistoryModal = async () => {
    setIsHistoryModalOpen(true);
    setLoadingHistory(true);
    try {
      const res = await fetch(`${API_BASE}/admin/branches/transfer-history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setTransferHistoryList(data.data || []);
    } catch (e) {
      notify.error('Failed to load transfer history');
    } finally {
      setLoadingHistory(false);
    }
  };

  const columns = useMemo<Column<Branch>[]>(
    () => [
      {
        id: 'code',
        header: 'Code',
        type: 'text',
        value: (b) => b.code,
        cell: (row) => (
          <span className="font-mono text-gold-400 font-extrabold text-sm px-2.5 py-1 bg-gold-500/10 rounded-md border border-gold-500/20">
            {row.code}
          </span>
        ),
        size: 90,
      },
      {
        id: 'name',
        header: 'Branch',
        type: 'text',
        value: (b) => b.name,
        cell: (row) => (
          <div>
            <p className="font-bold text-heading text-base">{row.name}</p>
            <div className="flex items-center text-ink-400 text-sm mt-1">
              <MapPin className="w-3.5 h-3.5 mr-1" />
              {row.city}
            </div>
          </div>
        ),
      },
      { id: 'city', header: 'City', type: 'choice', value: (b) => b.city, hidden: true },
      { id: 'phone', header: 'Contact', type: 'text', value: (b) => b.phone },
      {
        id: 'staff',
        header: 'Staff',
        type: 'number',
        value: (b) => b.counts?.totalStaff ?? 0,
        total: true,
        cell: (row) => {
          const c = row.counts;
          const activeBadges = BRANCH_STAFF_ROLES.map((meta) => ({
            ...meta,
            count: Number(c?.[meta.key as BranchRoleKey] || 0),
          })).filter((item) => item.count > 0);

          if (activeBadges.length === 0) {
            return (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs bg-fg/5 text-ink-400 border border-fg/10">
                0 Staff Assigned
              </span>
            );
          }

          return (
            <div className="flex flex-wrap items-center gap-1.5 max-w-md">
              {activeBadges.map((item) => (
                <span key={item.role} className={`px-2 py-0.5 rounded text-xs font-medium border ${item.badgeClass}`}>
                  {item.count} {item.shortLabel}
                </span>
              ))}
            </div>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        type: 'choice',
        value: (b) => (b.status === 'ACTIVE' ? 'Active' : 'Inactive'),
        cell: (row) => (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
              row.status === 'ACTIVE'
                ? 'bg-success-500/10 text-success-400 border border-success-500/20'
                : 'bg-danger-500/10 text-danger-400 border border-danger-500/20'
            }`}
          >
            {row.status === 'ACTIVE' ? 'Active' : 'Inactive'}
          </span>
        ),
      },
      { id: 'address', header: 'Address', type: 'text', value: (b) => b.address, hidden: true },
    ],
    [],
  );

  const rowActions = (row: Branch) => (
    <div className="flex items-center space-x-2">
      <button
        onClick={() => handleOpenStaffRoster(row)}
        className="px-3 py-1.5 bg-gold-500/10 hover:bg-gold-500/20 text-gold-400 text-xs font-bold rounded-lg border border-gold-500/30 transition flex items-center gap-1.5"
      >
        <Users className="w-3.5 h-3.5" />
        <span>Staff Roster ({row.counts?.totalStaff || 0})</span>
      </button>
      <button onClick={() => handleOpenModal(row)} className="p-2 text-ink-400 hover:text-heading hover:bg-fg/5 rounded-lg transition">
        <Edit2 className="w-4 h-4" />
      </button>
      <button onClick={() => handleDelete(row.id)} className="p-2 text-ink-400 hover:text-danger-400 hover:bg-danger-500/10 rounded-lg transition">
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <div className="pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-heading mb-1 tracking-tight">Showroom Branches</h2>
          <p className="text-ink-400 text-[14px]">
            Dynamic branch management & staff assignment across SARA jewellery stores.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleOpenHistoryModal}
            className="flex items-center space-x-2 px-3.5 py-2 bg-surface-2 border border-fg/10 text-ink-300 rounded-lg hover:text-heading hover:bg-fg/5 transition text-[14px] font-medium"
          >
            <History className="w-4 h-4 text-gold-400" />
            <span>Transfer History</span>
          </button>
          <button
            onClick={() => handleOpenModal()}
            className="flex items-center space-x-2 px-3.5 py-2 bg-gold-500 text-on-accent font-semibold rounded-lg hover:bg-gold-400 transition text-[14px] shadow-lg shadow-gold-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Add Branch</span>
          </button>
        </div>
      </div>

      <SummaryCards
        cards={[
          { label: 'Total Showroom Branches', value: branches.length, color: 'text-gold-400' },
          {
            label: 'Active Network Branches',
            value: branches.filter((b) => b.status === 'ACTIVE').length,
            color: 'text-success-400',
          },
          {
            label: 'Total Staff Assigned',
            value: branches.reduce((sum, b) => sum + (b.counts?.totalStaff || 0), 0),
            color: 'text-info-400',
          },
        ]}
      />

      {error && (
        <div className="bg-danger-500/10 border border-danger-500/20 p-4 rounded-xl mb-8 flex items-start space-x-3 text-danger-400">
          <AlertCircle className="w-5 h-5" />
          <p>{error}</p>
        </div>
      )}

      {loading && branches.length === 0 ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-gold-500 animate-spin" />
        </div>
      ) : (
        <DataTable name="branches" title="Branches" data={branches} columns={columns} actions={rowActions} />
      )}

      {/* MODAL 1: Add/Edit Branch */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/80 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <h3 className="text-xl font-bold text-heading">{editingId ? 'Edit Branch' : 'New Branch'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-ink-400 hover:text-heading transition text-2xl">
                &times;
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                    Branch Code (Unique) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. WAG, ALK"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading font-mono uppercase focus:border-gold-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                    Branch Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">City</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Phone</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Address</label>
                  <textarea
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading h-20 resize-none focus:border-gold-500 outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-fg/10">
                <button
                  type="button"
                  onClick={() => setShowWeb((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-heading"
                >
                  <span>Website details (showroom page)</span>
                  <span className="text-ink-400">{showWeb ? '−' : '+'}</span>
                </button>
                {showWeb && (
                  <div className="grid grid-cols-2 gap-4 border-t border-fg/10 p-4">
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Page address</label>
                      <input className={webInput} placeholder="e.g. alkapuri-vadodara" value={webData.slug}
                        onChange={(e) => setWebData({ ...webData, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })} />
                      <p className="mt-1 text-xs text-ink-500">Website page: /stores/{webData.slug || '<page-address>'}. Leave empty to use the branch code.</p>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">WhatsApp</label>
                      <input className={webInput} placeholder="919913387779" value={webData.whatsapp} onChange={(e) => setWebData({ ...webData, whatsapp: e.target.value.replace(/\D/g, '') })} />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Email</label>
                      <input type="email" className={webInput} value={webData.email} onChange={(e) => setWebData({ ...webData, email: e.target.value })} />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Opening hours</label>
                      <textarea className={`${webInput} h-16 resize-none`} placeholder={'Mon–Sat 11:00 AM – 8:00 PM\nSunday closed'} value={webData.opening_hours} onChange={(e) => setWebData({ ...webData, opening_hours: e.target.value })} />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Google Maps link</label>
                      <input className={webInput} placeholder="https://maps.app.goo.gl/…" value={webData.map_url} onChange={(e) => setWebData({ ...webData, map_url: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Latitude</label>
                      <input inputMode="decimal" className={webInput} placeholder="22.3106" value={webData.latitude} onChange={(e) => setWebData({ ...webData, latitude: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Longitude</label>
                      <input inputMode="decimal" className={webInput} placeholder="73.1700" value={webData.longitude} onChange={(e) => setWebData({ ...webData, longitude: e.target.value })} />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Showroom photo</label>
                      <ImageField value={webData.image_url} onChange={(v) => setWebData({ ...webData, image_url: v })} />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-ink-400 uppercase mb-1">About this showroom</label>
                      <textarea className={`${webInput} h-20 resize-none`} value={webData.website_description} onChange={(e) => setWebData({ ...webData, website_description: e.target.value })} />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-fg/5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 text-ink-400 hover:text-heading transition font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-gold-500 text-on-accent font-bold rounded-lg hover:bg-gold-400 transition"
                >
                  {saving ? 'Saving...' : 'Save Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Branch Staff Roster */}
      {selectedBranchForStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/85 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <div>
                <h3 className="text-xl font-bold text-heading flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-gold-400" />
                  Staff Roster: {selectedBranchForStaff.name} ({selectedBranchForStaff.code})
                </h3>
                <p className="text-xs text-ink-400 mt-1">
                  All assigned branch roles &amp; staff details ({rosterData?.totalCount || 0} active members; Super Admin &amp; Admin excluded).
                </p>
              </div>
              <div className="flex items-center gap-3">
                {isSuperOrAdmin && (
                  <>
                    <button
                      onClick={() => setIsCreateStaffModalOpen(true)}
                      className="px-3.5 py-1.5 bg-gold-500 text-on-accent rounded-lg text-xs font-bold hover:bg-gold-400 transition"
                    >
                      + Create &amp; Assign Staff
                    </button>
                    <button
                      onClick={handleOpenAssignModal}
                      className="px-3.5 py-1.5 bg-info-600 text-on-color rounded-lg text-xs font-bold hover:bg-info-700 transition"
                    >
                      + Assign Existing
                    </button>
                  </>
                )}
                <button
                  onClick={() => setSelectedBranchForStaff(null)}
                  className="text-ink-400 hover:text-heading transition text-2xl"
                >
                  &times;
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {loadingRoster ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-6 h-6 text-gold-400 animate-spin" />
                </div>
              ) : (
                <>
                  {/* Role Summary Strip */}
                  <div className="flex flex-wrap gap-2 pb-2 border-b border-fg/5">
                    {BRANCH_STAFF_ROLES.map((meta) => {
                      const list: BranchStaffMember[] = rosterData?.[meta.key] || [];
                      return (
                        <span
                          key={meta.role}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            list.length > 0
                              ? meta.badgeClass
                              : 'bg-fg/[0.02] text-ink-500 border-fg/5'
                          }`}
                        >
                          {meta.shortLabel}: {list.length}
                        </span>
                      );
                    })}
                  </div>

                  {(rosterData?.totalCount || 0) === 0 ? (
                    <p className="text-sm text-ink-400 italic bg-canvas p-4 rounded-xl text-center">
                      No operational staff members assigned to this branch yet.
                    </p>
                  ) : (
                    BRANCH_STAFF_ROLES.map((meta) => {
                      const members: BranchStaffMember[] = rosterData?.[meta.key] || [];
                      if (members.length === 0) return null;
                      return (
                        <div key={meta.role}>
                          <h4 className={`text-sm font-bold uppercase tracking-wider mb-3 flex items-center gap-2 ${meta.headingClass}`}>
                            <span>{meta.label} ({members.length})</span>
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {members.map((emp) => {
                              const empRoleMeta = getRoleMeta(emp.assignedRole);
                              return (
                                <div
                                  key={emp.assignmentId}
                                  className="bg-surface-2 border border-fg/5 rounded-xl p-4 flex justify-between items-start gap-3"
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-heading">{emp.name}</span>
                                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${empRoleMeta?.badgeClass || meta.badgeClass}`}>
                                        {empRoleMeta?.optionLabel || emp.assignedRole}
                                      </span>
                                      {emp.isPrimary && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-gold-500/15 text-gold-300 border border-gold-500/30">
                                          Primary
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs text-gold-400 font-mono">
                                      {emp.employeeCode}
                                    </div>
                                    <div className="text-xs text-ink-400">
                                      {emp.mobile ? formatIndianPhone(emp.mobile) : '-'}
                                      {emp.email ? ` • ${emp.email}` : ''}
                                    </div>
                                    {emp.effectiveFrom && (
                                      <div className="text-[11px] text-ink-500">
                                        Active since {showDate(emp.effectiveFrom)}
                                      </div>
                                    )}
                                  </div>
                                  <button
                                    onClick={() => handleOpenTransferModal(emp)}
                                    className="px-3 py-1.5 bg-gold-500/10 hover:bg-gold-500/20 text-gold-400 rounded-lg text-xs font-bold border border-gold-500/30 transition flex items-center gap-1 shrink-0"
                                  >
                                    <ArrowRightLeft className="w-3 h-3" />
                                    <span>Transfer</span>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              )}
            </div>

            <div className="p-2 border-t border-fg/5 bg-surface-2 flex justify-end">
              <button
                onClick={() => setSelectedBranchForStaff(null)}
                className="px-5 py-2 bg-fg/10 hover:bg-fg/20 text-heading rounded-lg transition text-sm font-semibold"
              >
                Close Roster
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Assign Employee Modal */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/85 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <h3 className="text-lg font-bold text-heading">Assign Staff to Branch</h3>
              <button onClick={() => setIsAssignModalOpen(false)} className="text-ink-400 hover:text-heading transition">
                &times;
              </button>
            </div>

            <form onSubmit={handleAssignSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                  Select Employee *
                </label>
                <select
                  required
                  value={assignForm.employee_id}
                  onChange={(e) => {
                    const selected = availableStaff.find((s) => s.id === e.target.value);
                    setAssignForm({
                      ...assignForm,
                      employee_id: e.target.value,
                      role: selected?.role || assignForm.role,
                    });
                  }}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                >
                  {availableStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.employeeCode}) - {getRoleMeta(s.role)?.optionLabel || s.role}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                  Assigned Role *
                </label>
                <select
                  value={assignForm.role}
                  onChange={(e) => setAssignForm({ ...assignForm, role: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                >
                  {BRANCH_STAFF_ROLES.map((meta) => (
                    <option key={meta.role} value={meta.role}>
                      {meta.optionLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="primaryCheck"
                  checked={assignForm.is_primary}
                  onChange={(e) => setAssignForm({ ...assignForm, is_primary: e.target.checked })}
                  className="w-4 h-4 rounded text-gold-500"
                />
                <label htmlFor="primaryCheck" className="text-sm text-ink-300">
                  Set as primary branch assignment
                </label>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-fg/5">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 text-ink-400 hover:text-heading transition text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assigning}
                  className="px-5 py-2 bg-info-600 text-on-color font-bold rounded-lg hover:bg-info-700 transition text-sm"
                >
                  {assigning ? 'Assigning...' : 'Assign Staff'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3B: Create & Assign New Staff to This Branch */}
      {isCreateStaffModalOpen && selectedBranchForStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/85 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <div>
                <h3 className="text-lg font-bold text-heading">Create Staff for {selectedBranchForStaff.code}</h3>
                <p className="text-xs text-ink-400 mt-0.5">{selectedBranchForStaff.name}</p>
              </div>
              <button onClick={() => setIsCreateStaffModalOpen(false)} className="text-ink-400 hover:text-heading text-2xl">
                &times;
              </button>
            </div>
            <form onSubmit={handleCreateStaffForBranch} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Role *</label>
                <select
                  value={newStaffForm.role}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, role: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                >
                  {BRANCH_STAFF_ROLES.map((meta) => (
                    <option key={meta.role} value={meta.role}>
                      {meta.optionLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newStaffForm.name}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, name: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Mobile *</label>
                <input
                  type="tel"
                  required
                  value={newStaffForm.mobile}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, mobile: e.target.value })}
                  placeholder="+91 98980 45120"
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Password *</label>
                  <PasswordInput
                    required
                    minLength={6}
                    value={newStaffForm.password}
                    onChange={(e) => setNewStaffForm({ ...newStaffForm, password: e.target.value })}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-gold-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Code (Optional)</label>
                  <input
                    type="text"
                    value={newStaffForm.employee_code}
                    onChange={(e) => setNewStaffForm({ ...newStaffForm, employee_code: e.target.value.toUpperCase() })}
                    placeholder="Auto"
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading font-mono uppercase focus:border-gold-500 outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-fg/5">
                <button
                  type="button"
                  onClick={() => setIsCreateStaffModalOpen(false)}
                  className="px-4 py-2 text-ink-400 hover:text-heading text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingStaff}
                  className="px-5 py-2 bg-gold-500 text-on-accent font-bold rounded-lg hover:bg-gold-400 text-sm"
                >
                  {creatingStaff ? 'Creating...' : 'Create & Assign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Transfer Employee Modal */}
      {isTransferModalOpen && transferTargetEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/85 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <div>
                <h3 className="text-lg font-bold text-heading flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-gold-400" />
                  Transfer Employee
                </h3>
                <p className="text-xs text-ink-400 mt-1">
                  Moving {transferTargetEmployee.name} ({transferTargetEmployee.employeeCode})
                </p>
              </div>
              <button onClick={() => setIsTransferModalOpen(false)} className="text-ink-400 hover:text-heading transition">
                &times;
              </button>
            </div>

            <form onSubmit={handleTransferSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                  Destination Showroom Branch *
                </label>
                <select
                  required
                  value={transferForm.destination_branch_id}
                  onChange={(e) => setTransferForm({ ...transferForm, destination_branch_id: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-4 py-2.5 text-heading focus:border-gold-500 outline-none"
                >
                  {branches
                    .filter((b) => b.id !== selectedBranchForStaff?.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                  Effective Date *
                </label>
                <input
                  type="date"
                  required
                  value={transferForm.effective_date}
                  onChange={(e) => setTransferForm({ ...transferForm, effective_date: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-4 py-2.5 text-heading focus:border-gold-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
                  Transfer Reason / Notes
                </label>
                <textarea
                  placeholder="e.g. Relocated to Waghodia showroom expansion"
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-4 py-2.5 text-heading h-20 resize-none focus:border-gold-500 outline-none"
                />
              </div>

              <div className="bg-surface-2 p-3 rounded-lg border border-gold-500/20 text-xs text-gold-300">
                ⚠️ Past schemes and payments will continue to retain {transferTargetEmployee.name}'s original branch and attribution.
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-fg/5">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="px-4 py-2 text-ink-400 hover:text-heading transition text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={transferring}
                  className="px-5 py-2 bg-gold-500 text-on-accent font-bold rounded-lg hover:bg-gold-400 transition text-sm"
                >
                  {transferring ? 'Transferring...' : 'Confirm Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: Permanent Transfer History Audit Log */}
      {isHistoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/85 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <div>
                <h3 className="text-xl font-bold text-heading flex items-center gap-2">
                  <History className="w-5 h-5 text-gold-400" />
                  Permanent Employee Transfer History (Audit Trail)
                </h3>
                <p className="text-xs text-ink-400 mt-1">
                  Complete audit log of all historical staff movements between branches.
                </p>
              </div>
              <button
                onClick={() => setIsHistoryModalOpen(false)}
                className="text-ink-400 hover:text-heading transition text-2xl"
              >
                &times;
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              {loadingHistory ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-6 h-6 text-gold-400 animate-spin" />
                </div>
              ) : transferHistoryList.length === 0 ? (
                <p className="text-center text-ink-500 py-12">No employee transfers recorded yet.</p>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-fg/10 text-ink-400 bg-surface-2 uppercase">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Employee</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">From Branch</th>
                      <th className="py-2.5 px-3">To Branch</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3">Authorized By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fg/5 text-ink-200">
                    {transferHistoryList.map((h) => (
                      <tr key={h.id} className="hover:bg-fg/[0.02]">
                        <td className="py-3 px-3 text-ink-400">
                          {showDate(h.effectiveAt)}
                        </td>
                        <td className="py-3 px-3 font-bold text-heading">
                          {h.employeeName} ({h.employeeCode})
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded text-[10px] bg-info-500/20 text-info-400 font-bold">
                            {h.role}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-ink-300">{h.fromBranch}</td>
                        <td className="py-3 px-3 font-bold text-gold-400">{h.toBranch}</td>
                        <td className="py-3 px-3 text-ink-400 max-w-xs truncate">{h.reason || '-'}</td>
                        <td className="py-3 px-3 text-ink-400">{h.transferredBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="p-2 border-t border-fg/5 bg-surface-2 flex justify-end">
              <button
                onClick={() => setIsHistoryModalOpen(false)}
                className="px-5 py-2 bg-fg/10 hover:bg-fg/20 text-heading rounded-lg transition text-sm font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
