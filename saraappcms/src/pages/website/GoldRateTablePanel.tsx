import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { inputClass, websiteApi } from './websiteApi';
import { showDateTime } from '../../utils/date';

type MonthRate = { month: number; rate_per_gram: number | null; rate_per_10g: number | null };
type RatesResponse = { months: MonthRate[]; updated_at: string | null };

const MONTHS = Array.from({ length: 10 }, (_, i) => i + 1);
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/**
 * CMS > Website > Gold Rate Table: the 22K rate per gram for each of the 10 months in the
 * Suvarna Samruddhi "Illustrative Gold Accumulation Example" table (website and app).
 */
export function GoldRateTablePanel() {
  const token = useAuthStore((s) => s.token);
  const [form, setForm] = useState<Record<number, string>>({});
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (res: RatesResponse) => {
    setForm(Object.fromEntries(MONTHS.map((m) => [m, res.months.find((x) => x.month === m)?.rate_per_gram?.toString() ?? ''])));
    setUpdatedAt(res.updated_at);
  };

  useEffect(() => {
    websiteApi<RatesResponse>('/illustrative-gold-rates', token)
      .then(apply)
      .catch((e) => setMessage({ ok: false, text: e instanceof Error ? e.message : 'Failed to load' }))
      .finally(() => setLoading(false));
  }, [token]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const rates = MONTHS.map((m) => ({ month: m, rate_per_gram: Number(form[m]) }));
    const bad = rates.find((r) => !Number.isFinite(r.rate_per_gram) || r.rate_per_gram <= 0);
    if (bad) {
      setMessage({ ok: false, text: `Enter the 22K rate per gram for month ${bad.month}.` });
      return;
    }
    setSaving(true);
    try {
      const res = await websiteApi<RatesResponse>('/illustrative-gold-rates', token, { method: 'PUT', body: JSON.stringify({ rates }) });
      apply(res);
      setMessage({ ok: true, text: 'Saved. The website and app show the new rates within a few minutes.' });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-info-500" />
      </div>
    );
  }

  return (
    <form onSubmit={save} className="space-y-5 rounded-xl border border-fg/5 bg-surface p-6">
      <p className="text-ink-400">
        22K rate <strong>per gram</strong> for each month of the “Illustrative Gold Accumulation Example” table on the Suvarna
        Samruddhi page (website and app). The table shows it per 10 gm.
      </p>
      <div className="overflow-hidden rounded-lg border border-fg/10">
        <table className="w-full text-[14px]">
          <thead className="bg-surface-2 text-left text-ink-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">Month</th>
              <th className="px-4 py-2.5 font-medium">22K rate / gram (₹)</th>
              <th className="px-4 py-2.5 font-medium">Shown as 22K Rate / 10 gm</th>
            </tr>
          </thead>
          <tbody>
            {MONTHS.map((m) => {
              const v = Number(form[m]);
              return (
                <tr key={m} className="border-t border-fg/5">
                  <td className="px-4 py-2 font-semibold text-heading">{m}</td>
                  <td className="px-4 py-2">
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      value={form[m] ?? ''}
                      placeholder="e.g. 13835"
                      onChange={(e) => setForm((p) => ({ ...p, [m]: e.target.value.replace(/[^0-9.]/g, '') }))}
                    />
                  </td>
                  <td className="px-4 py-2 text-heading">{Number.isFinite(v) && v > 0 ? inr(v * 10) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {updatedAt && <p className="text-xs text-ink-500">Last saved: {showDateTime(updatedAt)}</p>}
      {message && (
        <div className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${message.ok ? 'border-success-500/20 bg-success-500/10 text-success-300' : 'border-danger-500/20 bg-danger-500/10 text-danger-400'}`}>
          {message.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4" /> : <AlertCircle className="mt-0.5 h-4 w-4" />}
          {message.text}
        </div>
      )}
      <div className="flex justify-end border-t border-fg/5 pt-4">
        <button type="submit" disabled={saving} className="rounded-lg bg-info-600 px-5 py-2.5 font-medium text-on-color transition hover:bg-info-700 disabled:opacity-50">
          {saving ? 'Saving…' : 'Save Rates'}
        </button>
      </div>
    </form>
  );
}
