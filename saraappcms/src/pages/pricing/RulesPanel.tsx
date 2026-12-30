import { useCallback, useEffect, useState } from 'react';
import { PurityInput } from '../../components/PurityInput';
import { getRolePermissionSpec } from '../../config/rolePermissions';
import { useAuthStore } from '../../store/authStore';
import { apiRequest } from '../../utils/api';
import { purityLabel } from '../../utils/liveRates';
import { CARD, INPUT, LABEL, PRIMARY, SECONDARY, errorText, rupees } from './ui';
import { indiaInputToIso, showDateTime } from '../../utils/date';
import { askText } from '../../store/askStore';
import { notify } from '../../utils/notify';

type RuleType = 'MAKING' | 'DISCOUNT' | 'GST';
type Method = 'PERCENT' | 'PER_GRAM' | 'FIXED';
interface Person {
  id: string;
  name: string;
}
interface Rule {
  id: string;
  type: RuleType;
  method: Method;
  value: number;
  discount_on: 'MAKING' | 'TOTAL' | null;
  material: string | null;
  purity: string | null;
  product: { sku: string; name: string } | null;
  category: Person | null;
  branch: Person | null;
  starts_at: string;
  ends_at: string | null;
  state: 'PENDING' | 'REJECTED' | 'ACTIVE' | 'SCHEDULED' | 'ENDED';
  reason: string | null;
  requested_by: Person;
  decided_by: Person | null;
  stop_requested_by: Person | null;
  stop_reason: string | null;
}

const TYPE_LABELS: Record<RuleType, string> = { MAKING: 'Making charge', DISCOUNT: 'Discount', GST: 'GST' };
const STATE: Record<Rule['state'], { label: string; color: string }> = {
  PENDING: { label: 'Waiting for approval', color: 'bg-warning-500/15 text-warning-300' },
  ACTIVE: { label: 'Active', color: 'bg-success-500/15 text-success-400' },
  SCHEDULED: { label: 'Planned', color: 'bg-info-500/15 text-info-300' },
  ENDED: { label: 'Ended', color: 'bg-fg/10 text-ink-300' },
  REJECTED: { label: 'Rejected', color: 'bg-fg/10 text-ink-300' },
};
const EMPTY = {
  type: 'MAKING' as RuleType,
  method: 'PERCENT' as Method,
  value: '',
  discount_on: 'MAKING' as 'MAKING' | 'TOTAL',
  scope: 'ALL' as 'ALL' | 'CATEGORY' | 'METAL' | 'PRODUCT',
  category_id: '',
  material: 'GOLD',
  purity: '',
  product_sku: '',
  branch_id: '',
  starts_at: '',
  ends_at: '',
  reason: '',
};

const amount = (rule: Rule) => {
  const value = rule.method === 'PERCENT' ? `${rule.value}%` : rule.method === 'PER_GRAM' ? `₹${rule.value} per gram` : `₹${rule.value} fixed`;
  return rule.type === 'DISCOUNT' ? `${value} on ${rule.discount_on === 'MAKING' ? 'making charge' : 'full amount'}` : value;
};
const target = (rule: Rule) => {
  const parts = [
    rule.product && `${rule.product.sku} ${rule.product.name}`,
    rule.category?.name,
    rule.material && `${rule.material}${rule.purity ? ` ${purityLabel(rule.purity, rule.material)}` : ''}`,
  ].filter(Boolean);
  return `${parts.join(', ') || 'All products'}${rule.branch ? ` (${rule.branch.name} only)` : ''}`;
};

export function RulesPanel() {
  const { token, user } = useAuthStore();
  const { canApprovePricing } = getRolePermissionSpec(user?.role);
  const [rules, setRules] = useState<Rule[]>([]);
  const [categories, setCategories] = useState<Person[]>([]);
  const [branches, setBranches] = useState<Person[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [formOpen, setFormOpen] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiRequest<any>('/pricing/rules', token);
      setRules(res.data ?? res);
      setError('');
    } catch (err) {
      setError(errorText(err));
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const timer = setTimeout(() => void load(), 0);
    apiRequest<any>('/categories', token).then((r) => setCategories(r.data ?? r)).catch(() => undefined);
    apiRequest<any>('/branches', token).then((r) => setBranches(r.data ?? r)).catch(() => undefined);
    return () => clearTimeout(timer);
  }, [token, load]);

  const send = async (path: string, body: object) => {
    if (!token) return false;
    setBusy(true);
    try {
      await apiRequest(path, token, { method: 'POST', body: JSON.stringify(body) });
      await load();
      return true;
    } catch (err) {
      notify.error(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const iso = (v: string) => (v ? indiaInputToIso(v) : undefined);
    const saved = await send('/pricing/rules', {
      type: form.type,
      method: form.type === 'GST' ? 'PERCENT' : form.method,
      value: Number(form.value),
      discount_on: form.type === 'DISCOUNT' ? form.discount_on : undefined,
      category_id: form.scope === 'CATEGORY' ? form.category_id : undefined,
      material: form.scope === 'METAL' ? form.material : undefined,
      purity: form.scope === 'METAL' ? form.purity || undefined : undefined,
      product_sku: form.scope === 'PRODUCT' ? form.product_sku : undefined,
      branch_id: form.branch_id || undefined,
      starts_at: iso(form.starts_at),
      ends_at: iso(form.ends_at),
      reason: form.reason,
    });
    if (saved) {
      setForm(EMPTY);
      setFormOpen(false);
      notify.done('Saved. The rule starts after another Admin approves it.');
    }
  };

  const reject = async (rule: Rule) => {
    const note = await askText({ title: 'Reject this rule?', label: 'Reason (optional):', yes: 'Reject' });
    if (note !== null) await send(`/pricing/rules/${rule.id}/reject`, { note: note || undefined });
  };
  const stop = async (rule: Rule) => {
    const reason = await askText({ title: 'Stop this rule?', label: 'Why should this rule stop?', required: true, yes: 'Stop rule' });
    if (reason) await send(`/pricing/rules/${rule.id}/stop`, { reason });
  };

  const shown = rules.filter((r) => showOld || (r.state !== 'ENDED' && r.state !== 'REJECTED'));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setFormOpen((v) => !v)} className={PRIMARY}>
          {formOpen ? 'Close' : 'Add rule'}
        </button>
        <button type="button" onClick={() => setShowOld((v) => !v)} className={SECONDARY}>
          {showOld ? 'Hide old rules' : 'Show old rules'}
        </button>
      </div>

      {formOpen && (
        <form onSubmit={submit} className={`${CARD} grid grid-cols-1 sm:grid-cols-3 gap-4`}>
          <div>
            <label htmlFor="rule-type" className={LABEL}>Rule for</label>
            <select id="rule-type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as RuleType })} className={INPUT}>
              <option value="MAKING">Making charge</option>
              <option value="DISCOUNT">Discount</option>
              <option value="GST">GST</option>
            </select>
          </div>
          {form.type !== 'GST' && (
            <div>
              <label htmlFor="rule-method" className={LABEL}>Type of amount</label>
              <select id="rule-method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as Method })} className={INPUT}>
                <option value="PERCENT">Percentage</option>
                <option value="PER_GRAM">₹ per gram</option>
                <option value="FIXED">Fixed ₹</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="rule-value" className={LABEL}>{form.type === 'GST' || form.method === 'PERCENT' ? 'Percent' : 'Rupees'}</label>
            <input id="rule-value" type="number" required min="0" max={form.type === 'GST' || form.method === 'PERCENT' ? 100 : undefined} step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className={INPUT} />
          </div>
          {form.type === 'DISCOUNT' && (
            <div>
              <label htmlFor="rule-base" className={LABEL}>Discount on</label>
              <select id="rule-base" value={form.discount_on} onChange={(e) => setForm({ ...form, discount_on: e.target.value as 'MAKING' | 'TOTAL' })} className={INPUT}>
                <option value="MAKING">Making charge only</option>
                <option value="TOTAL">Full amount</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor="rule-scope" className={LABEL}>Applies to</label>
            <select id="rule-scope" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as typeof form.scope })} className={INPUT}>
              <option value="ALL">All products</option>
              <option value="CATEGORY">One category</option>
              <option value="METAL">One metal or purity</option>
              <option value="PRODUCT">One product</option>
            </select>
          </div>
          {form.scope === 'CATEGORY' && (
            <div>
              <label htmlFor="rule-category" className={LABEL}>Category</label>
              <select id="rule-category" required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className={INPUT}>
                <option value="">Choose</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          {form.scope === 'METAL' && (
            <>
              <div>
                <label htmlFor="rule-metal" className={LABEL}>Metal</label>
                <select id="rule-metal" value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value, purity: e.target.value === 'SILVER' ? '92.5' : '' })} className={INPUT}>
                  <option value="GOLD">Gold</option>
                  <option value="SILVER">Silver</option>
                  <option value="PLATINUM">Platinum</option>
                </select>
              </div>
              <div>
                <span className={LABEL}>Purity (empty = all)</span>
                <PurityInput material={form.material} value={form.purity} onChange={(purity) => setForm({ ...form, purity })} placeholder="For example 22K" className={INPUT} />
              </div>
            </>
          )}
          {form.scope === 'PRODUCT' && (
            <div>
              <label htmlFor="rule-sku" className={LABEL}>Product SKU</label>
              <input id="rule-sku" required value={form.product_sku} onChange={(e) => setForm({ ...form, product_sku: e.target.value })} className={INPUT} />
            </div>
          )}
          <div>
            <label htmlFor="rule-branch" className={LABEL}>Branch</label>
            <select id="rule-branch" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })} className={INPUT}>
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="rule-start" className={LABEL}>Start (empty = when approved)</label>
            <input id="rule-start" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} className={INPUT} />
          </div>
          <div>
            <label htmlFor="rule-end" className={LABEL}>End (empty = no end)</label>
            <input id="rule-end" type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} className={INPUT} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="rule-reason" className={LABEL}>Reason</label>
            <input id="rule-reason" required minLength={3} maxLength={300} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={INPUT} />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={busy} className={PRIMARY}>Send for approval</button>
          </div>
        </form>
      )}

      {error && <p role="alert" className="text-danger-400 text-[14px]">{error}</p>}

      <div className={CARD}>
        <p className="text-ink-400 text-[13px] mb-3">
          The most exact rule is used: product, then category, then purity, then metal, then all products. A making charge typed on a
          product goes before every rule. Only the best single discount applies.
        </p>
        {shown.length === 0 && <p className="text-ink-300 text-[14px]">No rules yet. The default making charge and GST in Settings are used.</p>}
        <ul className="divide-y divide-fg/5">
          {shown.map((r) => {
            const waiting = r.state === 'PENDING' || Boolean(r.stop_requested_by);
            const asker = r.stop_requested_by ?? r.requested_by;
            const mine = asker.id === user?.id;
            const live = r.state === 'ACTIVE' || r.state === 'SCHEDULED';
            return (
              <li key={r.id} className="py-3 flex flex-wrap items-start justify-between gap-4 text-[14px]">
                <div className="space-y-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${STATE[r.state].color}`}>{STATE[r.state].label}</span>
                    <strong className="text-heading">{TYPE_LABELS[r.type]}: {amount(r)}</strong>
                  </p>
                  <p className="text-ink-200">{target(r)}</p>
                  <p className="text-ink-400">
                    {r.state === 'PENDING' ? 'Start' : 'From'} {showDateTime(r.starts_at)}{r.ends_at ? ` to ${showDateTime(r.ends_at)}` : ''}
                  </p>
                  <p className="text-ink-400">
                    Asked by {r.requested_by.name}{r.decided_by ? `, ${r.state === 'REJECTED' ? 'rejected' : 'approved'} by ${r.decided_by.name}` : ''}{r.reason ? `. Reason: ${r.reason}` : ''}
                  </p>
                  {r.stop_requested_by && (
                    <p className="text-warning-300">{r.stop_requested_by.name} asks to stop this rule: {r.stop_reason}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {waiting && canApprovePricing && !mine && (
                    <button type="button" disabled={busy} onClick={() => void send(`/pricing/rules/${r.id}/approve`, {})} className={PRIMARY}>
                      {r.stop_requested_by ? 'Approve stop' : 'Approve'}
                    </button>
                  )}
                  {waiting && mine && <span className="text-ink-400 text-[13px] py-2">{canApprovePricing ? 'Another Admin must approve' : 'An Admin must approve'}</span>}
                  {waiting && (canApprovePricing || mine) && (
                    <button type="button" disabled={busy} onClick={() => void reject(r)} className={SECONDARY}>
                      {mine ? 'Withdraw' : 'Reject'}
                    </button>
                  )}
                  {live && !r.stop_requested_by && (
                    <button type="button" disabled={busy} onClick={() => void stop(r)} className={SECONDARY}>Stop</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <PriceTestBox categories={categories} branches={branches} />
    </div>
  );
}

/** Works out one price step by step with the rules in force. Saves nothing. */
function PriceTestBox({ categories, branches }: { categories: Person[]; branches: Person[] }) {
  const { token } = useAuthStore();
  const [input, setInput] = useState({ material: 'GOLD', purity: '22K', weight: '5', carats: '', quality: '', stone: '', category_id: '', branch_id: '' });
  const [result, setResult] = useState<any>(null);

  const calculate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      const res = await apiRequest<any>('/pricing/product-preview', token, {
        method: 'POST',
        body: JSON.stringify({
          category_id: input.category_id || undefined,
          branch_id: input.branch_id || undefined,
          components: [
            { component_type: 'METAL', material: input.material, purity: input.purity, weight: Number(input.weight), weight_unit: 'GM' },
            ...(Number(input.carats) > 0 ? [{ component_type: 'DIAMOND', purity: input.quality || undefined, weight: Number(input.carats), weight_unit: 'CT' }] : []),
            ...(Number(input.stone) > 0 ? [{ component_type: 'STONE', fixed_charge: Number(input.stone) }] : []),
          ],
        }),
      });
      setResult(res.data ?? res);
    } catch (err) {
      notify.error(err);
    }
  };

  const b = result?.price_breakup;
  const steps: Array<[string, number]> = b
    ? [
        [`Metal (${input.weight} g × ₹${result.metal_rate ?? 0})`, b.gold],
        [`Making charge (${result.making_source === 'RULE' ? 'from a rule' : 'default'})`, b.making],
        ['Diamonds', b.diamond],
        ['Stones', b.stone],
        ['Subtotal', b.subtotal],
        ['Discount', b.discount === 0 ? 0 : -b.discount],
        [`GST ${b.gst_rate}%`, b.gst],
      ]
    : [];

  return (
    <div className={CARD}>
      <h3 className="text-[16px] font-semibold text-heading mb-3">Test a price</h3>
      <form onSubmit={calculate} className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <label htmlFor="test-metal" className={LABEL}>Metal</label>
          <select id="test-metal" value={input.material} onChange={(e) => setInput({ ...input, material: e.target.value, purity: { GOLD: '22K', SILVER: '92.5', PLATINUM: '950' }[e.target.value] ?? '' })} className={INPUT}>
            <option value="GOLD">Gold</option>
            <option value="SILVER">Silver</option>
            <option value="PLATINUM">Platinum</option>
          </select>
        </div>
        <div>
          <span className={LABEL}>Purity</span>
          <PurityInput required material={input.material} value={input.purity} onChange={(purity) => setInput({ ...input, purity })} className={INPUT} />
        </div>
        <div>
          <label htmlFor="test-weight" className={LABEL}>Net weight (g)</label>
          <input id="test-weight" type="number" required min="0.001" step="0.001" value={input.weight} onChange={(e) => setInput({ ...input, weight: e.target.value })} className={INPUT} />
        </div>
        <div>
          <label htmlFor="test-category" className={LABEL}>Category</label>
          <select id="test-category" value={input.category_id} onChange={(e) => setInput({ ...input, category_id: e.target.value })} className={INPUT}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="test-carats" className={LABEL}>Diamond (carat)</label>
          <input id="test-carats" type="number" min="0" step="0.001" value={input.carats} onChange={(e) => setInput({ ...input, carats: e.target.value })} className={INPUT} />
        </div>
        <div>
          <span className={LABEL}>Diamond quality</span>
          <PurityInput material="DIAMOND" value={input.quality} onChange={(quality) => setInput({ ...input, quality })} className={INPUT} />
        </div>
        <div>
          <label htmlFor="test-stone" className={LABEL}>Stone charge (₹)</label>
          <input id="test-stone" type="number" min="0" value={input.stone} onChange={(e) => setInput({ ...input, stone: e.target.value })} className={INPUT} />
        </div>
        <div>
          <label htmlFor="test-branch" className={LABEL}>Branch</label>
          <select id="test-branch" value={input.branch_id} onChange={(e) => setInput({ ...input, branch_id: e.target.value })} className={INPUT}>
            <option value="">All</option>
            {branches.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
        <div className="flex items-end">
          <button type="submit" className={PRIMARY}>Calculate</button>
        </div>
      </form>
      {result?.rate_missing && <p role="alert" className="mt-4 text-warning-300 text-[14px]">{result.rate_missing}</p>}
      {b && !result.rate_missing && (
        <dl className="mt-4 max-w-md text-[14px] divide-y divide-fg/5">
          {steps.map(([label, value]) => (
            <div key={label} className="py-1.5 flex justify-between gap-4">
              <dt className="text-ink-300">{label}</dt>
              <dd className="text-heading">{rupees(value)}</dd>
            </div>
          ))}
          <div className="py-2 flex justify-between gap-4 font-bold">
            <dt className="text-heading">Final price</dt>
            <dd className="text-gold-400">{rupees(result.price)}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
