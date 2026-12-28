import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, MessageCircle, Phone, RefreshCw, Search } from 'lucide-react';
import { PageJump } from '../../components/DataTable/PageJump';
import { useAuthStore } from '../../store/authStore';
import { INQUIRY_STATUS, INQUIRY_TYPES } from './websiteConfig';
import { inputClass, websiteApi } from './websiteApi';

type Inquiry = {
  id: string;
  type: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  message: string | null;
  details: Record<string, string | number | boolean | null> | null;
  branch_name: string | null;
  product_name: string | null;
  product_sku: string | null;
  source_page: string | null;
  status: string;
  staff_notes: string | null;
  created_at: string;
};
type ListResponse = { items: Inquiry[]; meta: { total: number; page: number; totalPages: number; counts: Record<string, number> } };

const DETAIL_LABELS: Record<string, string> = {
  preferredDate: 'Preferred date',
  preferredTime: 'Preferred time',
  purpose: 'Purpose',
  notes: 'Notes',
  jewelleryType: 'Jewellery type',
  budget: 'Budget',
  topic: 'Topic',
};

function statusBadge(status: string) {
  const s = INQUIRY_STATUS.find((x) => x.value === status);
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${s?.className ?? ''}`}>{s?.label ?? status}</span>;
}

/** Forms submitted on the website. Staff mark them Contacted / Closed and add notes. */
export function InquiriesInbox() {
  const token = useAuthStore((s) => s.token);
  const [status, setStatus] = useState('NEW');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Inquiry | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(page), limit: '25' });
    if (status) params.set('status', status);
    if (type) params.set('type', type);
    if (search) params.set('q', search);
    try {
      setData(await websiteApi<ListResponse>(`/inquiries?${params}`, token));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load inquiries');
    } finally {
      setLoading(false);
    }
  }, [page, status, type, search, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (id: string, body: Record<string, unknown>) => {
    setSaving(true);
    try {
      const updated = await websiteApi<Inquiry>(`/inquiries/${id}`, token, { method: 'PATCH', body: JSON.stringify(body) });
      setSelected((prev) => (prev && prev.id === id ? { ...prev, ...updated } : prev));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const counts = data?.meta.counts ?? {};

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {[{ value: '', label: 'All' }, ...INQUIRY_STATUS].map((s) => (
            <button
              key={s.value || 'all'}
              onClick={() => {
                setStatus(s.value);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1.5 text-[13px] transition ${status === s.value ? 'border-info-500 bg-info-500/10 text-info-300' : 'border-fg/10 text-ink-400 hover:text-heading'}`}
            >
              {s.label}
              {s.value && counts[s.value] !== undefined ? ` (${counts[s.value]})` : ''}
            </button>
          ))}
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className={`${inputClass} !w-auto`}>
            <option value="">All forms</option>
            {Object.entries(INQUIRY_TYPES).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(q.trim());
              setPage(1);
            }}
            className="flex flex-1 items-center gap-2 rounded-lg border border-fg/10 bg-canvas px-3"
          >
            <Search className="h-4 w-4 text-ink-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone, product…" className="h-9 w-full bg-transparent text-[14px] text-heading outline-none" />
          </form>
          <button onClick={() => void load()} title="Refresh" className="rounded-lg p-2 text-ink-400 hover:bg-fg/5 hover:text-heading">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-start space-x-3 rounded-xl border border-danger-500/20 bg-danger-500/10 p-4 text-danger-400">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-info-500" />
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-fg/10 py-14 text-center text-ink-500">No inquiries here.</div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-fg/5 bg-surface">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-fg/5 bg-surface-2 text-xs uppercase tracking-wide text-ink-500">
                <tr>
                  <th className="px-4 py-3">Received</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Form</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-fg/5">
                {data.items.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => {
                      setSelected(row);
                      setNotes(row.staff_notes ?? '');
                    }}
                    className={`cursor-pointer hover:bg-fg/[0.03] ${selected?.id === row.id ? 'bg-info-500/5' : ''}`}
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-ink-400">
                      {new Date(row.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-heading">{row.name || '-'}</p>
                      <p className="text-[13px] text-ink-500">{row.phone || row.email}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-300">
                      {INQUIRY_TYPES[row.type] ?? row.type}
                      {row.product_name && <p className="line-clamp-1 text-[13px] text-ink-500">{row.product_name}</p>}
                    </td>
                    <td className="px-4 py-3">{statusBadge(row.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.meta.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-fg/5 px-4 py-3 text-[13px] text-ink-400">
                <span>
                  <PageJump page={page} pageCount={data.meta.totalPages} onGo={setPage} /> · {data.meta.total} inquiries
                </span>
                <div className="space-x-2">
                  <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-md border border-fg/10 px-3 py-1 disabled:opacity-40">Previous</button>
                  <button disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-md border border-fg/10 px-3 py-1 disabled:opacity-40">Next</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="h-fit rounded-xl border border-fg/5 bg-surface p-5 lg:sticky lg:top-20">
        {!selected ? (
          <p className="text-ink-500">Select an inquiry to see the details.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-semibold text-heading">{selected.name || 'No name'}</p>
                <p className="text-[13px] text-ink-500">{INQUIRY_TYPES[selected.type] ?? selected.type} · {new Date(selected.created_at).toLocaleString('en-IN')}</p>
              </div>
              {statusBadge(selected.status)}
            </div>
            {selected.phone && (
              <div className="flex gap-2">
                <a href={`tel:+91${selected.phone}`} className="inline-flex items-center gap-1.5 rounded-lg border border-fg/10 px-3 py-1.5 text-[13px] text-heading hover:bg-fg/5">
                  <Phone className="h-4 w-4" /> +91 {selected.phone}
                </a>
                <a href={`https://wa.me/91${selected.phone}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-success-500/30 px-3 py-1.5 text-[13px] text-success-300 hover:bg-success-500/10">
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </a>
              </div>
            )}
            <dl className="space-y-2 text-[13px]">
              {[
                ['Email', selected.email],
                ['Product', selected.product_name ? `${selected.product_name}${selected.product_sku ? ` (${selected.product_sku})` : ''}` : null],
                ['Showroom', selected.branch_name],
                ...Object.entries(selected.details ?? {}).map(([k, v]) => [DETAIL_LABELS[k] ?? k, v === null ? null : String(v)]),
                ['Page', selected.source_page],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={String(k)}>
                    <dt className="text-ink-500">{k}</dt>
                    <dd className="break-words text-ink-200">{String(v)}</dd>
                  </div>
                ))}
            </dl>
            {selected.message && <p className="whitespace-pre-line rounded-lg bg-canvas p-3 text-[13px] text-ink-200">{selected.message}</p>}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-ink-400">Staff notes</label>
              <textarea className={`${inputClass} h-24`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Called, visiting on Friday" />
              <button disabled={saving} onClick={() => void update(selected.id, { staff_notes: notes })} className="mt-2 rounded-lg bg-surface-2 px-3 py-1.5 text-[13px] text-heading hover:bg-surface-3 disabled:opacity-50">
                Save notes
              </button>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-fg/5 pt-4">
              {INQUIRY_STATUS.filter((s) => s.value !== selected.status).map((s) => (
                <button key={s.value} disabled={saving} onClick={() => void update(selected.id, { status: s.value })} className="rounded-lg border border-fg/10 px-3 py-1.5 text-[13px] text-ink-300 hover:bg-fg/5 disabled:opacity-50">
                  Mark {s.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
