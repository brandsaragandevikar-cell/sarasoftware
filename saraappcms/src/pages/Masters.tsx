import { useCallback, useEffect, useState } from 'react';
import { Building2, Layers, Plus, Store, Truck, Loader2 } from 'lucide-react';
import { SelectField, TextField } from '../components/form/fields';
import { useZodForm } from '../components/form/useZodForm';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { apiRequest } from '../utils/api';
import { counterSchema, departmentSchema, supplierSchema } from '../utils/formSchemas';
import { notify } from '../utils/notify';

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

const NO_SUPPLIER = { code: '', name: '', contact_person: '', phone: '', gstin: '', city: '' };
/** Written in capitals; the example in the empty box stays as it is */
const CAPITALS = 'uppercase placeholder:normal-case';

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

  // The forms live here and not in the tabs, so another tab keeps what was typed
  const supplierForm = useZodForm(supplierSchema, NO_SUPPLIER);
  const counterForm = useZodForm(counterSchema, { branch_id: '', code: '', name: '' });
  const deptForm = useZodForm(departmentSchema, { branch_id: '', type: 'PURCHASE', code: '', name: '' });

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

  // The first branch is chosen until the person chooses another, and again when the chosen one is no longer in the list
  useEffect(() => {
    if (branches.length === 0) return;
    const inList = (id: string) => branches.some((b) => b.id === id);
    if (!inList(counterForm.getValues('branch_id'))) counterForm.setValue('branch_id', branches[0].id);
    if (!inList(deptForm.getValues('branch_id'))) deptForm.setValue('branch_id', branches[0].id);
  }, [branches, counterForm, deptForm]);

  const createSupplier = supplierForm.handleSubmit(async (values) => {
    try {
      await apiRequest('/masters/suppliers', token, { method: 'POST', body: JSON.stringify(values) });
      supplierForm.reset(NO_SUPPLIER);
      await loadAll();
    } catch (err) {
      notify.error(err, 'Failed to create supplier');
    }
  });

  const createCounter = counterForm.handleSubmit(async (values) => {
    try {
      await apiRequest('/masters/counters', token, { method: 'POST', body: JSON.stringify(values) });
      counterForm.reset({ branch_id: values.branch_id, code: '', name: '' });
      await loadAll();
    } catch (err) {
      notify.error(err, 'Failed to create counter');
    }
  });

  const createDept = deptForm.handleSubmit(async (values) => {
    try {
      await apiRequest('/masters/departments', token, { method: 'POST', body: JSON.stringify(values) });
      deptForm.reset({ branch_id: values.branch_id, type: 'PURCHASE', code: '', name: '' });
      await loadAll();
    } catch (err) {
      notify.error(err, 'Failed to create department');
    }
  });

  return (
    <div className="pb-8 space-y-6">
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
            noValidate
            onSubmit={createSupplier}
            className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4 h-fit"
          >
            <h3 className="text-sm font-bold uppercase text-gold-400 flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add Supplier
            </h3>
            <TextField label="Supplier Code" required placeholder="e.g. SUP-003" className={CAPITALS} error={supplierForm.formState.errors.code?.message} {...supplierForm.register('code')} />
            <TextField label="Supplier Legal Name" required error={supplierForm.formState.errors.name?.message} {...supplierForm.register('name')} />
            <TextField label="Contact Person" {...supplierForm.register('contact_person')} />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Phone" {...supplierForm.register('phone')} />
              <TextField label="City" {...supplierForm.register('city')} />
            </div>
            <TextField label="GSTIN (Optional)" className={`font-mono ${CAPITALS}`} {...supplierForm.register('gstin')} />
            <button
              type="submit"
              disabled={supplierForm.formState.isSubmitting}
              className="w-full py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
            >
              {supplierForm.formState.isSubmitting ? 'Saving...' : 'Save Supplier'}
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
              noValidate
              onSubmit={createCounter}
              className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4 h-fit"
            >
              <h3 className="text-sm font-bold uppercase text-gold-400 flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add Selling Counter
              </h3>
              <SelectField label="Branch" required error={counterForm.formState.errors.branch_id?.message} {...counterForm.register('branch_id')}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </SelectField>
              <TextField label="Counter Code" required placeholder="e.g. CTR-03" className={CAPITALS} error={counterForm.formState.errors.code?.message} {...counterForm.register('code')} />
              <TextField label="Counter Name" required placeholder="e.g. Diamond Counter" error={counterForm.formState.errors.name?.message} {...counterForm.register('name')} />
              <button
                type="submit"
                disabled={counterForm.formState.isSubmitting}
                className="w-full py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
              >
                {counterForm.formState.isSubmitting ? 'Saving...' : 'Create Selling Counter'}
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
              noValidate
              onSubmit={createDept}
              className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4 h-fit"
            >
              <h3 className="text-sm font-bold uppercase text-gold-400 flex items-center gap-2">
                <Plus className="w-4 h-4" /> Add Department
              </h3>
              <SelectField label="Branch" required error={deptForm.formState.errors.branch_id?.message} {...deptForm.register('branch_id')}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </SelectField>
              <SelectField label="Type" {...deptForm.register('type')}>
                <option value="PURCHASE">PURCHASE</option>
                <option value="BARCODE">BARCODE</option>
                <option value="SELLING_COUNTER">SELLING_COUNTER</option>
                <option value="BILLING">BILLING</option>
                <option value="AUDIT">AUDIT</option>
              </SelectField>
              <TextField label="Department Code" required className={CAPITALS} error={deptForm.formState.errors.code?.message} {...deptForm.register('code')} />
              <TextField label="Department Name" required error={deptForm.formState.errors.name?.message} {...deptForm.register('name')} />
              <button
                type="submit"
                disabled={deptForm.formState.isSubmitting}
                className="w-full py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
              >
                {deptForm.formState.isSubmitting ? 'Saving...' : 'Create Department'}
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
