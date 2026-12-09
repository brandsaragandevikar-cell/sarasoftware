import { useCallback, useEffect, useState } from 'react';
import { Building2, Layers, Plus, Store, Truck, Loader2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { apiRequest } from '../utils/api';

interface Supplier {
  id: string;
  code: string;
  name: string;
  contact_person?: string;
  phone?: string;
  gstin?: string;
  city?: string;
  status: string;
}

interface Department {
  id: string;
  code: string;
  name: string;
  type: string;
  status: string;
  branch: { id: string; code: string; name: string };
}

interface SellingCounter {
  id: string;
  code: string;
  name: string;
  status: string;
  branch: { id: string; code: string; name: string };
}

export default function Masters() {
  const { token, user } = useAuthStore();
  const perms = getRolePermissionSpec(user?.role);
  const { branches } = useSyncedBranches();

  const [activeTab, setActiveTab] = useState<'SUPPLIERS' | 'COUNTERS' | 'DEPARTMENTS'>(
    perms.canEditBranches ? 'SUPPLIERS' : 'SUPPLIERS',
  );
  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [counters, setCounters] = useState<SellingCounter[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  // Supplier form
  const [supForm, setSupForm] = useState({
    code: '',
    name: '',
    contact_person: '',
    phone: '',
    gstin: '',
    city: '',
  });
  // Counter form
  const [ctrForm, setCtrForm] = useState({ branch_id: '', code: '', name: '' });
  // Department form
  const [deptForm, setDeptForm] = useState({
    branch_id: '',
    code: '',
    name: '',
    type: 'PURCHASE',
  });
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [supRes, ctrRes, deptRes] = await Promise.all([
        apiRequest<{ data: Supplier[] }>('/masters/suppliers', token).catch(() => ({ data: [] })),
        apiRequest<{ data: SellingCounter[] }>('/masters/counters', token).catch(() => ({ data: [] })),
        apiRequest<{ data: Department[] }>('/masters/departments', token).catch(() => ({ data: [] })),
      ]);
      setSuppliers(supRes.data || []);
      setCounters(ctrRes.data || []);
      setDepartments(deptRes.data || []);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const effectiveBranchForCounter = ctrForm.branch_id || branches[0]?.id || '';
  const effectiveBranchForDept = deptForm.branch_id || branches[0]?.id || '';

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/masters/suppliers', token, {
        method: 'POST',
        body: JSON.stringify(supForm),
      });
      setSupForm({ code: '', name: '', contact_person: '', phone: '', gstin: '', city: '' });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create supplier');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/masters/counters', token, {
        method: 'POST',
        body: JSON.stringify({ ...ctrForm, branch_id: effectiveBranchForCounter }),
      });
      setCtrForm({ branch_id: effectiveBranchForCounter, code: '', name: '' });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create counter');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/masters/departments', token, {
        method: 'POST',
        body: JSON.stringify({ ...deptForm, branch_id: effectiveBranchForDept }),
      });
      setDeptForm({ branch_id: effectiveBranchForDept, code: '', name: '', type: 'PURCHASE' });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create department');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto pb-8 space-y-6">
      <div>
        <h2 className="text-[20px] font-semibold text-heading tracking-tight">
          Suppliers, Counters & Departments
        </h2>
        <p className="text-sm text-ink-400 mt-1">
          Configure jewellery suppliers, MAIN Purchase/Barcode departments, and branch Selling Counters.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('SUPPLIERS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition ${
            activeTab === 'SUPPLIERS'
              ? 'bg-gold-500 text-on-accent border-gold-500'
              : 'bg-surface text-ink-300 border-fg/10 hover:border-fg/25'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Suppliers ({suppliers.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('COUNTERS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition ${
            activeTab === 'COUNTERS'
              ? 'bg-gold-500 text-on-accent border-gold-500'
              : 'bg-surface text-ink-300 border-fg/10 hover:border-fg/25'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>Selling Counters ({counters.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('DEPARTMENTS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition ${
            activeTab === 'DEPARTMENTS'
              ? 'bg-gold-500 text-on-accent border-gold-500'
              : 'bg-surface text-ink-300 border-fg/10 hover:border-fg/25'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Departments ({departments.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-gold-500 animate-spin" />
        </div>
      ) : activeTab === 'SUPPLIERS' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateSupplier}
            className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4 h-fit"
          >
            <h3 className="text-sm font-bold uppercase text-gold-400 flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add Supplier
            </h3>
            <input
              type="text"
              required
              placeholder="Supplier Code (e.g. SUP-003)"
              value={supForm.code}
              onChange={(e) => setSupForm({ ...supForm, code: e.target.value.toUpperCase() })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
            />
            <input
              type="text"
              required
              placeholder="Supplier Legal Name"
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
            />
            <input
              type="text"
              placeholder="Contact Person"
              value={supForm.contact_person}
              onChange={(e) => setSupForm({ ...supForm, contact_person: e.target.value })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Phone"
                value={supForm.phone}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              />
              <input
                type="text"
                placeholder="City"
                value={supForm.city}
                onChange={(e) => setSupForm({ ...supForm, city: e.target.value })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              />
            </div>
            <input
              type="text"
              placeholder="GSTIN (Optional)"
              value={supForm.gstin}
              onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value.toUpperCase() })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
            >
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </form>

          <div className="lg:col-span-2 bg-surface border border-fg/10 rounded-2xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2 text-xs uppercase text-ink-400">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Contact / City</th>
                  <th className="px-4 py-3">GSTIN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-fg/5">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-fg/[0.02]">
                    <td className="px-4 py-3 font-mono font-bold text-gold-400">{s.code}</td>
                    <td className="px-4 py-3 text-heading font-medium">{s.name}</td>
                    <td className="px-4 py-3 text-ink-400">
                      {s.contact_person || '-'} • {s.phone || '-'} {s.city ? `(${s.city})` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-300">{s.gstin || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'COUNTERS' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {perms.canEditBranches && (
            <form
              onSubmit={handleCreateCounter}
              className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4 h-fit"
            >
              <h3 className="text-sm font-bold uppercase text-gold-400 flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add Selling Counter
              </h3>
              <select
                required
                value={effectiveBranchForCounter}
                onChange={(e) => setCtrForm({ ...ctrForm, branch_id: e.target.value })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Counter Code (e.g. CTR-03)"
                value={ctrForm.code}
                onChange={(e) => setCtrForm({ ...ctrForm, code: e.target.value.toUpperCase() })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              />
              <input
                type="text"
                required
                placeholder="Counter Name (e.g. Diamond Counter)"
                value={ctrForm.name}
                onChange={(e) => setCtrForm({ ...ctrForm, name: e.target.value })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
              >
                {saving ? 'Saving...' : 'Create Selling Counter'}
              </button>
            </form>
          )}

          <div className={`${perms.canEditBranches ? 'lg:col-span-2' : 'lg:col-span-3'} bg-surface border border-fg/10 rounded-2xl overflow-hidden`}>
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2 text-xs uppercase text-ink-400">
                <tr>
                  <th className="px-4 py-3">Branch Unit</th>
                  <th className="px-4 py-3">Counter Code</th>
                  <th className="px-4 py-3">Counter Name</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-fg/5">
                {counters.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 text-ink-300 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-gold-400" />
                      {c.branch.name} ({c.branch.code})
                    </td>
                    <td className="px-4 py-3 font-mono text-gold-400 font-bold">{c.code}</td>
                    <td className="px-4 py-3 text-heading">{c.name}</td>
                    <td className="px-4 py-3 text-success-400 text-xs font-bold">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {perms.canEditBranches && (
            <form
              onSubmit={handleCreateDept}
              className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4 h-fit"
            >
              <h3 className="text-sm font-bold uppercase text-gold-400 flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add Department
              </h3>
              <select
                required
                value={effectiveBranchForDept}
                onChange={(e) => setDeptForm({ ...deptForm, branch_id: e.target.value })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
              <select
                value={deptForm.type}
                onChange={(e) => setDeptForm({ ...deptForm, type: e.target.value })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              >
                <option value="PURCHASE">PURCHASE</option>
                <option value="BARCODE">BARCODE</option>
                <option value="SELLING_COUNTER">SELLING_COUNTER</option>
                <option value="BILLING">BILLING</option>
                <option value="AUDIT">AUDIT</option>
              </select>
              <input
                type="text"
                required
                placeholder="Department Code"
                value={deptForm.code}
                onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              />
              <input
                type="text"
                required
                placeholder="Department Name"
                value={deptForm.name}
                onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
              >
                {saving ? 'Saving...' : 'Create Department'}
              </button>
            </form>
          )}

          <div className={`${perms.canEditBranches ? 'lg:col-span-2' : 'lg:col-span-3'} bg-surface border border-fg/10 rounded-2xl overflow-hidden`}>
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2 text-xs uppercase text-ink-400">
                <tr>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-fg/5">
                {departments.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 text-ink-300">
                      {d.branch.name} ({d.branch.code})
                    </td>
                    <td className="px-4 py-3 font-mono text-gold-400 font-bold">{d.code}</td>
                    <td className="px-4 py-3 text-heading">{d.name}</td>
                    <td className="px-4 py-3 text-xs text-info-300 font-semibold">{d.type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
