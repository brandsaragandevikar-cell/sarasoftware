import { useCallback, useEffect, useState } from 'react';
import {
  FileDigit,
  Loader2,
  Save,
  Settings as SettingsIcon,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { canViewSettingsRoleMatrix } from '../config/role-visibility-matrix';
import { RolePermissionMatrixModal } from '../components/role-permission-matrix-modal';
import { apiRequest } from '../utils/api';
import { PurityInput } from '../components/PurityInput';
import { SILVER_PURITY_OPTIONS, purityForMaterial, purityLabel } from '../utils/liveRates';

interface BillingConfigRow {
  id: string;
  branch_id: string | null;
  default_gst_rate: number;
  rounding_mode: string;
  default_making_charge_pct: number;
  cashier_max_discount_pct: number;
  allow_manual_rate_override: boolean;
  require_customer_phone: boolean;
  require_supervisor_for_reversal: boolean;
  reversal_window_days: number;
  whatsapp_enabled: boolean;
}

interface DocumentSeriesRow {
  id: string;
  branch_id: string | null;
  doc_type: string;
  prefix: string;
  fiscal_year: string;
  next_seq: number;
  padding: number;
  branch?: { code: string; name: string } | null;
}

interface PurityRow {
  id: string;
  material: string;
  purity: string;
  fineness_pct: number;
}

export default function Settings() {
  const { token, user } = useAuthStore();
  const perms = getRolePermissionSpec(user?.role);
  const canViewRoleMatrix = canViewSettingsRoleMatrix(user?.role);
  const { branches } = useSyncedBranches();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isRoleMatrixOpen, setIsRoleMatrixOpen] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [configs, setConfigs] = useState<BillingConfigRow[]>([]);
  const [series, setSeries] = useState<DocumentSeriesRow[]>([]);
  const [purities, setPurities] = useState<PurityRow[]>([]);

  const [form, setForm] = useState({
    default_gst_rate: 3,
    rounding_mode: 'NEAREST_RUPEE',
    default_making_charge_pct: 12,
    cashier_max_discount_pct: 5,
    allow_manual_rate_override: true,
    require_customer_phone: true,
    require_supervisor_for_reversal: true,
    reversal_window_days: 30,
    whatsapp_enabled: true,
  });

  const [seriesForm, setSeriesForm] = useState({
    branch_id: '',
    doc_type: 'SALES_INVOICE',
    prefix: 'INV',
    fiscal_year: '2026-27',
    next_seq: 1,
  });

  const [purityForm, setPurityForm] = useState({
    material: 'GOLD',
    purity: '',
    fineness_pct: 91.6,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, serRes, purRes] = await Promise.all([
        apiRequest<{ data: BillingConfigRow[] }>('/masters/billing-config', token).catch(() => ({ data: [] })),
        apiRequest<{ data: DocumentSeriesRow[] }>('/masters/document-series', token).catch(() => ({ data: [] })),
        apiRequest<{ data: PurityRow[] }>('/masters/purities', token).catch(() => ({ data: [] })),
      ]);
      const cfgList = cfgRes.data || [];
      setConfigs(cfgList);
      setSeries(serRes.data || []);
      setPurities(purRes.data || []);

      const active =
        cfgList.find((c) => (selectedBranchId ? c.branch_id === selectedBranchId : c.branch_id === null)) ||
        cfgList[0];
      if (active) {
        setForm({
          default_gst_rate: active.default_gst_rate,
          rounding_mode: active.rounding_mode,
          default_making_charge_pct: active.default_making_charge_pct,
          cashier_max_discount_pct: active.cashier_max_discount_pct ?? 5,
          allow_manual_rate_override: active.allow_manual_rate_override,
          require_customer_phone: active.require_customer_phone,
          require_supervisor_for_reversal: active.require_supervisor_for_reversal,
          reversal_window_days: active.reversal_window_days,
          whatsapp_enabled: active.whatsapp_enabled,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [token, selectedBranchId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/masters/billing-config', token, {
        method: 'PUT',
        body: JSON.stringify({
          branch_id: selectedBranchId || null,
          ...form,
        }),
      });
      alert('Billing configuration saved');
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/masters/document-series', token, {
        method: 'POST',
        body: JSON.stringify({
          ...seriesForm,
          branch_id: seriesForm.branch_id || null,
        }),
      });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save series');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/masters/purities', token, {
        method: 'POST',
        body: JSON.stringify({
          ...purityForm,
          fineness_pct:
            (purityForm.material === 'SILVER' &&
              SILVER_PURITY_OPTIONS.find((o) => o.value === purityForm.purity)?.finenessPct) ||
            purityForm.fineness_pct,
        }),
      });
      setPurityForm({ material: 'GOLD', purity: '', fineness_pct: 91.6 });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save purity');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-8 h-8 text-gold-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto pb-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-semibold text-heading tracking-tight flex items-center gap-2.5">
            <SettingsIcon className="w-5 h-5 text-gold-400" />
            <span>Billing Configuration, Series &amp; Purities</span>
          </h2>
          <p className="text-sm text-ink-400 mt-1">
            Configure branch invoice/voucher series, tax, rounding, reversal window, SaraCRM WhatsApp toggle, and metal purities.
          </p>
        </div>

        {canViewRoleMatrix && (
          <button
            type="button"
            onClick={() => setIsRoleMatrixOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-surface hover:bg-fg/5 border border-fg/10 hover:border-gold-500/40 text-ink-200 hover:text-heading text-sm font-semibold rounded-xl transition shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
          >
            <ShieldCheck className="w-4 h-4 text-gold-400" />
            <span>Role &amp; Permissions</span>
          </button>
        )}
      </div>

      {!perms.canEditBillingConfig && (
        <div className="bg-warning-500/10 border border-warning-500/20 p-4 rounded-xl flex items-center gap-2 text-warning-300 text-sm">
          <ShieldAlert className="w-4 h-4" />
          <span>Read-only view. Only Super Admin / Admin can update billing configuration.</span>
        </div>
      )}

      {/* Billing Configuration */}
      <form
        onSubmit={handleSaveConfig}
        className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-fg/5 pb-4">
          <div>
            <h3 className="text-lg font-bold text-heading">Billing & Tax Configuration</h3>
            <p className="text-xs text-ink-400">
              Configured rules apply automatically during Cashier Invoice Finalization ({configs.length} saved rule sets).
            </p>
          </div>
          <select
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="bg-canvas border border-fg/10 rounded-xl px-4 py-2 text-sm text-heading"
          >
            <option value="">Global Default Policy</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Default GST %</label>
            <input
              type="number"
              step="0.1"
              disabled={!perms.canEditBillingConfig}
              value={form.default_gst_rate}
              onChange={(e) => setForm({ ...form, default_gst_rate: parseFloat(e.target.value) || 0 })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Default Making %</label>
            <input
              type="number"
              step="0.5"
              disabled={!perms.canEditBillingConfig}
              value={form.default_making_charge_pct}
              onChange={(e) =>
                setForm({ ...form, default_making_charge_pct: parseFloat(e.target.value) || 0 })
              }
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
              Cashier Max Disc %
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              disabled={!perms.canEditBillingConfig}
              value={form.cashier_max_discount_pct}
              onChange={(e) =>
                setForm({ ...form, cashier_max_discount_pct: parseFloat(e.target.value) || 0 })
              }
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-ink-400 uppercase mb-1">Rounding Mode</label>
            <select
              disabled={!perms.canEditBillingConfig}
              value={form.rounding_mode}
              onChange={(e) => setForm({ ...form, rounding_mode: e.target.value })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
            >
              <option value="NEAREST_RUPEE">Nearest Rupee</option>
              <option value="ROUND_UP">Round Up</option>
              <option value="ROUND_DOWN">Round Down</option>
              <option value="NONE">Exact Paise (No Rounding)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-ink-400 uppercase mb-1">
              Reversal Window (Days)
            </label>
            <input
              type="number"
              disabled={!perms.canEditBillingConfig}
              value={form.reversal_window_days}
              onChange={(e) => setForm({ ...form, reversal_window_days: parseInt(e.target.value, 10) || 0 })}
              className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-ink-200 pt-2">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              disabled={!perms.canEditBillingConfig}
              checked={form.whatsapp_enabled}
              onChange={(e) => setForm({ ...form, whatsapp_enabled: e.target.checked })}
              className="accent-gold-500"
            />
            <span>Enable SaraCRM WhatsApp Invoice Delivery (Customer-requested)</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              disabled={!perms.canEditBillingConfig}
              checked={form.require_supervisor_for_reversal}
              onChange={(e) => setForm({ ...form, require_supervisor_for_reversal: e.target.checked })}
              className="accent-gold-500"
            />
            <span>Require Supervisor Approval for Reversals</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              disabled={!perms.canEditBillingConfig}
              checked={form.allow_manual_rate_override}
              onChange={(e) => setForm({ ...form, allow_manual_rate_override: e.target.checked })}
              className="accent-gold-500"
            />
            <span>Allow Manual Metal Rate Override in Billing</span>
          </label>
        </div>

        {perms.canEditBillingConfig && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 bg-gold-500 hover:bg-gold-400 text-on-accent font-bold rounded-xl text-sm"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Billing Config'}</span>
            </button>
          </div>
        )}
      </form>

      {/* Voucher & Invoice Document Series */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-surface border border-fg/10 rounded-2xl p-6 space-y-4">
          <h3 className="text-lg font-bold text-heading flex items-center gap-2">
            <FileDigit className="w-5 h-5 text-gold-400" /> Voucher & Invoice Series
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2 text-xs uppercase text-ink-400">
                <tr>
                  <th className="px-3 py-2">Document Type</th>
                  <th className="px-3 py-2">Branch</th>
                  <th className="px-3 py-2">Prefix</th>
                  <th className="px-3 py-2">FY</th>
                  <th className="px-3 py-2">Next #</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-fg/5">
                {series.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2 font-mono text-xs text-heading">{s.doc_type}</td>
                    <td className="px-3 py-2 text-ink-400">{s.branch?.code || 'GLOBAL'}</td>
                    <td className="px-3 py-2 font-mono text-gold-400 font-bold">{s.prefix}</td>
                    <td className="px-3 py-2 text-ink-300">{s.fiscal_year}</td>
                    <td className="px-3 py-2 font-mono text-success-400">{s.next_seq}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {perms.canEditBillingConfig && (
            <form onSubmit={handleSaveSeries} className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-fg/5">
              <select
                value={seriesForm.doc_type}
                onChange={(e) => setSeriesForm({ ...seriesForm, doc_type: e.target.value })}
                className="bg-canvas border border-fg/10 rounded-lg px-2 py-2 text-xs text-heading"
              >
                <option value="PURCHASE_INWARD">PURCHASE_INWARD</option>
                <option value="BARCODE_INWARD">BARCODE_INWARD</option>
                <option value="BARCODE_OUTWARD">BARCODE_OUTWARD</option>
                <option value="COUNTER_INWARD">COUNTER_INWARD</option>
                <option value="COUNTER_OUTWARD">COUNTER_OUTWARD</option>
                <option value="SALES_INVOICE">SALES_INVOICE</option>
                <option value="INVOICE_REVERSAL">INVOICE_REVERSAL</option>
              </select>
              <select
                value={seriesForm.branch_id}
                onChange={(e) => setSeriesForm({ ...seriesForm, branch_id: e.target.value })}
                className="bg-canvas border border-fg/10 rounded-lg px-2 py-2 text-xs text-heading"
              >
                <option value="">GLOBAL</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code}</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Prefix"
                value={seriesForm.prefix}
                onChange={(e) => setSeriesForm({ ...seriesForm, prefix: e.target.value.toUpperCase() })}
                className="bg-canvas border border-fg/10 rounded-lg px-2 py-2 text-xs text-heading"
              />
              <input
                type="text"
                required
                value={seriesForm.fiscal_year}
                onChange={(e) => setSeriesForm({ ...seriesForm, fiscal_year: e.target.value })}
                className="bg-canvas border border-fg/10 rounded-lg px-2 py-2 text-xs text-heading"
              />
              <button
                type="submit"
                className="bg-info-600 hover:bg-info-700 text-on-color font-bold rounded-lg text-xs px-3 py-2"
              >
                Upsert Series
              </button>
            </form>
          )}
        </div>

        {/* Purity Master */}
        <div className="bg-surface border border-fg/10 rounded-2xl p-6 space-y-4">
          <h3 className="text-lg font-bold text-heading">Purity Master</h3>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {purities.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between bg-canvas border border-fg/5 rounded-lg px-3 py-2 text-sm"
              >
                <span className="text-heading font-semibold">
                  {p.material} • {purityLabel(p.purity, p.material)}
                </span>
                <span className="font-mono text-gold-400">{p.fineness_pct}%</span>
              </div>
            ))}
          </div>
          {perms.canEditBillingConfig && (
            <form onSubmit={handleAddPurity} className="space-y-2 pt-2 border-t border-fg/5">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={purityForm.material}
                  onChange={(e) =>
                    setPurityForm({
                      ...purityForm,
                      material: e.target.value,
                      purity: purityForMaterial(e.target.value, purityForm.purity),
                    })
                  }
                  className="bg-canvas border border-fg/10 rounded-lg px-2 py-2 text-xs text-heading"
                >
                  <option value="GOLD">GOLD</option>
                  <option value="SILVER">SILVER</option>
                  <option value="PLATINUM">PLATINUM</option>
                  <option value="DIAMOND">DIAMOND</option>
                </select>
                <PurityInput
                  material={purityForm.material}
                  required
                  placeholder="Purity (e.g. 22K)"
                  value={purityForm.purity}
                  onChange={(purity) => setPurityForm({ ...purityForm, purity: purity.toUpperCase() })}
                  className="bg-canvas border border-fg/10 rounded-lg px-2 py-2 text-xs text-heading"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-fg/10 hover:bg-fg/15 text-heading text-xs font-bold rounded-lg"
              >
                + Add / Update Purity
              </button>
            </form>
          )}
        </div>
      </div>

      {canViewRoleMatrix && (
        <RolePermissionMatrixModal
          isOpen={isRoleMatrixOpen}
          onClose={() => setIsRoleMatrixOpen(false)}
        />
      )}
    </div>
  );
}
