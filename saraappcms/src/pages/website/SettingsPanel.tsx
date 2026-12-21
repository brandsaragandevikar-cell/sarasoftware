import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { inputClass, websiteApi } from './websiteApi';

const FIELDS: { name: string; label: string; placeholder: string; help?: string }[] = [
  { name: 'tagline', label: 'Tagline (top bar default)', placeholder: 'Serving Vadodara with Trust, Excellence & Progress Since 1927' },
  { name: 'phone_display', label: 'Phone number (as shown)', placeholder: '+91 99133 87779' },
  { name: 'phone_tel', label: 'Phone number (for the call button)', placeholder: '+919913387779', help: 'Digits only, with country code' },
  { name: 'whatsapp_number', label: 'WhatsApp number', placeholder: '919913387779', help: 'Digits only, with country code, no + or spaces. Website forms are sent here.' },
  { name: 'email', label: 'Email', placeholder: 'info@saragandevikaronline.com' },
  { name: 'instagram_url', label: 'Instagram page', placeholder: 'https://instagram.com/…' },
  { name: 'facebook_url', label: 'Facebook page', placeholder: 'https://facebook.com/…' },
  { name: 'youtube_url', label: 'YouTube channel', placeholder: 'https://youtube.com/@…' },
];

export function SettingsPanel() {
  const token = useAuthStore((s) => s.token);
  const [form, setForm] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    websiteApi<Record<string, string | null>>('/settings', token)
      .then((s) =>
        setForm({
          ...Object.fromEntries(FIELDS.map((f) => [f.name, s?.[f.name] ?? ''])),
          sold_out_display: s?.sold_out_display || 'SHOW_UNAVAILABLE',
        }),
      )
      .catch((e) => setMessage({ ok: false, text: e instanceof Error ? e.message : 'Failed to load' }))
      .finally(() => setLoading(false));
  }, [token]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await websiteApi('/settings', token, { method: 'PUT', body: JSON.stringify(form) });
      setMessage({ ok: true, text: 'Saved. The website updates within a few minutes.' });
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
      <p className="text-ink-400">Contact details and social links used across the website. Empty fields fall back to the website’s built-in values.</p>
      <div className="grid gap-5 lg:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.name}>
            <label className="mb-1.5 block text-sm font-medium text-ink-400">{f.label}</label>
            <input className={inputClass} value={form[f.name] ?? ''} placeholder={f.placeholder} onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))} />
            {f.help && <p className="mt-1 text-xs text-ink-500">{f.help}</p>}
          </div>
        ))}
      </div>
      <div>
        <label className="mb-1.5 block text-sm font-medium text-ink-400">When a tagged product is sold out</label>
        <select className={inputClass} value={form.sold_out_display ?? 'SHOW_UNAVAILABLE'} onChange={(e) => setForm((p) => ({ ...p, sold_out_display: e.target.value }))}>
          <option value="SHOW_UNAVAILABLE">Show as unavailable</option>
          <option value="HIDE">Hide from website and app</option>
        </select>
        <p className="mt-1 text-xs text-ink-500">Applies to every product unless that product has its own setting.</p>
      </div>
      {message && (
        <div className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${message.ok ? 'border-success-500/20 bg-success-500/10 text-success-300' : 'border-danger-500/20 bg-danger-500/10 text-danger-400'}`}>
          {message.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4" /> : <AlertCircle className="mt-0.5 h-4 w-4" />}
          {message.text}
        </div>
      )}
      <div className="flex justify-end border-t border-fg/5 pt-4">
        <button type="submit" disabled={saving} className="rounded-lg bg-info-600 px-5 py-2.5 font-medium text-on-color transition hover:bg-info-700 disabled:opacity-50">
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
