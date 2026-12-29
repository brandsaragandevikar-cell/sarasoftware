import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Edit2, ExternalLink, Eye, EyeOff, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import type { FieldDef, ResourceDef } from './websiteConfig';
import { STATUS_OPTIONS } from './websiteConfig';
import { ImageField } from './ImageField';
import { inputClass, previewUrl, websiteApi, WEBSITE_ORIGIN } from './websiteApi';
import { indiaDay } from '../../utils/date';
import { askConfirm } from '../../store/askStore';

type Row = Record<string, unknown> & { id: string };

function toFormValue(field: FieldDef, value: unknown): string {
  if (value === null || value === undefined) return '';
  if (field.type === 'date') return String(value).slice(0, 10);
  if (field.type === 'tags') return Array.isArray(value) ? value.join(', ') : String(value);
  return String(value);
}

function fromForm(fields: FieldDef[], form: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = form[f.name] ?? '';
    if (f.type === 'number') out[f.name] = raw === '' ? (f.name === 'sort_order' ? 0 : null) : Number(raw);
    else if (f.type === 'tags') out[f.name] = raw.split(',').map((t) => t.trim()).filter(Boolean);
    else if (f.type === 'longtext') out[f.name] = raw;
    else out[f.name] = raw.trim();
  }
  return out;
}

function isLive(row: Row, scheduled?: boolean): { live: boolean; note?: string } {
  if (row.status !== 'ACTIVE') return { live: false, note: row.status === 'DRAFT' ? 'Draft' : 'Hidden' };
  if (!scheduled) return { live: true };
  const today = indiaDay();
  const start = row.start_date ? String(row.start_date).slice(0, 10) : null;
  const end = row.end_date ? String(row.end_date).slice(0, 10) : null;
  if (start && today < start) return { live: false, note: `Starts ${start}` };
  if (end && today > end) return { live: false, note: `Ended ${end}` };
  return { live: true, note: end ? `Until ${end}` : undefined };
}

/** Generic list + add/edit/delete screen for one website content type. */
export function ResourceManager({ def }: { def: ResourceDef }) {
  const token = useAuthStore((s) => s.token);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await websiteApi<Row[]>(`/${def.key}`, token));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [def.key, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = (row: Row | 'new') => {
    const source = row === 'new' ? (def.defaults ?? {}) : row;
    setForm(Object.fromEntries(def.fields.map((f) => [f.name, toFormValue(f, source[f.name])])));
    setFormError(null);
    setEditing(row);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const body = JSON.stringify(fromForm(def.fields, form));
      if (editing === 'new') await websiteApi(`/${def.key}`, token, { method: 'POST', body });
      else if (editing) await websiteApi(`/${def.key}/${editing.id}`, token, { method: 'PUT', body });
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (row: Row) => {
    try {
      await websiteApi(`/${def.key}/${row.id}`, token, {
        method: 'PUT',
        body: JSON.stringify({ status: row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    }
  };

  const remove = async (row: Row) => {
    const name = def.singular.toLowerCase();
    const text = `Delete this ${name} permanently?\n\n“${String(row[def.titleField] ?? '')}”`;
    if (!(await askConfirm({ title: `Delete this ${name}?`, text, yes: 'Delete', danger: true }))) return;
    try {
      await websiteApi(`/${def.key}/${row.id}`, token, { method: 'DELETE' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed');
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => def.fields.some((f) => String(r[f.name] ?? '').toLowerCase().includes(q)));
  }, [rows, query, def.fields]);

  const liveCount = rows.filter((r) => isLive(r, def.scheduled).live).length;

  const renderField = (f: FieldDef) => {
    const value = form[f.name] ?? '';
    const set = (v: string) => setForm((prev) => ({ ...prev, [f.name]: v }));
    switch (f.type) {
      case 'image':
        return <ImageField value={value} onChange={set} required={f.required} />;
      case 'textarea':
        return <textarea className={`${inputClass} h-24 resize-y`} value={value} maxLength={f.max} required={f.required} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />;
      case 'longtext':
        return <textarea className={`${inputClass} h-64 resize-y font-mono text-[13px]`} value={value} required={f.required} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />;
      case 'date':
        return <input type="date" className={inputClass} value={value} required={f.required} onChange={(e) => set(e.target.value)} />;
      case 'number':
        return <input type="number" className={inputClass} value={value} min={f.min} max={f.max} required={f.required} onChange={(e) => set(e.target.value)} />;
      case 'status':
      case 'select':
        return (
          <select className={inputClass} value={value} required={f.required || f.type === 'status'} onChange={(e) => set(e.target.value)}>
            {f.type === 'select' && <option value="">-</option>}
            {(f.type === 'status' ? STATUS_OPTIONS : f.options ?? []).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        );
      case 'slug':
        return (
          <input
            className={inputClass}
            value={value}
            required={f.required}
            placeholder={f.placeholder}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            onChange={(e) => set(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
          />
        );
      default:
        return <input className={inputClass} value={value} maxLength={f.max} required={f.required} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />;
    }
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="max-w-2xl text-ink-400">{def.description}</p>
          <p className="mt-1 text-xs text-ink-500">
            {rows.length} total · {liveCount} showing on the website now
          </p>
        </div>
        <button onClick={() => open('new')} className="flex items-center space-x-2 rounded-lg bg-info-600 px-4 py-2 text-on-color transition hover:bg-info-700">
          <Plus className="h-4 w-4" />
          <span>Add {def.singular}</span>
        </button>
      </div>

      {error && (
        <div className="mb-5 flex items-start space-x-3 rounded-xl border border-danger-500/20 bg-danger-500/10 p-4 text-danger-400">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="mb-3 flex items-center gap-2 rounded-lg border border-fg/10 bg-canvas px-3">
        <Search className="h-4 w-4 text-ink-500" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…" className="h-10 w-full bg-transparent text-[14px] text-heading outline-none" />
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-info-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-fg/10 py-14 text-center text-ink-500">
          {rows.length === 0 ? `No ${def.label.toLowerCase()} yet. The website shows its built-in defaults until you add some.` : 'No matches.'}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-fg/5 bg-surface">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-fg/5 bg-surface-2 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                {def.imageField && <th className="px-4 py-3">Image</th>}
                <th className="px-4 py-3">{def.fields.find((f) => f.name === def.titleField)?.label ?? 'Title'}</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fg/5">
              {filtered.map((row) => {
                const state = isLive(row, def.scheduled);
                const img = def.imageField ? previewUrl(row[def.imageField] as string | null) : undefined;
                const path = def.publicPath?.(row);
                return (
                  <tr key={row.id} className="hover:bg-fg/[0.02]">
                    {def.imageField && (
                      <td className="px-4 py-3">
                        {img ? <img src={img} alt="" className="h-12 w-20 rounded-md object-cover" /> : <div className="h-12 w-20 rounded-md bg-canvas" />}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <p className="font-semibold text-heading">{String(row[def.titleField] ?? '(untitled)')}</p>
                      {def.subtitleField && row[def.subtitleField] ? (
                        <p className="line-clamp-1 text-[13px] text-ink-500">{String(row[def.subtitleField])}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          state.live ? 'border-success-500/20 bg-success-500/10 text-success-300' : 'border-fg/10 bg-fg/5 text-ink-400'
                        }`}
                      >
                        {state.live ? 'Live' : 'Not shown'}
                      </span>
                      {state.note && <p className="mt-1 text-xs text-ink-500">{state.note}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end space-x-1">
                        {path && state.live && (
                          <a href={`${WEBSITE_ORIGIN}${path}`} target="_blank" rel="noreferrer" title="View on website" className="rounded-lg p-2 text-ink-400 transition hover:bg-fg/5 hover:text-heading">
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                        <button onClick={() => void toggle(row)} title={row.status === 'ACTIVE' ? 'Hide' : 'Show'} className="rounded-lg p-2 text-ink-400 transition hover:bg-fg/5 hover:text-heading">
                          {row.status === 'ACTIVE' ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                        <button onClick={() => open(row)} title="Edit" className="rounded-lg p-2 text-ink-400 transition hover:bg-fg/5 hover:text-heading">
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => void remove(row)} title="Delete" className="rounded-lg p-2 text-ink-400 transition hover:bg-danger-500/10 hover:text-danger-400">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-fg/10 bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-fg/5 bg-surface-2 p-5">
              <h3 className="text-lg font-bold text-heading">{editing === 'new' ? `New ${def.singular}` : `Edit ${def.singular}`}</h3>
              <button onClick={() => setEditing(null)} className="text-2xl leading-none text-ink-400 transition hover:text-heading" aria-label="Close">
                &times;
              </button>
            </div>
            <form onSubmit={save} className="flex-1 space-y-5 overflow-y-auto p-5">
              {def.fields.map((f) => (
                <div key={f.name}>
                  <label className="mb-1.5 block text-sm font-medium text-ink-400">
                    {f.label}
                    {f.required && <span className="text-danger-400"> *</span>}
                  </label>
                  {renderField(f)}
                  {f.help && <p className="mt-1 text-xs text-ink-500">{f.help}</p>}
                </div>
              ))}
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-danger-500/20 bg-danger-500/10 p-3 text-sm text-danger-400">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {formError}
                </div>
              )}
              <div className="flex justify-end space-x-3 border-t border-fg/5 pt-4">
                <button type="button" onClick={() => setEditing(null)} className="px-5 py-2.5 font-medium text-ink-400 transition hover:text-heading">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-info-600 px-5 py-2.5 font-medium text-on-color transition hover:bg-info-700 disabled:opacity-50">
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
