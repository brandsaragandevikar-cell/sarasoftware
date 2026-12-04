import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  UserPlus,
  Edit2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  MapPin,
  Power,
  Building2,
  History,
  RotateCcw,
} from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import {
  formatIndianPhone,
  INDIAN_MOBILE_ERROR,
  isValidIndianMobile,
  normalizeIndianPhone,
} from '../utils/phone';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { API_BASE } from '../utils/api';
import { PasswordInput } from '../components/PasswordInput';

interface AssignedBranchInfo {
  assignmentId: string;
  branchId: string;
  code: string;
  name: string;
  city?: string;
  assignedRole: string;
  isPrimary: boolean;
  effectiveTo?: string | null;
}

interface LifecycleHistoryData {
  branchStints: Array<{
    id: string;
    branchCode: string;
    branchName: string;
    role: string;
    isPrimary: boolean;
    status: string;
    effectiveFrom: string;
    effectiveTo?: string | null;
    assignedBy: string;
  }>;
  events: Array<{
    id: string;
    action: string;
    reason?: string | null;
    createdAt: string;
    actorName: string;
    actorCode?: string | null;
  }>;
}

interface TemporaryPermissionInfo {
  id: string;
  permissionType: string;
  isEnabled: boolean;
  enabledAt?: string | null;
  enabledBy?: { id: string; name: string; employeeCode?: string | null } | null;
  disabledAt?: string | null;
  disabledBy?: { id: string; name: string; employeeCode?: string | null } | null;
  reason?: string | null;
}

interface StaffUser {
  id: string;
  name: string;
  email: string | null;
  mobile: string;
  role: string;
  employeeCode: string | null;
  status: string;
  createdAt: string;
  assignedBranches: AssignedBranchInfo[];
  previousBranches?: AssignedBranchInfo[];
  temporaryPermissions?: TemporaryPermissionInfo[];
}


const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  SUPERVISOR: 'Supervisor',
  MANAGER: 'Branch Manager',
  PURCHASE_OPERATOR: 'Purchase Operator',
  BARCODE_OPERATOR: 'Barcode Operator',
  SALES_EXECUTIVE: 'Sales Executive',
  CASHIER: 'Cashier',
  PRODUCT_MANAGER: 'Product Manager',
  PRICE_MANAGER: 'Price Manager',
  VIEWER: 'Viewer',
  CUSTOMER: 'Customer',
};

const ROLE_BADGE_CLASSES: Record<string, string> = {
  SUPER_ADMIN: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ADMIN: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  SUPERVISOR: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
  MANAGER: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  PURCHASE_OPERATOR: 'bg-amber-500/15 text-amber-200 border-amber-500/30',
  BARCODE_OPERATOR: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  SALES_EXECUTIVE: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  CASHIER: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  PRODUCT_MANAGER: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  PRICE_MANAGER: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  VIEWER: 'bg-gray-500/15 text-gray-300 border-gray-500/30',
};

export default function Users() {
  const { token, user: currentUser } = useAuthStore();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const [users, setUsers] = useState<StaffUser[]>([]);
  const { branches, refreshBranches } = useSyncedBranches();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'ACTIVE' | 'INACTIVE'>('');

  // Employee Leave / Rejoin Lifecycle Modal (Super Admin only)
  const [statusModalUser, setStatusModalUser] = useState<StaffUser | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [restorePrevBranches, setRestorePrevBranches] = useState(true);
  const [rejoinBranchIds, setRejoinBranchIds] = useState<string[]>([]);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Employee Lifecycle Audit History Modal
  const [historyUser, setHistoryUser] = useState<StaffUser | null>(null);
  const [lifecycleData, setLifecycleData] = useState<LifecycleHistoryData | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Create / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState({
    name: '',
    mobile: '',
    password: '',
    role: 'SALES_EXECUTIVE',
    employee_code: '',
    branch_id: '',
    branch_ids: [] as string[],
    city: '',
    address: '',
    status: 'ACTIVE',
  });

  const allowedCreationRoles = useMemo(() => {
    const base = [
      'SUPERVISOR',
      'PURCHASE_OPERATOR',
      'BARCODE_OPERATOR',
      'SALES_EXECUTIVE',
      'CASHIER',
      'MANAGER',
      'PRODUCT_MANAGER',
      'PRICE_MANAGER',
      'CUSTOMER',
    ];
    return isSuperAdmin ? ['ADMIN', ...base] : base;
  }, [isSuperAdmin]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (roleFilter) params.set('role', roleFilter);
      if (branchFilter) params.set('branchId', branchFilter);
      if (statusFilter) params.set('status', statusFilter);

      const usersRes = await fetch(`${API_BASE}/admin/users?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!usersRes.ok) {
        const err = await usersRes.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to load staff users');
      }

      const usersData = await usersRes.json();
      setUsers(usersData.data || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [token, roleFilter, branchFilter, statusFilter]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      await Promise.resolve();
      if (active) await fetchAll();
    };
    void load();
    return () => {
      active = false;
    };
  }, [token, fetchAll]);

  const openCreateModal = () => {
    void refreshBranches();
    const defaultBranchId = branches[0]?.id || '';
    setEditingUser(null);
    setFormState({
      name: '',
      mobile: '',
      password: '',
      role: 'SALES_EXECUTIVE',
      employee_code: '',
      branch_id: defaultBranchId,
      branch_ids: defaultBranchId ? [defaultBranchId] : [],
      city: '',
      address: '',
      status: 'ACTIVE',
    });
    setIsModalOpen(true);
  };

  const openEditModal = useCallback((u: StaffUser) => {
    void refreshBranches();
    setEditingUser(u);
    const assignedIds = u.assignedBranches.map((b) => b.branchId);
    setFormState({
      name: u.name,
      mobile: formatIndianPhone(u.mobile),
      password: '',
      role: u.role,
      employee_code: u.employeeCode || '',
      branch_id: assignedIds[0] || branches[0]?.id || '',
      branch_ids: assignedIds,
      city: '',
      address: '',
      status: u.status,
    });
    setIsModalOpen(true);
  }, [branches, refreshBranches]);

  const isSingleBranchStaff = [
    'SALES_EXECUTIVE',
    'CASHIER',
    'PURCHASE_OPERATOR',
    'BARCODE_OPERATOR',
  ].includes(formState.role);
  const effectiveSingleBranchId =
    formState.branch_id || (!editingUser && isSingleBranchStaff ? branches[0]?.id || '' : '');
  const effectiveManagerBranchIds =
    formState.branch_ids.length > 0
      ? formState.branch_ids
      : !editingUser && formState.role === 'MANAGER' && branches[0]?.id
        ? [branches[0].id]
        : [];
  const toggleManagerBranch = (branchId: string) => {
    setFormState((prev) => {
      const base =
        prev.branch_ids.length > 0
          ? prev.branch_ids
          : !editingUser && formState.role === 'MANAGER' && branches[0]?.id
            ? [branches[0].id]
            : [];
      const exists = base.includes(branchId);
      const next = exists ? base.filter((id) => id !== branchId) : [...base, branchId];
      return { ...prev, branch_ids: next, branch_id: next[0] || '' };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIndianMobile(formState.mobile)) {
      alert(INDIAN_MOBILE_ERROR);
      return;
    }
    const normalizedMobile = normalizeIndianPhone(formState.mobile);
    setSaving(true);
    try {
      const isCustomer = formState.role === 'CUSTOMER';
      const isManager = formState.role === 'MANAGER';
      const isBranchStaff = [
        'MANAGER',
        'SUPERVISOR',
        'PURCHASE_OPERATOR',
        'BARCODE_OPERATOR',
        'SALES_EXECUTIVE',
        'CASHIER',
      ].includes(formState.role);

      if (editingUser) {
        const effectiveBranchIds =
          formState.branch_ids.length > 0
            ? formState.branch_ids
            : branches[0]?.id
              ? [branches[0].id]
              : [];
        const effectiveSingleBranchId =
          formState.branch_id || (isBranchStaff ? branches[0]?.id || '' : '');

        const payload: Record<string, unknown> = {
          name: formState.name,
          mobile: normalizedMobile,
          role: formState.role,
          employee_code: formState.employee_code || undefined,
          status: formState.status,
        };
        if (formState.password.trim()) {
          payload.password = formState.password.trim();
        }
        if (isManager) {
          payload.branch_ids = effectiveBranchIds;
        } else if (isBranchStaff || effectiveSingleBranchId) {
          payload.branch_id = effectiveSingleBranchId || undefined;
        }

        const res = await fetch(`${API_BASE}/admin/users/${editingUser.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to update user');
      } else {
        const payload: Record<string, unknown> = {
          name: formState.name,
          mobile: normalizedMobile,
          role: formState.role,
          status: formState.status,
        };
        if (!isCustomer) {
          payload.password = formState.password;
          if (formState.employee_code.trim()) payload.employee_code = formState.employee_code.trim();
        } else {
          if (formState.city.trim()) payload.city = formState.city.trim();
          if (formState.address.trim()) payload.address = formState.address.trim();
        }

        const effectiveManagerIds =
          formState.branch_ids.length > 0
            ? formState.branch_ids
            : branches[0]?.id
              ? [branches[0].id]
              : [];
        const effectiveSingleBranchId =
          formState.branch_id || (isBranchStaff ? branches[0]?.id || '' : '');

        if (isManager) {
          payload.branch_ids = effectiveManagerIds;
        } else if (effectiveSingleBranchId) {
          payload.branch_id = effectiveSingleBranchId;
        }

        const res = await fetch(`${API_BASE}/admin/users`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to create person');
        alert(data.message || 'Account created successfully');
      }

      setIsModalOpen(false);
      fetchAll();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const openStatusModal = useCallback(
    (u: StaffUser) => {
      void refreshBranches();
      setStatusModalUser(u);
      if (u.status === 'ACTIVE') {
        setStatusReason('Employee left organisation — account & rights stopped');
        setRestorePrevBranches(true);
        setRejoinBranchIds([]);
      } else {
        setStatusReason('Employee rejoined organisation — account reactivated');
        const prevIds = (u.previousBranches || []).map((b) => b.branchId);
        setRestorePrevBranches(prevIds.length > 0);
        setRejoinBranchIds(
          prevIds.length > 0 ? prevIds : branches[0]?.id ? [branches[0].id] : [],
        );
      }
    },
    [branches, refreshBranches],
  );

  const handleConfirmStatusTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalUser || !isSuperAdmin) return;
    const nextStatus = statusModalUser.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const isManagerTarget = statusModalUser.role === 'MANAGER';

    setUpdatingStatus(true);
    try {
      const payload: Record<string, unknown> = {
        status: nextStatus,
        reason: statusReason.trim() || undefined,
      };
      if (nextStatus === 'ACTIVE') {
        payload.restore_previous_branches = restorePrevBranches;
        if (!restorePrevBranches) {
          if (isManagerTarget) {
            payload.branch_ids = rejoinBranchIds;
          } else if (rejoinBranchIds[0]) {
            payload.branch_id = rejoinBranchIds[0];
          }
        }
      }

      const res = await fetch(`${API_BASE}/admin/users/${statusModalUser.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update employee status');
      alert(data.message || `Status updated to ${nextStatus}`);
      setStatusModalUser(null);
      await Promise.all([fetchAll(), refreshBranches()]);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const openHistoryModal = useCallback(
    async (u: StaffUser) => {
      setHistoryUser(u);
      setLifecycleData(null);
      setLoadingHistory(true);
      try {
        const res = await fetch(`${API_BASE}/admin/users/${u.id}/lifecycle-history`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to fetch history');
        setLifecycleData(data.data || null);
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Failed to fetch employee history');
        setHistoryUser(null);
      } finally {
        setLoadingHistory(false);
      }
    },
    [token],
  );

  const handleToggleSpecialDay = useCallback(
    async (u: StaffUser, nextEnabled: boolean) => {
      const defaultReason = nextEnabled
        ? 'Peak / festival special-day billing assistance'
        : 'End of special-day billing permission';
      const reason = prompt(
        `${nextEnabled ? 'Enable' : 'Disable'} Special-Day Billing for ${u.name}? Enter audit reason:`,
        defaultReason,
      );
      if (reason === null) return;
      try {
        const res = await fetch(`${API_BASE}/admin/users/${u.id}/special-permission`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            permission_type: 'SPECIAL_DAY_BILLING',
            is_enabled: nextEnabled,
            reason: reason.trim() || defaultReason,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to update Special-Day Billing');
        alert(data.message);
        fetchAll();
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Failed to update permission');
      }
    },
    [token, fetchAll],
  );

  const canManageRow = useCallback((rowRole: string) => {
    if (isSuperAdmin) return true;
    return rowRole !== 'SUPER_ADMIN' && rowRole !== 'ADMIN';
  }, [isSuperAdmin]);

  const columns = useMemo<ColumnDef<StaffUser, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Person',
        cell: ({ row }) => (
          <div>
            <p className="font-bold text-white">{row.original.name}</p>
            {row.original.email && <p className="text-xs text-gray-400">{row.original.email}</p>}
            <p className="text-xs text-yellow-400 font-mono mt-0.5">
              {row.original.employeeCode || 'STAFF'}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'mobile',
        header: 'Mobile',
        cell: ({ row }) => (
          <span className="text-gray-300 font-mono text-sm">
            {formatIndianPhone(row.original.mobile)}
          </span>
        ),
      },
      {
        accessorKey: 'role',
        header: 'Role',
        cell: ({ row }) => {
          const badgeClass =
            ROLE_BADGE_CLASSES[row.original.role] || 'bg-white/10 text-gray-300 border-white/20';
          return (
            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${badgeClass}`}>
              {ROLE_LABELS[row.original.role] || row.original.role}
            </span>
          );
        },
      },
      {
        id: 'branches',
        header: 'Assigned Branch(es)',
        cell: ({ row }) => {
          const list = row.original.assignedBranches;
          const prevList = row.original.previousBranches;
          if ((!list || list.length === 0) && row.original.status !== 'ACTIVE' && prevList && prevList.length > 0) {
            return (
              <div className="flex flex-wrap gap-1.5">
                {prevList.map((b) => (
                  <span
                    key={b.assignmentId}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/5 border border-red-500/20 text-xs text-gray-400"
                    title="Previous branch before leaving"
                  >
                    <MapPin className="w-3 h-3 text-gray-500" />
                    <span>Last: {b.code}</span>
                  </span>
                ))}
              </div>
            );
          }
          if (!list || list.length === 0) {
            return (
              <span className="text-xs text-gray-500 italic">
                {row.original.role === 'SUPER_ADMIN' || row.original.role === 'ADMIN'
                  ? 'All Network Branches'
                  : 'Unassigned'}
              </span>
            );
          }
          return (
            <div className="flex flex-wrap gap-1.5">
              {list.map((b) => (
                <span
                  key={b.assignmentId}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 border border-white/10 text-xs text-gray-200"
                >
                  <MapPin className="w-3 h-3 text-yellow-400" />
                  <span>{b.code}</span>
                  {b.isPrimary && <span className="text-[10px] text-emerald-400">(Primary)</span>}
                </span>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${row.original.status === 'ACTIVE'
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-red-500/10 text-red-400 border-red-500/20'
              }`}
          >
            {row.original.status === 'ACTIVE' ? 'ACTIVE' : 'STOPPED / LEFT'}
          </span>
        ),
      },
      {
        id: 'specialDayBilling',
        header: 'Special-Day Billing',
        cell: ({ row }) => {
          if (row.original.role !== 'SALES_EXECUTIVE') {
            return <span className="text-xs text-gray-600">—</span>;
          }
          const perm = row.original.temporaryPermissions?.find(
            (p) => p.permissionType === 'SPECIAL_DAY_BILLING',
          );
          const enabled = Boolean(perm?.isEnabled) && row.original.status === 'ACTIVE';
          const actorInfo = enabled ? perm?.enabledBy?.name : perm?.disabledBy?.name;
          const timeInfo = enabled ? perm?.enabledAt : perm?.disabledAt;
          return (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    enabled
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-white/5 text-gray-400 border-white/10'
                  }`}
                >
                  {enabled ? 'ON' : 'OFF'}
                </span>
                {isSuperAdmin && row.original.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void handleToggleSpecialDay(row.original, !enabled)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      enabled
                        ? 'bg-red-500/15 hover:bg-red-500/25 text-red-300'
                        : 'bg-yellow-500 hover:bg-yellow-400 text-black'
                    }`}
                  >
                    Turn {enabled ? 'OFF' : 'ON'}
                  </button>
                )}
              </div>
              {actorInfo && timeInfo && (
                <p className="text-[10px] text-gray-500">
                  {enabled ? 'ON' : 'OFF'} by {actorInfo} • {new Date(timeInfo).toLocaleString()}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => {
          const editable = canManageRow(row.original.role);
          const isSelf = row.original.id === currentUser?.id;
          const isActive = row.original.status === 'ACTIVE';
          return (
            <div className="flex items-center gap-1.5">
              {editable ? (
                <button
                  onClick={() => openEditModal(row.original)}
                  className="p-2 text-gray-400 hover:text-white hover:bg-white/5 rounded-lg transition"
                  title="Edit User & Branch"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              ) : (
                <span className="text-xs text-gray-500 flex items-center gap-1 mr-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-400" /> Super Admin
                </span>
              )}

              {isSuperAdmin && !isSelf && (
                <button
                  type="button"
                  onClick={() => openStatusModal(row.original)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    isActive
                      ? 'bg-red-500/10 text-red-400 border-red-500/25 hover:bg-red-500/20'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                  }`}
                  title={
                    isActive
                      ? 'Super Admin Only: Stop Leaving Employee & Revoke Rights'
                      : 'Super Admin Only: Re-Activate Returning Employee'
                  }
                >
                  {isActive ? <Power className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                  <span>{isActive ? 'Stop' : 'Rejoin'}</span>
                </button>
              )}

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => void openHistoryModal(row.original)}
                  className="p-2 text-gray-400 hover:text-yellow-400 hover:bg-white/5 rounded-lg transition"
                  title="View Employment & Leave/Rejoin History"
                >
                  <History className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [
      canManageRow,
      openEditModal,
      openStatusModal,
      openHistoryModal,
      isSuperAdmin,
      handleToggleSpecialDay,
      currentUser?.id,
    ],
  );

  const isStaffCreation = formState.role !== 'CUSTOMER';
  const isManagerRole = formState.role === 'MANAGER';
  const isBranchRequired = [
    'MANAGER',
    'SUPERVISOR',
    'PURCHASE_OPERATOR',
    'BARCODE_OPERATOR',
    'SALES_EXECUTIVE',
    'CASHIER',
  ].includes(formState.role);

  return (
    <div className="max-w-7xl mx-auto pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-white mb-1 tracking-tight">Users & Staff Access</h2>
          <p className="text-gray-400 text-sm">
            Create Admins (Super Admin only), Managers, Sales Executives, Cashiers, and Customers with branch selection.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center space-x-2 px-4 py-2.5 bg-yellow-500 text-black font-bold rounded-xl hover:bg-yellow-400 transition text-sm shadow-lg shadow-yellow-500/20"
        >
          <UserPlus className="w-4 h-4" />
          <span>Create Person / Staff</span>
        </button>
      </div>

      <SummaryCards
        cards={[
          { label: 'Total Staff Accounts', value: users.length, color: 'text-yellow-400' },
          {
            label: 'Active Working Staff',
            value: users.filter((u) => u.status === 'ACTIVE').length,
            color: 'text-emerald-400',
          },
          {
            label: 'Left / Stopped (Inactive)',
            value: users.filter((u) => u.status !== 'ACTIVE').length,
            color: 'text-red-400',
          },
          {
            label: 'Sales & Cashiers',
            value: users.filter((u) => u.role === 'SALES_EXECUTIVE' || u.role === 'CASHIER').length,
            color: 'text-indigo-400',
          },
        ]}
      />

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="bg-[#141414] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-gray-200 outline-none focus:border-yellow-500"
        >
          <option value="">All Roles</option>
          <option value="SUPER_ADMIN">Super Admin</option>
          <option value="ADMIN">Admin</option>
          <option value="SUPERVISOR">Supervisor</option>
          <option value="MANAGER">Manager</option>
          <option value="PURCHASE_OPERATOR">Purchase Operator</option>
          <option value="BARCODE_OPERATOR">Barcode Operator</option>
          <option value="SALES_EXECUTIVE">Sales Executive</option>
          <option value="CASHIER">Cashier</option>
          <option value="PRODUCT_MANAGER">Product Manager</option>
          <option value="PRICE_MANAGER">Price Manager</option>
        </select>

        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="bg-[#141414] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-gray-200 outline-none focus:border-yellow-500"
        >
          <option value="">All Branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as '' | 'ACTIVE' | 'INACTIVE')}
          className="bg-[#141414] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-gray-200 outline-none focus:border-yellow-500"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active Staff</option>
          <option value="INACTIVE">Left / Stopped (Inactive)</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl mb-6 flex items-center gap-3 text-red-400">
          <AlertCircle className="w-5 h-5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-yellow-500 animate-spin" />
        </div>
      ) : (
        <DataTable data={users} columns={columns} tableName="Staff_Users" />
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#141414] border border-white/10 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
            <div className="flex justify-between items-center p-6 border-b border-white/5 bg-[#1a1a1a]">
              <div>
                <h3 className="text-xl font-bold text-white">
                  {editingUser ? `Edit ${editingUser.name}` : 'Create New Person / Staff'}
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  {isSuperAdmin
                    ? 'Super Admin access: you can create Admins, Managers, Sales, Cashiers, and Customers.'
                    : 'Admin access: you can create Managers, Sales Executives, Cashiers, and Customers.'}
                </p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-white text-2xl">
                &times;
              </button>
            </div>

            <form onSubmit={handleSave} autoComplete="off" className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Role *</label>
                  <select
                    value={formState.role}
                    onChange={(e) => setFormState({ ...formState, role: e.target.value })}
                    className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-yellow-500 outline-none"
                  >
                    {(editingUser
                      ? allowedCreationRoles.filter((r) => r !== 'CUSTOMER')
                      : allowedCreationRoles
                    ).map((roleOption) => (
                      <option key={roleOption} value={roleOption}>
                        {ROLE_LABELS[roleOption] || roleOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    placeholder="e.g. Rajesh Sharma"
                    className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-yellow-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={formState.mobile}
                    onChange={(e) => setFormState({ ...formState, mobile: e.target.value })}
                    placeholder="+91 98980 45120"
                    className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-yellow-500 outline-none"
                  />
                </div>

                {isStaffCreation && (
                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">
                      {editingUser ? 'New Password (Optional)' : 'Password * (min 6 chars)'}
                    </label>
                    <PasswordInput
                      autoComplete="new-password"
                      required={!editingUser}
                      minLength={6}
                      value={formState.password}
                      onChange={(e) => setFormState({ ...formState, password: e.target.value })}
                      placeholder={editingUser ? 'Leave blank to keep existing' : 'Min 6 characters'}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-yellow-500 outline-none"
                    />
                  </div>
                )}

                {isStaffCreation && (
                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">
                      Employee Code (Auto if blank)
                    </label>
                    <input
                      type="text"
                      value={formState.employee_code}
                      onChange={(e) => setFormState({ ...formState, employee_code: e.target.value.toUpperCase() })}
                      placeholder="e.g. EMP-SE-002"
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white font-mono uppercase focus:border-yellow-500 outline-none"
                    />
                  </div>
                )}

                {!isStaffCreation && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">City</label>
                      <input
                        type="text"
                        value={formState.city}
                        onChange={(e) => setFormState({ ...formState, city: e.target.value })}
                        placeholder="Vadodara"
                        className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-yellow-500 outline-none"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Address</label>
                      <input
                        type="text"
                        value={formState.address}
                        onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                        placeholder="Customer address"
                        className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-yellow-500 outline-none"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Branch Selection */}
              <div className="bg-[#0a0a0a] border border-white/10 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Building2 className="w-4 h-4 text-yellow-400" />
                  <span className="text-xs font-bold text-gray-300 uppercase">
                    {isManagerRole
                      ? 'Assign Showroom Branch(es) * (Multi-branch supported)'
                      : isBranchRequired
                        ? 'Select Primary Showroom Branch *'
                        : !isStaffCreation
                          ? 'Preferred Showroom Branch (Optional)'
                          : 'Optional Branch Scope'}
                  </span>
                </div>

                {isManagerRole ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {branches.map((b) => {
                      const checked = effectiveManagerBranchIds.includes(b.id);
                      return (
                        <label
                          key={b.id}
                          className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer text-sm ${checked
                              ? 'bg-yellow-500/10 border-yellow-500/40 text-white'
                              : 'bg-[#141414] border-white/10 text-gray-400'
                            }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleManagerBranch(b.id)}
                            className="accent-yellow-500"
                          />
                          <span>
                            {b.name} <span className="text-xs text-yellow-400">({b.code})</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <select
                    required={isSingleBranchStaff}
                    value={effectiveSingleBranchId}
                    onChange={(e) => setFormState({ ...formState, branch_id: e.target.value })}
                    className="w-full bg-[#141414] border border-white/10 rounded-lg px-4 py-2.5 text-white focus:border-yellow-500 outline-none"
                  >
                    {!isSingleBranchStaff && <option value="">All Branches / Not Locked</option>}
                    {isSingleBranchStaff && branches.length === 0 && (
                      <option value="">No active branches found — create one in Branches</option>
                    )}
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code}){b.city ? ` - ${b.city}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 text-gray-400 hover:text-white transition font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-yellow-500 text-black font-bold rounded-lg hover:bg-yellow-400 transition"
                >
                  {saving ? 'Saving...' : editingUser ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Leave / Stop & Rejoin Lifecycle Modal (Super Admin Only) */}
      {statusModalUser && isSuperAdmin && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lifecycle-status-modal-title"
        >
          <div className="bg-[#16161d] border border-white/10 rounded-xl w-full max-w-lg p-6 shadow-2xl">
            {(() => {
              const isStopping = statusModalUser.status === 'ACTIVE';
              const isManagerTarget = statusModalUser.role === 'MANAGER';
              const needsBranchForRejoin = [
                'MANAGER',
                'SUPERVISOR',
                'PURCHASE_OPERATOR',
                'BARCODE_OPERATOR',
                'SALES_EXECUTIVE',
                'CASHIER',
              ].includes(statusModalUser.role);
              const prevBranches = statusModalUser.previousBranches || [];
              const missingBranchSelection =
                !isStopping &&
                needsBranchForRejoin &&
                !restorePrevBranches &&
                rejoinBranchIds.length === 0;

              return (
                <form onSubmit={handleConfirmStatusTransition} className="space-y-4">
                  <div className="flex items-start justify-between border-b border-white/10 pb-3">
                    <div>
                      <h2
                        id="lifecycle-status-modal-title"
                        className="text-[20px] font-bold text-white flex items-center gap-2"
                      >
                        {isStopping ? (
                          <>
                            <Power className="w-5 h-5 text-red-400" />
                            <span>Stop Employee &amp; Rights</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-5 h-5 text-emerald-400" />
                            <span>Reactivate Employee (Rejoin)</span>
                          </>
                        )}
                      </h2>
                      <p className="text-sm text-gray-400 mt-1">
                        {statusModalUser.name}{' '}
                        {statusModalUser.employeeCode ? `(${statusModalUser.employeeCode})` : ''} •{' '}
                        {ROLE_LABELS[statusModalUser.role] || statusModalUser.role}
                      </p>
                    </div>
                  </div>

                  {isStopping ? (
                    <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-200 space-y-1.5">
                      <p className="font-semibold text-red-300">
                        Stopping this employee takes effect immediately:
                      </p>
                      <ul className="list-disc pl-5 space-y-1 text-red-200/90">
                        <li>Login is blocked and active CMS/Mobile sessions expire on next check.</li>
                        <li>Temporary special permissions (e.g., Special-Day Billing) are turned OFF.</li>
                        <li>
                          Active branch assignments close cleanly while keeping stint history for
                          rejoin.
                        </li>
                      </ul>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-200 space-y-1.5">
                      <p className="font-semibold text-emerald-300">
                        Reactivating restores portal &amp; mobile access:
                      </p>
                      <ul className="list-disc pl-5 space-y-1 text-emerald-200/90">
                        <li>Employee can sign in again with existing credentials or new password via Edit.</li>
                        <li>Temporary special permissions remain OFF until Super Admin turns them ON.</li>
                      </ul>
                    </div>
                  )}

                  {!isStopping && (needsBranchForRejoin || prevBranches.length > 0) && (
                    <div className="space-y-2.5 p-3.5 rounded-lg bg-white/[0.03] border border-white/10">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-gray-200 flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-yellow-400" />
                          Showroom Branch on Rejoin
                        </span>
                      </div>

                      {prevBranches.length > 0 && (
                        <label className="flex items-start gap-2.5 text-sm text-gray-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={restorePrevBranches}
                            onChange={(e) => setRestorePrevBranches(e.target.checked)}
                            className="mt-0.5 rounded border-white/20 bg-white/5 text-yellow-500 focus:ring-yellow-500"
                          />
                          <div>
                            <span className="font-medium text-white">
                              Restore previous showroom branch(es)
                            </span>
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {prevBranches.map((b) => (
                                <span
                                  key={b.branchId}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-yellow-500/10 border border-yellow-500/30 text-xs text-yellow-300"
                                >
                                  <MapPin className="w-3 h-3" />
                                  {b.code} — {b.name}
                                  {b.isPrimary ? ' (Primary)' : ''}
                                </span>
                              ))}
                            </div>
                          </div>
                        </label>
                      )}

                      {(!restorePrevBranches || prevBranches.length === 0) && (
                        <div className="pt-1">
                          {isManagerTarget ? (
                            <div className="space-y-1.5">
                              <span className="block text-xs text-gray-400">
                                Select showroom branch(es) for returning Manager:
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                                {branches.map((branch) => {
                                  const checked = rejoinBranchIds.includes(branch.id);
                                  return (
                                    <label
                                      key={branch.id}
                                      className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#0d0d12] border border-white/10 text-sm text-gray-200 cursor-pointer hover:border-yellow-500/40"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          setRejoinBranchIds((prev) =>
                                            prev.includes(branch.id)
                                              ? prev.filter((id) => id !== branch.id)
                                              : [...prev, branch.id],
                                          )
                                        }
                                        className="rounded border-white/20 bg-white/5 text-yellow-500 focus:ring-yellow-500"
                                      />
                                      <span className="truncate">
                                        {branch.code} — {branch.name}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <label
                                htmlFor="rejoin-branch-select"
                                className="block text-xs text-gray-400 mb-1"
                              >
                                Assign Showroom Branch on Rejoin
                              </label>
                              <select
                                id="rejoin-branch-select"
                                value={rejoinBranchIds[0] || ''}
                                onChange={(e) =>
                                  setRejoinBranchIds(e.target.value ? [e.target.value] : [])
                                }
                                className="w-full h-10 px-3 rounded-lg bg-[#0d0d12] border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-yellow-500/50"
                              >
                                <option value="">-- Select Showroom Branch --</option>
                                {branches.map((branch) => (
                                  <option key={branch.id} value={branch.id}>
                                    {branch.code} — {branch.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="lifecycle-reason"
                      className="block text-sm font-medium text-gray-300 mb-1"
                    >
                      Reason / Audit Note
                    </label>
                    <input
                      id="lifecycle-reason"
                      type="text"
                      required
                      value={statusReason}
                      onChange={(e) => setStatusReason(e.target.value)}
                      placeholder={
                        isStopping
                          ? 'e.g., Resigned / left organisation'
                          : 'e.g., Rejoined after 1 month'
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#0d0d12] border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-yellow-500/50"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => setStatusModalUser(null)}
                      disabled={updatingStatus}
                      className="px-4 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-white hover:bg-white/5 transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={updatingStatus || !statusReason.trim() || missingBranchSelection}
                      className={`px-5 py-2 rounded-lg text-sm font-bold transition disabled:opacity-50 ${
                        isStopping
                          ? 'bg-red-500 text-white hover:bg-red-400'
                          : 'bg-emerald-500 text-black hover:bg-emerald-400'
                      }`}
                    >
                      {updatingStatus
                        ? 'Updating...'
                        : isStopping
                          ? 'Stop Employee & Rights'
                          : 'Reactivate & Rejoin'}
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* Employee Employment & Lifecycle Audit History Modal */}
      {historyUser && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lifecycle-history-modal-title"
        >
          <div className="bg-[#16161d] border border-white/10 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <h2
                  id="lifecycle-history-modal-title"
                  className="text-[20px] font-bold text-white flex items-center gap-2"
                >
                  <History className="w-5 h-5 text-yellow-400" />
                  <span>Employment &amp; Lifecycle History</span>
                </h2>
                <p className="text-sm text-gray-400 mt-1">
                  {historyUser.name}{' '}
                  {historyUser.employeeCode ? `(${historyUser.employeeCode})` : ''} •{' '}
                  {ROLE_LABELS[historyUser.role] || historyUser.role}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryUser(null)}
                className="px-3 py-1.5 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-white/10 transition"
              >
                Close
              </button>
            </div>

            <div className="overflow-y-auto space-y-5 pr-1">
              {loadingHistory ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-gray-400">
                  <Loader2 className="w-6 h-6 animate-spin text-yellow-500" />
                  <span className="text-sm">Loading lifecycle history...</span>
                </div>
              ) : !lifecycleData ? (
                <div className="py-8 text-center text-sm text-gray-400">
                  No lifecycle details available.
                </div>
              ) : (
                <>
                  <section aria-labelledby="branch-stints-heading" className="space-y-2.5">
                    <h3
                      id="branch-stints-heading"
                      className="text-sm font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5"
                    >
                      <Building2 className="w-4 h-4 text-yellow-400" />
                      Showroom Branch Stints ({lifecycleData.branchStints.length})
                    </h3>
                    {lifecycleData.branchStints.length === 0 ? (
                      <p className="text-sm text-gray-500 bg-white/[0.02] border border-white/5 rounded-lg p-3">
                        No branch-specific stints recorded (all-network / central role).
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {lifecycleData.branchStints.map((stint) => (
                          <div
                            key={stint.id}
                            className="p-3 rounded-lg bg-[#0d0d12] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-sm"
                          >
                            <div>
                              <div className="font-medium text-white flex items-center gap-2">
                                <span>
                                  {stint.branchCode} — {stint.branchName}
                                </span>
                                {stint.isPrimary && (
                                  <span className="text-xs px-1.5 py-0.5 rounded bg-yellow-500/15 text-yellow-300 border border-yellow-500/30">
                                    Primary
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-gray-400 mt-1">
                                Role: {ROLE_LABELS[stint.role] || stint.role} • Assigned by:{' '}
                                {stint.assignedBy}
                              </div>
                              <div className="text-xs text-gray-400 mt-0.5">
                                {new Date(stint.effectiveFrom).toLocaleString('en-IN')} →{' '}
                                {stint.effectiveTo
                                  ? new Date(stint.effectiveTo).toLocaleString('en-IN')
                                  : 'Present'}
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                stint.status === 'ACTIVE'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : 'bg-gray-500/15 text-gray-300 border-gray-500/30'
                              }`}
                            >
                              {stint.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section aria-labelledby="audit-events-heading" className="space-y-2.5">
                    <h3
                      id="audit-events-heading"
                      className="text-sm font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5"
                    >
                      <AlertCircle className="w-4 h-4 text-yellow-400" />
                      Stop &amp; Rejoin Audit Events ({lifecycleData.events.length})
                    </h3>
                    {lifecycleData.events.length === 0 ? (
                      <p className="text-sm text-gray-500 bg-white/[0.02] border border-white/5 rounded-lg p-3">
                        No stop or rejoin events recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {lifecycleData.events.map((ev) => {
                          const isStopEvent = ev.action === 'EMPLOYEE_OFFBOARDED_STOPPED';
                          const isRejoinEvent = ev.action === 'EMPLOYEE_REJOINED_ACTIVATED';
                          return (
                            <div
                              key={ev.id}
                              className="p-3 rounded-lg bg-[#0d0d12] border border-white/10 text-sm space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded text-xs font-semibold border ${
                                    isStopEvent
                                      ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                      : isRejoinEvent
                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                        : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                  }`}
                                >
                                  {ev.action}
                                </span>
                                <span className="text-xs text-gray-400">
                                  {new Date(ev.createdAt).toLocaleString('en-IN')}
                                </span>
                              </div>
                              {ev.reason && (
                                <p className="text-gray-200">{ev.reason}</p>
                              )}
                              <p className="text-xs text-gray-400">
                                Action by: {ev.actorName}
                                {ev.actorCode ? ` (${ev.actorCode})` : ''}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
