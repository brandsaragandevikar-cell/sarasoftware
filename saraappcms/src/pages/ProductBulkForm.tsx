import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Globe, Loader2, Package, Plus, Save } from 'lucide-react';
import { SystemPhotos, WebsitePhotos, type PhotoGroup } from '../components/ProductPhotos';
import { FormSection } from '../components/product-row/FormSection';
import { ItemTable, type Preview } from '../components/product-row/ItemTable';
import { SubItemsTable } from '../components/product-row/SubItemsTable';
import { cell, nextPart, partTitle, tallCell } from '../components/product-row/styles';
import { TagDetailsPart } from '../components/product-row/TagDetailsPart';
import { SearchableMultiSelect } from '../components/SearchableMultiSelect';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { API_BASE, apiRequest } from '../utils/api';
import { isFixed } from '../utils/itemRow';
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
  needsPhoto,
  previewBody,
  restoreRow,
  rowName,
  rowPayload,
  type BulkRow,
  type SharedSettings,
} from '../utils/bulkProducts';
import { askConfirm } from '../store/askStore';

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

  const remove = async (key: string) => {
    const row = rows.find((r) => r.key === key);
    const text = `Remove row ${rows.findIndex((r) => r.key === key) + 1}${row?.sku ? ` (${row.sku})` : ''}?`;
    if (row && !isBlank(row) && !(await askConfirm({ title: 'Remove this row?', text, yes: 'Remove', danger: true }))) return;
    // The rows of now, not of before the question: a photo may have arrived meanwhile
    setRows((prev) => {
      const rest = prev.filter((r) => r.key !== key);
      return rest.length ? rest : [blankRow()];
    });
    clearProblems(key);
  };

  const clearAll = async () => {
    const text = `Remove all ${filled.length} items from this table? They are not saved yet.`;
    if (filled.length && !(await askConfirm({ title: 'Clear the table?', text, yes: 'Clear table', danger: true }))) return;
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

  /** Photos belong to the row they were added for, even if another row is chosen meanwhile. */
  const changePhotos = (key: string, group: PhotoGroup, change: (photos: Photo[]) => Photo[]) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, [group]: change(r[group]) } : r)));
  const photoForm = {
    onBusy: (step: 1 | -1) => {
      setUploading((n) => n + step);
      if (step > 0) setMessage(null);
    },
    onError: (text: string) => setMessage({ text, ok: false }),
  };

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
        <button type="button" onClick={() => void clearAll()} disabled={saving} className="px-4 py-2 text-ink-400 hover:text-heading disabled:opacity-50">Clear table</button>
      </div>

      <fieldset disabled={saving} className="space-y-4 min-w-0">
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

        <FormSection icon={Package} title="System details">
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <h4 className={`${partTitle} flex-1`}>Items ({filled.length})</h4>
            <button type="button" onClick={() => addRows(5)} className="px-3 py-1.5 border border-fg/10 text-heading rounded-lg hover:bg-fg/5 text-sm">Add 5 rows</button>
            <button type="button" onClick={() => addRows(1)} className="flex items-center gap-2 px-3 py-1.5 bg-info-500/10 text-info-400 rounded-lg hover:bg-info-500/20 text-sm font-medium">
              <Plus className="w-4 h-4" /> Add row
            </button>
          </div>
          <ItemTable
            rows={rows}
            filled={filled}
            previews={previews}
            problems={problems}
            selectedKey={selected.key}
            bodyOf={(row) => previewBody(row, shared)}
            onSelect={setSelectedKey}
            onChange={changeRow}
            onPreview={receivePreview}
            actions={{ canCopy: rows.length < MAX_ROWS, onCopy: duplicate, onRemove: (key) => void remove(key) }}
            tableRef={tableRef}
            onKeyDown={onTableKeyDown}
          />

          <div className={nextPart}>
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <h4 className={`${partTitle} flex-1`}>
                Sub-items of row {selectedIndex + 1}{selected.sku && ` • ${selected.sku}`}
              </h4>
              <button type="button" onClick={() => changeRow(selected.key, { subItems: [...selected.subItems, blankSubItem()] })} className="flex items-center gap-2 px-3 py-1.5 bg-info-500/10 text-info-400 rounded-lg hover:bg-info-500/20 text-sm font-medium">
                <Plus className="w-4 h-4" /> Add sub-item
              </button>
            </div>
            <SubItemsTable subItems={selected.subItems} fixed={isFixed(selected)} onChange={(subItems) => changeRow(selected.key, { subItems })} />
          </div>

          <div className={nextPart}>
            <SystemPhotos key={`system-${selected.key}`} photos={selected.system_images} onChange={(change) => changePhotos(selected.key, 'system_images', change)} {...photoForm} />
          </div>

          <div className={nextPart}>
            <TagDetailsPart row={selected} preview={previews[selected.key]} onChange={(patch) => changeRow(selected.key, patch)} />
          </div>
        </FormSection>

        {/* Photos and details of the chosen row; the title says which row */}
        <FormSection icon={Globe} title="Website & app" note={`row ${selectedIndex + 1}${selected.sku ? ` • ${selected.sku}` : ''}`}>
          <WebsitePhotos
            key={`website-${selected.key}`}
            photos={selected.images}
            onChange={(change) => changePhotos(selected.key, 'images', change)}
            note={!isBlank(selected) && needsPhoto(selected, shared) && 'No photo yet. This product is shown on the website and app only after you add one.'}
            {...photoForm}
          />

          {/* In this order every row is full with 6, 4 and 2 columns */}
          <div className={`${nextPart} grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 min-[100rem]:grid-cols-6 gap-4 text-xs text-ink-400`}>
            <label className="sm:col-span-2 xl:col-span-3">
              <span className="block mb-1">Name on website</span>
              <input type="text" placeholder={rowName({ ...selected, name: '' })} value={selected.name} onChange={(e) => changeRow(selected.key, { name: e.target.value })} className={tallCell} />
            </label>
            <label className="sm:col-span-2 xl:col-span-1">
              <span className="block mb-1">Counter Name</span>
              <input type="text" value={selected.counter} onChange={(e) => changeRow(selected.key, { counter: e.target.value })} className={tallCell} />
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
        </FormSection>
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
