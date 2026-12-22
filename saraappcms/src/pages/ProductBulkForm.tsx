import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { ProductPhotos, type PhotoGroup } from '../components/ProductPhotos';
import { PurityInput } from '../components/PurityInput';
import { SearchableMultiSelect } from '../components/SearchableMultiSelect';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { API_BASE, apiRequest } from '../utils/api';
import { DIAMOND_QUALITIES, purityForMaterial } from '../utils/liveRates';
import type { Photo } from '../utils/photoList';
import { PRODUCT_TYPES, SOLD_OUT_CHOICES } from '../utils/productOptions';
import {
  MAX_FEATURED,
  MAX_ROWS,
  blankRow,
  blankSubItem,
  checkRows,
  copyRow,
  isBlank,
  labourAtTodaysRate,
  lessWeight,
  needsPhoto,
  netWeight,
  previewBody,
  restoreRow,
  rowName,
  rowPayload,
  type BulkRow,
  type LabourType,
  type SharedSettings,
  type SubItem,
  type SubItemType,
} from '../utils/bulkProducts';

interface Preview {
  price: number;
  gst_rate: number;
  metal_rate: number | null;
  rate_missing?: string;
  making_source?: 'PRODUCT' | 'RULE' | 'DEFAULT' | 'NONE';
  price_breakup: { gold: number; diamond: number; making: number; stone: number; other: number; subtotal: number; discount: number; gst: number; total: number };
}

interface Option {
  id: string;
  name: string;
}

interface SavedProduct extends Option {
  sku: string;
  status: string;
  is_featured: boolean;
}

const DRAFT_KEY = 'sara-bulk-products-draft';
const STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'INACTIVE', label: 'Inactive' },
];
const START_SETTINGS: SharedSettings = {
  category_id: '',
  collection_id: '',
  status: 'ACTIVE',
  on_website_app: false,
  branch_ids: [],
  product_type: 'JEWELLERY',
  brand: '',
  sold_out_display: '',
};

const cell =
  'w-full h-8 bg-canvas border border-fg/10 rounded px-2 text-[13px] text-heading focus:border-info-500 focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed';
/** Looks like the dropdowns with search */
const tallCell = `${cell} !h-[42px] !rounded-lg`;
const amount = 'px-2 py-1 text-right whitespace-nowrap tabular-nums';
const head = 'px-2 py-2 text-left font-medium whitespace-nowrap';
const headRight = 'px-2 py-2 text-right font-medium whitespace-nowrap';
const inr = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const listOf = <T extends Option = Option>(json: unknown): T[] => {
  let data = json;
  while (data && !Array.isArray(data)) data = (data as { data?: unknown }).data;
  return (data as T[]) ?? [];
};

/** An unfinished table is kept in this browser, so leaving the page by mistake loses nothing. */
function readDraft(): { rows: BulkRow[]; shared: SharedSettings } | null {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    return Array.isArray(draft?.rows) && draft.rows.length > 0 && draft.shared ? { rows: draft.rows.map(restoreRow), shared: draft.shared } : null;
  } catch {
    return null;
  }
}

/** Live price of one row from the same pricing engine as the website. */
function useRowPreview(body: ReturnType<typeof previewBody>, token: string | null, onPreview: (preview: Preview | null) => void) {
  const request = body ? JSON.stringify(body) : '';
  useEffect(() => {
    if (!request || !token) {
      onPreview(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const json = await apiRequest<{ data?: Preview } & Preview>('/pricing/product-preview', token, { method: 'POST', body: request });
        if (!cancelled) onPreview(json.data ?? json);
      } catch {
        if (!cancelled) onPreview(null); // no old price next to new weights
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [request, token, onPreview]);
}

interface RowProps {
  row: BulkRow;
  index: number;
  shared: SharedSettings;
  selected: boolean;
  problems?: string[];
  preview?: Preview | null;
  canCopy: boolean;
  onSelect: (key: string) => void;
  onChange: (key: string, patch: Partial<BulkRow>) => void;
  onPreview: (key: string, preview: Preview | null) => void;
  onCopy: (key: string) => void;
  onRemove: (key: string) => void;
}

function ItemRow({ row, index, shared, selected, problems, preview, canCopy, onSelect, onChange, onPreview, onCopy, onRemove }: RowProps) {
  const { token } = useAuthStore();
  const { key } = row;
  const receive = useCallback((p: Preview | null) => onPreview(key, p), [key, onPreview]);
  useRowPreview(previewBody(row, shared), token, receive);

  const set = (patch: Partial<BulkRow>) => onChange(key, patch);
  const n = index + 1;
  const priced = preview && !preview.rate_missing ? preview : null;
  const b = priced?.price_breakup;
  const text = (field: 'sku' | 'huid' | 'item' | 'sub_item' | 'size' | 'design_code', label: string) => (
    <td className="px-1 py-1">
      <input data-col={field} type="text" aria-label={`${label}, row ${n}`} value={row[field]} onChange={(e) => set({ [field]: e.target.value })} className={cell} />
    </td>
  );

  return (
    <>
      <tr
        data-row={index}
        onFocus={() => onSelect(key)}
        onClick={() => onSelect(key)}
        className={`border-t border-fg/5 ${problems ? 'bg-danger-500/10' : selected ? 'bg-info-500/10' : ''}`}
      >
        <td className="px-2 py-1 text-ink-400 text-right">{n}</td>
        {text('sku', 'Tag No')}
        {text('huid', 'HUID')}
        {text('item', 'Item')}
        {text('sub_item', 'Sub Item Name')}
        {text('size', 'Size')}
        {text('design_code', 'Design Code')}
        <td className="px-1 py-1">
          <select data-col="material" aria-label={`Metal, row ${n}`} value={row.material} onChange={(e) => set({ material: e.target.value, purity: purityForMaterial(e.target.value, row.purity) })} className={cell}>
            <option value="GOLD">Gold</option>
            <option value="SILVER">Silver</option>
            <option value="PLATINUM">Platinum</option>
          </select>
        </td>
        <td className="px-1 py-1">
          <PurityInput material={row.material} value={row.purity} placeholder="22K" onChange={(purity) => set({ purity })} className={cell} />
        </td>
        <td className="px-1 py-1">
          <input data-col="gross" type="number" step="0.001" min="0" aria-label={`Gross weight, row ${n}`} value={row.gross} onChange={(e) => set({ gross: e.target.value })} className={`${cell} text-right`} />
        </td>
        <td className={`${amount} text-ink-400`}>{lessWeight(row).toFixed(3)}</td>
        <td className={`${amount} text-heading`}>{Math.max(netWeight(row), 0).toFixed(3)}</td>
        <td className={amount}>{priced?.metal_rate ? inr(priced.metal_rate) : '–'}</td>
        <td className="px-1 py-1">
          <select
            data-col="labour_type"
            aria-label={`Labour rate type, row ${n}`}
            value={row.labour_type}
            onChange={(e) => {
              const labour_type = e.target.value as LabourType;
              const start = labour_type === 'FIXED' && !row.labour_fixed ? labourAtTodaysRate(row, priced?.metal_rate) : '';
              set({ labour_type, ...(start ? { labour_fixed: start } : {}) });
            }}
            className={cell}
          >
            <option value="PERCENT">% of Amount</option>
            <option value="FIXED">Fixed</option>
          </select>
        </td>
        <td className="px-1 py-1">
          {row.labour_type === 'PERCENT' ? (
            <input data-col="labour" type="number" step="0.01" min="0" placeholder="%" aria-label={`Labour percent, row ${n}`} value={row.labour_percent} onChange={(e) => set({ labour_percent: e.target.value })} className={`${cell} text-right`} />
          ) : (
            <input data-col="labour" type="number" step="0.01" min="0" placeholder="₹" aria-label={`Labour in rupees, row ${n}`} value={row.labour_fixed} onChange={(e) => set({ labour_fixed: e.target.value })} className={`${cell} text-right`} />
          )}
        </td>
        <td className={amount} title={priced && priced.making_source !== 'PRODUCT' ? 'No labour typed: taken from Pricing Rules or Settings' : undefined}>
          {b ? inr(b.making) : '–'}
          {b && b.making > 0 && priced?.making_source !== 'PRODUCT' && <span className="text-warning-400"> *</span>}
        </td>
        <td className={amount}>{b ? inr(b.stone + b.other + b.diamond) : '–'}</td>
        <td className={`${amount} text-heading font-semibold`}>{b ? inr(b.subtotal - b.discount) : '–'}</td>
        <td className={amount}>{b ? inr(b.gst) : '–'}</td>
        <td className={`${amount} text-gold-400 font-bold`}>{priced ? inr(priced.price) : '–'}</td>
        <td className="px-1 py-1 whitespace-nowrap">
          <button type="button" disabled={!canCopy} onClick={(e) => { e.stopPropagation(); onCopy(key); }} aria-label={`Copy row ${n}`} title="Copy row" className="p-1.5 text-ink-400 hover:text-heading rounded hover:bg-fg/5 disabled:opacity-40">
            <Copy className="w-4 h-4" />
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(key); }} aria-label={`Remove row ${n}`} title="Remove row" className="p-1.5 text-danger-400 rounded hover:bg-danger-500/20">
            <Trash2 className="w-4 h-4" />
          </button>
        </td>
      </tr>
      {(problems || preview?.rate_missing) && (
        <tr className={problems ? 'bg-danger-500/10' : ''}>
          <td />
          <td colSpan={19} className={`px-2 pb-2 text-xs ${problems ? 'text-danger-400' : 'text-warning-400'}`}>
            {problems ? problems.join(' • ') : preview?.rate_missing}
          </td>
        </tr>
      )}
    </>
  );
}

/** The calculation of the chosen row, step by step. */
function RowPrice({ row, index, preview }: { row: BulkRow; index: number; preview?: Preview | null }) {
  if (!preview || preview.rate_missing) return null;
  const b = preview.price_breakup;
  const steps: Array<[string, number]> = [
    [`${row.material.charAt(0)}${row.material.slice(1).toLowerCase()} (${netWeight(row).toFixed(3)} g × ${inr(preview.metal_rate ?? 0)})`, b.gold],
    ...(b.diamond ? [['Diamond', b.diamond] as [string, number]] : []),
    [`Labour${preview.making_source !== 'PRODUCT' ? ' (default)' : row.labour_type === 'FIXED' ? ' (Fixed)' : ` (${row.labour_percent || 0}%)`}`, b.making],
    ['Other amount', b.stone + b.other],
    ...(b.discount ? [['Discount', -b.discount] as [string, number]] : []),
    ['Total without GST', b.subtotal - b.discount],
    [`GST ${preview.gst_rate}%`, b.gst],
  ];
  return (
    <dl aria-label={`Price of row ${index + 1}`} className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3 bg-canvas border border-gold-500/25 rounded-xl px-4 py-3 text-sm">
      <div className="text-gold-400 font-bold">Row {index + 1}{row.sku && ` • ${row.sku}`}</div>
      {steps.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-ink-400">{label}</dt>
          <dd className="text-heading font-semibold tabular-nums">₹{inr(value)}</dd>
        </div>
      ))}
      <div>
        <dt className="text-xs text-ink-400">Total with GST</dt>
        <dd className="text-gold-400 font-bold text-base tabular-nums">₹{inr(preview.price)}</dd>
      </div>
    </dl>
  );
}

export default function ProductBulkForm() {
  const { token } = useAuthStore();
  const navigate = useNavigate();
  const { branches } = useSyncedBranches();
  const [draft] = useState(readDraft);
  const [rows, setRows] = useState<BulkRow[]>(() => draft?.rows ?? [blankRow()]);
  const [shared, setShared] = useState<SharedSettings>(() => ({ ...START_SETTINGS, ...draft?.shared }));
  const [selectedKey, setSelectedKey] = useState(() => rows[0].key);
  const [previews, setPreviews] = useState<Record<string, Preview | null>>({});
  const [problems, setProblems] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [categories, setCategories] = useState<Option[]>([]);
  const [collections, setCollections] = useState<Option[]>([]);
  const [products, setProducts] = useState<SavedProduct[]>([]);
  const tableRef = useRef<HTMLTableElement>(null);
  const focusCell = useRef<{ row: number; col: string } | null>(null);

  const selected = rows.find((r) => r.key === selectedKey) ?? rows[0];
  const selectedIndex = rows.indexOf(selected);
  const filled = useMemo(() => rows.filter((r) => !isBlank(r)), [rows]);
  const featuredNow = products.filter((p) => p.is_featured).length;
  const homepageFull = featuredNow + rows.filter((r) => r.is_featured).length >= MAX_FEATURED;
  const recommendable = useMemo(() => products.filter((p) => p.status === 'ACTIVE').map((p) => ({ id: p.id, name: `${p.name} (${p.sku})` })), [products]);

  /** For the recommended products and the number of products on the homepage */
  const loadProducts = useCallback(async () => {
    if (!token) return;
    try {
      setProducts(listOf<SavedProduct>(await apiRequest('/admin/products?limit=10000', token)));
    } catch {
      setMessage({ text: 'The saved products could not be loaded. Please refresh the page.', ok: false });
    }
  }, [token]);

  useEffect(() => {
    const timer = setTimeout(() => void loadProducts(), 0);
    return () => clearTimeout(timer);
  }, [loadProducts]);

  useEffect(() => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    Promise.all([fetch(`${API_BASE}/admin/categories`, { headers }).then((r) => r.json()), fetch(`${API_BASE}/collections`).then((r) => r.json())])
      .then(([cats, cols]) => {
        setCategories(listOf(cats));
        setCollections(listOf(cols));
      })
      .catch(() => setMessage({ text: 'Categories could not be loaded. Please refresh the page.', ok: false }));
  }, [token]);

  useEffect(() => {
    try {
      if (rows.every(isBlank)) localStorage.removeItem(DRAFT_KEY);
      else localStorage.setItem(DRAFT_KEY, JSON.stringify({ rows, shared }));
    } catch {
      // Storage is full or blocked: the table still works, only without a draft
    }
  }, [rows, shared]);

  useEffect(() => {
    const target = focusCell.current;
    if (!target) return;
    focusCell.current = null;
    tableRef.current?.querySelector<HTMLElement>(`[data-row="${target.row}"] [data-col="${target.col}"]`)?.focus();
  }, [rows]);

  const clearProblems = (key: string) =>
    setProblems((prev) => {
      if (!prev[key]) return prev;
      const { [key]: _done, ...rest } = prev;
      return rest;
    });

  const changeRow = (key: string, patch: Partial<BulkRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    clearProblems(key);
    setMessage(null);
  };

  const receivePreview = useCallback((key: string, preview: Preview | null) => setPreviews((prev) => (prev[key] === preview ? prev : { ...prev, [key]: preview })), []);

  const addRows = (count: number, col = 'sku') => {
    const room = Math.min(count, MAX_ROWS - rows.length);
    if (room <= 0) {
      setMessage({ text: `One table can hold ${MAX_ROWS} items. Please save these first.`, ok: false });
      return;
    }
    const last = rows[rows.length - 1];
    const added = Array.from({ length: room }, () => blankRow(last));
    focusCell.current = { row: rows.length, col };
    setRows([...rows, ...added]);
    setSelectedKey(added[0].key);
  };

  const duplicate = (key: string) => {
    const i = rows.findIndex((r) => r.key === key);
    const copy = copyRow(rows[i]);
    focusCell.current = { row: i + 1, col: 'sku' };
    setRows([...rows.slice(0, i + 1), copy, ...rows.slice(i + 1)]);
    setSelectedKey(copy.key);
    setPreviews((prev) => ({ ...prev, [copy.key]: prev[key] ?? null }));
  };

  const remove = (key: string) => {
    const row = rows.find((r) => r.key === key);
    if (row && !isBlank(row) && !window.confirm(`Remove row ${rows.indexOf(row) + 1}${row.sku ? ` (${row.sku})` : ''}?`)) return;
    const rest = rows.filter((r) => r.key !== key);
    setRows(rest.length ? rest : [blankRow()]);
    clearProblems(key);
  };

  const clearAll = () => {
    if (filled.length && !window.confirm(`Remove all ${filled.length} items from this table? They are not saved yet.`)) return;
    const row = blankRow();
    setRows([row]);
    setSelectedKey(row.key);
    setProblems({});
    setMessage(null);
  };

  /** Enter goes to the same column in the next row, and makes that row when it is the last one. */
  const onTableKeyDown = (e: KeyboardEvent<HTMLTableElement>) => {
    const target = e.target as HTMLElement;
    const col = target.dataset.col;
    if (e.key !== 'Enter' || !col || target.tagName !== 'INPUT') return;
    e.preventDefault();
    const row = Number(target.closest('tr')?.dataset.row);
    if (row + 1 >= rows.length) addRows(1, col);
    else tableRef.current?.querySelector<HTMLElement>(`[data-row="${row + 1}"] [data-col="${col}"]`)?.focus();
  };

  const changeSub = (sub: SubItem, patch: Partial<SubItem>) =>
    changeRow(selected.key, { subItems: selected.subItems.map((s) => (s.key === sub.key ? { ...s, ...patch } : s)) });

  /** Photos belong to the row they were added for, even if another row is chosen meanwhile. */
  const changePhotos = (key: string, group: PhotoGroup, change: (photos: Photo[]) => Photo[]) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, [group]: change(r[group]) } : r)));

  const save = async () => {
    if (!filled.length) {
      setMessage({ text: 'Please fill at least one row.', ok: false });
      return;
    }
    const found = checkRows(rows, featuredNow);
    setProblems(found);
    const wrong = Object.keys(found).length;
    if (wrong) {
      setSelectedKey(rows.find((r) => found[r.key])!.key);
      setMessage({ text: `Nothing was saved. Please correct the ${wrong === 1 ? 'red row' : `${wrong} red rows`}.`, ok: false });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE}/admin/products/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ products: filled.map((r) => rowPayload(r, shared)) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const wrongRows = (json.rows ?? []) as Array<{ index: number; message: string }>;
        const byKey: Record<string, string[]> = {};
        for (const w of wrongRows) (byKey[filled[w.index].key] ??= []).push(w.message);
        setProblems(byKey);
        if (wrongRows.length) setSelectedKey(filled[wrongRows[0].index].key);
        setMessage({ text: wrongRows.length ? 'Nothing was saved. Please correct the red rows.' : json.message || 'Could not save. Please try again.', ok: false });
        return;
      }
      const row = blankRow(rows[rows.length - 1]);
      const waiting = filled.filter((r) => needsPhoto(r, shared)).length;
      setRows([row]);
      setSelectedKey(row.key);
      setPreviews({});
      setMessage({
        text: `${filled.length} ${filled.length === 1 ? 'product' : 'products'} saved.${waiting ? ` ${waiting} without a website photo: not on the website and app until you add one.` : ''} You can add the next items now.`,
        ok: true,
      });
      void loadProducts();
    } catch {
      setMessage({ text: 'The server could not be reached. Your table is still here; please try again.', ok: false });
    } finally {
      setSaving(false);
    }
  };

  const sum = (pick: (p: Preview) => number) => filled.reduce((t, r) => t + (previews[r.key] && !previews[r.key]!.rate_missing ? pick(previews[r.key]!) : 0), 0);
  const unpriced = filled.filter((r) => !previews[r.key] || previews[r.key]!.rate_missing).length;
  const gstRates = [...new Set(filled.flatMap((r) => (previews[r.key] ? [previews[r.key]!.gst_rate] : [])))];
  const usesDefaultLabour = filled.some((r) => previews[r.key] && !previews[r.key]!.rate_missing && previews[r.key]!.making_source !== 'PRODUCT' && previews[r.key]!.price_breakup.making > 0);

  return (
    <div className="pb-8">
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <button type="button" onClick={() => navigate('/products')} aria-label="Back to products" className="p-2 text-ink-400 hover:text-heading bg-surface rounded-lg border border-fg/5">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <h2 className="text-[20px] font-semibold text-heading mb-1">Add Multiple Products</h2>
          <p className="text-ink-400">One row is one product. All rows are saved together.</p>
        </div>
        <button type="button" onClick={clearAll} className="px-4 py-2 text-ink-400 hover:text-heading">Clear table</button>
      </div>

      <fieldset disabled={saving} className="space-y-6 min-w-0">
        <section className="bg-surface border border-fg/5 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-heading mb-3">Same for all rows</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 min-[100rem]:grid-cols-6 gap-4">
            <div>
              <span className="block text-xs text-ink-400 mb-1">Category</span>
              <SearchableMultiSelect options={categories} selectedIds={shared.category_id ? [shared.category_id] : []} onChange={(ids) => setShared({ ...shared, category_id: ids[0] ?? '' })} placeholder="Select Category..." label="Category" multiSelect={false} />
            </div>
            <div>
              <span className="block text-xs text-ink-400 mb-1">Collection</span>
              <SearchableMultiSelect options={collections} selectedIds={shared.collection_id ? [shared.collection_id] : []} onChange={(ids) => setShared({ ...shared, collection_id: ids[0] ?? '' })} placeholder="Select Collection..." label="Collection" multiSelect={false} />
            </div>
            <div className="sm:col-span-2">
              <span className="block text-xs text-ink-400 mb-1">Stores</span>
              <SearchableMultiSelect options={branches} selectedIds={shared.branch_ids} onChange={(branch_ids) => setShared({ ...shared, branch_ids })} placeholder="Select Stores..." label="Stores" />
            </div>
            <label className="block text-xs text-ink-400">
              <span className="block mb-1">Status</span>
              <select value={shared.status} onChange={(e) => setShared({ ...shared, status: e.target.value })} className={tallCell}>
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <label className="block text-xs text-ink-400">
              <span className="block mb-1">Show on website / app</span>
              <select value={shared.on_website_app ? 'YES' : 'NO'} onChange={(e) => setShared({ ...shared, on_website_app: e.target.value === 'YES' })} className={tallCell}>
                <option value="NO">No</option>
                <option value="YES">Yes</option>
              </select>
            </label>
            <label className="block text-xs text-ink-400">
              <span className="block mb-1">Product Type</span>
              <select value={shared.product_type} onChange={(e) => setShared({ ...shared, product_type: e.target.value })} className={tallCell}>
                {PRODUCT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className="block text-xs text-ink-400">
              <span className="block mb-1">Brand</span>
              <input type="text" maxLength={80} value={shared.brand} onChange={(e) => setShared({ ...shared, brand: e.target.value })} className={tallCell} />
            </label>
            <label className="block text-xs text-ink-400">
              <span className="block mb-1">When sold out (tagged products)</span>
              <select value={shared.sold_out_display} onChange={(e) => setShared({ ...shared, sold_out_display: e.target.value })} className={tallCell}>
                {SOLD_OUT_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
          </div>
        </section>

        <section className="bg-surface border border-fg/5 rounded-2xl p-5">
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <h3 className="text-sm font-bold text-heading flex-1">Items ({filled.length})</h3>
            <button type="button" onClick={() => addRows(5)} className="px-3 py-1.5 border border-fg/10 text-heading rounded-lg hover:bg-fg/5 text-sm">Add 5 rows</button>
            <button type="button" onClick={() => addRows(1)} className="flex items-center gap-2 px-3 py-1.5 bg-info-500/10 text-info-400 rounded-lg hover:bg-info-500/20 text-sm font-medium">
              <Plus className="w-4 h-4" /> Add row
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-fg/5">
            <table ref={tableRef} onKeyDown={onTableKeyDown} className="w-full min-w-[1870px] text-[13px] text-ink-300">
              <thead className="text-xs text-ink-400">
                <tr>
                  <th className={headRight}>No.</th>
                  <th className={`${head} w-[120px]`}>Tag No / SKU *</th>
                  <th className={`${head} w-[95px]`}>HUID</th>
                  <th className={`${head} w-[130px]`}>Item *</th>
                  <th className={`${head} w-[120px]`}>Sub Item Name</th>
                  <th className={`${head} w-[70px]`}>Size</th>
                  <th className={`${head} w-[100px]`}>Design Code</th>
                  <th className={`${head} w-[100px]`}>Metal</th>
                  <th className={`${head} w-[95px]`}>Purity *</th>
                  <th className={`${headRight} w-[90px]`}>Gross Wt *</th>
                  <th className={headRight}>Less Wt</th>
                  <th className={headRight}>Net Wt</th>
                  <th className={headRight}>Rate / g</th>
                  <th className={`${head} w-[125px]`}>Labour Rate Type</th>
                  <th className={`${headRight} w-[95px]`}>Labour</th>
                  <th className={headRight}>Labour Amt</th>
                  <th className={headRight}>Other Amt</th>
                  <th className={headRight}>Total (no GST)</th>
                  <th className={headRight}>GST{gstRates.length === 1 ? ` ${gstRates[0]}%` : ''}</th>
                  <th className={headRight}>Total + GST</th>
                  <th className={head} aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <ItemRow
                    key={row.key}
                    row={row}
                    index={i}
                    shared={shared}
                    selected={row.key === selected.key}
                    problems={problems[row.key]}
                    preview={previews[row.key]}
                    canCopy={rows.length < MAX_ROWS}
                    onSelect={setSelectedKey}
                    onChange={changeRow}
                    onPreview={receivePreview}
                    onCopy={duplicate}
                    onRemove={remove}
                  />
                ))}
              </tbody>
              <tfoot className="border-t border-fg/10 text-heading font-semibold">
                <tr>
                  <td colSpan={9} className="px-2 py-2">Total{unpriced > 0 && <span className="font-normal text-ink-400"> ({unpriced} without a price yet)</span>}</td>
                  <td className={amount}>{filled.reduce((t, r) => t + (Number(r.gross) || 0), 0).toFixed(3)}</td>
                  <td className={amount}>{filled.reduce((t, r) => t + lessWeight(r), 0).toFixed(3)}</td>
                  <td className={amount}>{filled.reduce((t, r) => t + Math.max(netWeight(r), 0), 0).toFixed(3)}</td>
                  <td colSpan={3} />
                  <td className={amount}>{inr(sum((p) => p.price_breakup.making))}</td>
                  <td className={amount}>{inr(sum((p) => p.price_breakup.stone + p.price_breakup.other + p.price_breakup.diamond))}</td>
                  <td className={amount}>{inr(sum((p) => p.price_breakup.subtotal - p.price_breakup.discount))}</td>
                  <td className={amount}>{inr(sum((p) => p.price_breakup.gst))}</td>
                  <td className={`${amount} text-gold-400`}>{inr(sum((p) => p.price))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-2 text-xs text-ink-500">
            % of Amount: labour changes when the Live Rate changes. Fixed: labour stays at the rupees typed here. Press Enter to go to the next row.
            {usesDefaultLabour && <span className="text-warning-400"> * No labour typed, so it comes from Pricing Rules or Settings.</span>}
          </p>
          <RowPrice row={selected} index={selectedIndex} preview={previews[selected.key]} />
        </section>

        <section className="bg-surface border border-fg/5 rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-bold text-heading flex-1">
              Sub-items of row {selectedIndex + 1}{selected.sku && ` • ${selected.sku}`}
            </h3>
            <button type="button" onClick={() => changeRow(selected.key, { subItems: [...selected.subItems, blankSubItem()] })} className="flex items-center gap-2 px-3 py-1.5 bg-info-500/10 text-info-400 rounded-lg hover:bg-info-500/20 text-sm font-medium">
              <Plus className="w-4 h-4" /> Add sub-item
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-fg/5">
            <table className="w-full min-w-[820px] text-[13px] text-ink-300">
              <thead className="text-xs text-ink-400">
                <tr>
                  <th className={headRight}>No.</th>
                  <th className={`${head} w-[120px]`}>Type</th>
                  <th className={head}>Item Name</th>
                  <th className={`${head} w-[120px]`}>Diamond Quality</th>
                  <th className={head}>Less from net</th>
                  <th className={`${headRight} w-[130px]`}>Weight</th>
                  <th className={`${headRight} w-[130px]`}>Amount ₹</th>
                  <th className={`${headRight} w-[130px]`}>Labour ₹</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {selected.subItems.map((s, i) => {
                  const diamond = s.type === 'DIAMOND';
                  const n = i + 1;
                  return (
                    <tr key={s.key} className="border-t border-fg/5">
                      <td className="px-2 py-1 text-right text-ink-400">{n}</td>
                      <td className="px-1 py-1">
                        <select aria-label={`Type, sub-item ${n}`} value={s.type} onChange={(e) => changeSub(s, { type: e.target.value as SubItemType })} className={cell}>
                          <option value="STONE">Stone</option>
                          <option value="DIAMOND">Diamond</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </td>
                      <td className="px-1 py-1"><input type="text" aria-label={`Name, sub-item ${n}`} placeholder="e.g. SPRING" value={s.name} onChange={(e) => changeSub(s, { name: e.target.value })} className={cell} /></td>
                      <td className="px-1 py-1">
                        <select aria-label={`Diamond quality, sub-item ${n}`} disabled={!diamond} value={s.quality} onChange={(e) => changeSub(s, { quality: e.target.value })} className={cell}>
                          <option value="">{diamond ? 'Standard' : '–'}</option>
                          {DIAMOND_QUALITIES.map((q) => <option key={q} value={q}>{q}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1"><input type="checkbox" aria-label={`Less from net weight, sub-item ${n}`} checked={s.less} onChange={(e) => changeSub(s, { less: e.target.checked })} className="w-4 h-4" /></td>
                      <td className="px-1 py-1">
                        <div className="flex items-center gap-1">
                          <input type="number" step="0.001" min="0" aria-label={`Weight, sub-item ${n}`} value={s.weight} onChange={(e) => changeSub(s, { weight: e.target.value })} className={`${cell} text-right`} />
                          <span className="text-xs text-ink-500 w-4">{diamond ? 'ct' : 'g'}</span>
                        </div>
                      </td>
                      <td className="px-1 py-1">
                        <input type="number" step="0.01" min="0" disabled={diamond} aria-label={`Amount, sub-item ${n}`} placeholder={diamond ? 'Live Rate' : ''} value={diamond ? '' : s.amount} onChange={(e) => changeSub(s, { amount: e.target.value })} className={`${cell} text-right`} />
                      </td>
                      <td className="px-1 py-1"><input type="number" step="0.01" min="0" aria-label={`Labour, sub-item ${n}`} value={s.labour} onChange={(e) => changeSub(s, { labour: e.target.value })} className={`${cell} text-right`} /></td>
                      <td className="px-1 py-1 text-right">
                        <button type="button" onClick={() => changeRow(selected.key, { subItems: selected.subItems.filter((x) => x.key !== s.key) })} aria-label={`Remove sub-item ${n}`} className="p-1.5 text-danger-400 rounded hover:bg-danger-500/20">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {selected.subItems.length === 0 && <p className="text-center py-4 text-ink-500 text-sm">No sub-items. Add spring, stones or diamonds here if this item has them.</p>}
          </div>

          <div className="pt-4 border-t border-fg/5">
            <h3 className="text-sm font-bold text-heading mb-3">Photos and other details of row {selectedIndex + 1}</h3>
            <div className="mb-5">
              <ProductPhotos
                key={selected.key}
                photos={selected}
                onChange={(group, change) => changePhotos(selected.key, group, change)}
                onBusy={(step) => {
                  setUploading((n) => n + step);
                  if (step > 0) setMessage(null);
                }}
                onError={(text) => setMessage({ text, ok: false })}
                websiteNote={!isBlank(selected) && needsPhoto(selected, shared) && 'No photo yet. This product is shown on the website and app only after you add one.'}
              />
            </div>
            {/* In this order every row is full with 6, 4 and 2 columns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 min-[100rem]:grid-cols-6 gap-4 text-xs text-ink-400">
              <label className="sm:col-span-2">
                <span className="block mb-1">Name on website</span>
                <input type="text" placeholder={rowName({ ...selected, name: '' })} value={selected.name} onChange={(e) => changeRow(selected.key, { name: e.target.value })} className={tallCell} />
              </label>
              <label>
                <span className="block mb-1">Counter Name</span>
                <input type="text" value={selected.counter} onChange={(e) => changeRow(selected.key, { counter: e.target.value })} className={tallCell} />
              </label>
              <label>
                <span className="block mb-1">Tag Date</span>
                <input type="date" value={selected.tag_date} onChange={(e) => changeRow(selected.key, { tag_date: e.target.value })} className={tallCell} />
              </label>
              <label>
                <span className="block mb-1">Product Type</span>
                <select value={selected.product_type ?? ''} onChange={(e) => changeRow(selected.key, { product_type: e.target.value || null })} className={tallCell}>
                  <option value="">Same for all</option>
                  {PRODUCT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>
              <label>
                <span className="block mb-1">Brand</span>
                <input type="text" maxLength={80} placeholder={shared.brand || 'Same for all'} value={selected.brand} onChange={(e) => changeRow(selected.key, { brand: e.target.value })} className={tallCell} />
              </label>

              <label>
                <span className="block mb-1">Category</span>
                <select value={selected.category_id ?? ''} onChange={(e) => changeRow(selected.key, { category_id: e.target.value || null })} className={tallCell}>
                  <option value="">Same for all</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label>
                <span className="block mb-1">Collection</span>
                <select value={selected.collection_id ?? ''} onChange={(e) => changeRow(selected.key, { collection_id: e.target.value || null })} className={tallCell}>
                  <option value="">Same for all</option>
                  {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label>
                <span className="block mb-1">Store</span>
                <select
                  value={selected.branch_ids?.[0] ?? ''}
                  onChange={(e) => changeRow(selected.key, { branch_ids: e.target.value ? [e.target.value] : null })}
                  className={tallCell}
                >
                  <option value="">Same for all</option>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
              <label>
                <span className="block mb-1">Status</span>
                <select value={selected.status ?? ''} onChange={(e) => changeRow(selected.key, { status: e.target.value || null })} className={tallCell}>
                  <option value="">Same for all</option>
                  {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
              <label>
                <span className="block mb-1">Show on website / app</span>
                <select
                  value={selected.on_website_app === null ? '' : selected.on_website_app ? 'YES' : 'NO'}
                  onChange={(e) => changeRow(selected.key, { on_website_app: e.target.value === '' ? null : e.target.value === 'YES' })}
                  className={tallCell}
                >
                  <option value="">Same for all</option>
                  <option value="YES">Yes</option>
                  <option value="NO">No</option>
                </select>
              </label>
              <label>
                <span className="block mb-1">When sold out (tagged products)</span>
                <select
                  value={selected.sold_out_display ?? 'SAME'}
                  onChange={(e) => changeRow(selected.key, { sold_out_display: e.target.value === 'SAME' ? null : e.target.value })}
                  className={tallCell}
                >
                  <option value="SAME">Same for all</option>
                  {SOLD_OUT_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </label>

              <label className="sm:col-span-2">
                <span className="block mb-1">Short Description</span>
                <textarea rows={2} value={selected.short_description} onChange={(e) => changeRow(selected.key, { short_description: e.target.value })} className={`${cell} block py-2 !h-auto !rounded-lg min-h-[42px] field-sizing-content`} />
              </label>
              <label>
                <span className="block mb-1">Search Keywords</span>
                <input type="text" placeholder="temple, kangan, daily wear" value={selected.keywords} onChange={(e) => changeRow(selected.key, { keywords: e.target.value })} className={tallCell} />
              </label>
              <div>
                <span className="block mb-1">Homepage</span>
                <label className={`${tallCell} flex items-center gap-3 cursor-pointer`}>
                  <input type="checkbox" checked={selected.is_featured} disabled={homepageFull && !selected.is_featured} onChange={(e) => changeRow(selected.key, { is_featured: e.target.checked })} className="w-4 h-4" />
                  Feature this product
                </label>
                {homepageFull && !selected.is_featured && <span className="block mt-1 text-warning-400">The homepage already has {MAX_FEATURED}. Remove one there first.</span>}
              </div>
              <div className="sm:col-span-2 xl:col-span-4 min-[100rem]:col-span-2">
                <span className="block mb-1">Recommended Products (You May Also Like)</span>
                <SearchableMultiSelect
                  options={recommendable}
                  selectedIds={selected.recommended_product_ids}
                  onChange={(recommended_product_ids) => changeRow(selected.key, { recommended_product_ids })}
                  placeholder="Select products..."
                  label="Recommended Products"
                />
              </div>
            </div>
          </div>
        </section>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-4 mt-6">
        <p role={message && !message.ok ? 'alert' : 'status'} className={`flex-1 text-sm ${message?.ok ? 'text-success-400' : 'text-danger-400'}`}>{message?.text}</p>
        <button type="button" onClick={() => navigate('/products')} className="px-6 py-3 rounded-xl text-ink-400 font-medium hover:text-heading transition">Back to products</button>
        <button type="button" onClick={() => void save()} disabled={saving || uploading > 0} className="px-8 py-3 rounded-xl bg-info-600 hover:bg-info-700 text-on-color font-bold transition flex items-center gap-2 disabled:opacity-50">
          {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
          <span>{uploading > 0 ? 'Photos are uploading...' : `Save all (${filled.length})`}</span>
        </button>
      </div>
    </div>
  );
}
