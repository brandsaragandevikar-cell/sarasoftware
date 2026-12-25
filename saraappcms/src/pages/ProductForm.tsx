import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Barcode, CheckCircle2, Globe, Loader2, Package, Plus, Save } from 'lucide-react';
import { PriceHistoryPanel } from '../components/PriceHistoryPanel';
import { SystemPhotos, WebsitePhotos, type PhotoGroup } from '../components/ProductPhotos';
import { FormSection } from '../components/product-row/FormSection';
import { ItemTable, type Preview } from '../components/product-row/ItemTable';
import { SubItemsTable } from '../components/product-row/SubItemsTable';
import { cell, nextPart, partTitle, tallCell } from '../components/product-row/styles';
import { SearchableMultiSelect } from '../components/SearchableMultiSelect';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { API_BASE, apiRequest } from '../utils/api';
import { MAX_FEATURED, blankSubItem, rowName, type BulkRow } from '../utils/bulkProducts';
import type { CategoryAttribute } from '../utils/categoryAttributes';
import { isFixed, sameItem } from '../utils/itemRow';
import { purityLabel } from '../utils/liveRates';
import type { Photo } from '../utils/photoList';
import { editPayload, editPreviewBody, editProblems, rowFromProduct, type ApiProduct } from '../utils/productEdit';
import { PRODUCT_TYPES, SOLD_OUT_CHOICES } from '../utils/productOptions';

interface LinkedPieceSummary {
  id: string;
  piece_code: string;
  barcode?: string | null;
  material: string;
  purity: string;
  gross_weight_gm: number;
  net_gold_weight_gm: number;
  actual_gross_weight_gm?: number | null;
  actual_net_weight_gm?: number | null;
  diamond_weight_ct?: number;
  current_status: string;
  is_catalog_ready: boolean;
}

interface Option {
  id: string;
  name: string;
}
interface Category extends Option {
  attribute_schema?: CategoryAttribute[] | null;
}
interface SavedProduct extends Option {
  sku: string;
  status: string;
  is_featured: boolean;
}

const STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'INACTIVE', label: 'Inactive' },
];
const listOf = <T extends Option = Option>(json: unknown): T[] => {
  let data = json;
  while (data && !Array.isArray(data)) data = (data as { data?: unknown }).data;
  return (data as T[]) ?? [];
};
/** The ERP writes tag dates in many ways; only a real date gets the date box */
const isDay = (v: string) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Edit Product: one row of the item table of Add Multiple Products, filled with the saved product. */
export default function ProductForm() {
  const { id } = useParams() as { id: string };
  const { token } = useAuthStore();
  const navigate = useNavigate();
  const { branches } = useSyncedBranches();

  const [product, setProduct] = useState<(ApiProduct & { jewelleryPieces?: LinkedPieceSummary[] }) | null>(null);
  const [original, setOriginal] = useState<BulkRow | null>(null);
  const [row, setRow] = useState<BulkRow | null>(null);
  const [unfit, setUnfit] = useState<string | null>(null);
  const [priced, setPriced] = useState(true);
  /** "Change them here" for locked price details, or "Use these details for the price" when none are saved */
  const [unlocked, setUnlocked] = useState(false);
  const [attributes, setAttributes] = useState<Record<string, string>>({});
  const [applyToSiblings, setApplyToSiblings] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [problems, setProblems] = useState<string[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Option[]>([]);
  const [products, setProducts] = useState<SavedProduct[]>([]);

  useEffect(() => {
    if (!token) return;
    let open = true;
    apiRequest<{ data?: ApiProduct } & ApiProduct>(`/admin/products/${id}`, token)
      .then((json) => {
        if (!open) return;
        const saved = (json.data ?? json) as ApiProduct & { jewelleryPieces?: LinkedPieceSummary[] };
        const opened = rowFromProduct(saved);
        setProduct(saved);
        setOriginal(opened.row);
        setRow(opened.row);
        setUnfit(opened.unfit);
        setPriced(opened.priced);
        setAttributes(Object.fromEntries(Object.entries(saved.attributes ?? {}).map(([k, v]) => [k, String(v ?? '')])));
      })
      .catch((err: Error) => open && setLoadError(err.message || 'The product could not be loaded.'));
    return () => {
      open = false;
    };
  }, [id, token]);

  useEffect(() => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch(`${API_BASE}/admin/categories`, { headers }).then((r) => r.json()),
      fetch(`${API_BASE}/collections`).then((r) => r.json()),
      apiRequest('/admin/products?limit=10000', token),
    ])
      .then(([cats, cols, prods]) => {
        setCategories(listOf<Category>(cats));
        setCollections(listOf(cols));
        setProducts(listOf<SavedProduct>(prods));
      })
      .catch(() => setMessage('Categories or products could not be loaded. Please refresh the page.'));
  }, [token]);

  const receivePreview = useCallback((_key: string, next: Preview | null) => setPreview(next), []);
  const change = useCallback((_key: string, patch: Partial<BulkRow>) => {
    setRow((prev) => (prev ? { ...prev, ...patch } : prev));
    setProblems(null);
    setMessage(null);
  }, []);

  const featuredElsewhere = products.filter((p) => p.is_featured && p.id !== id).length;
  const recommendable = useMemo(
    () => products.filter((p) => p.id !== id && (p.status === 'ACTIVE' || row?.recommended_product_ids.includes(p.id))).map((p) => ({ id: p.id, name: `${p.name} (${p.sku})` })),
    [products, id, row?.recommended_product_ids],
  );

  if (loadError) {
    return (
      <div role="alert" className="bg-danger-500/10 border border-danger-500/20 p-4 rounded-xl flex items-start gap-3 text-danger-400">
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <div>
          <p>{loadError}</p>
          <button type="button" onClick={() => navigate('/products')} className="mt-2 underline">Back to products</button>
        </div>
      </div>
    );
  }
  if (!product || !row || !original) {
    return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 text-info-500 animate-spin" /></div>;
  }

  const linkedPieces = product.jewelleryPieces ?? [];
  const locked = Boolean(unfit) && !unlocked;
  const writePrice = !locked && (!sameItem(row, original) || (!priced && unlocked));
  const categoryAttributes = categories.find((c) => c.id === row.category_id)?.attribute_schema ?? [];
  const homepageFull = featuredElsewhere >= MAX_FEATURED;
  const set = (patch: Partial<BulkRow>) => change(row.key, patch);
  const one = (ids: string[]) => ids[0] ?? null;

  const save = async (publish: boolean) => {
    if (publish && !row.category_id) {
      setMessage('Select a Category before approving this product for Barcode Outward dispatch.');
      return;
    }
    const found = editProblems(row, { checkPrice: writePrice, featuredElsewhere });
    if (found.length > 0) {
      setProblems(found);
      setMessage('Nothing was saved. Please correct what is written in red.');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const body = {
        ...editPayload(row, original, { writePrice, attributes }),
        ...(publish ? { status: 'ACTIVE', publish_for_dispatch: true, apply_to_sibling_pieces: applyToSiblings } : {}),
      };
      await apiRequest(`/admin/products/${id}`, token!, { method: 'PUT', body: JSON.stringify(body) });
      navigate('/products');
    } catch (err) {
      setMessage(err instanceof Error && err.message ? err.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const editPhotos = (group: PhotoGroup) => (edit: (photos: Photo[]) => Photo[]) =>
    setRow((prev) => (prev ? { ...prev, [group]: edit(prev[group]) } : prev));
  const photoForm = {
    onBusy: (step: 1 | -1) => {
      setUploading((n) => n + step);
      if (step > 0) setMessage(null);
    },
    onError: (text: string) => setMessage(text),
  };

  const unlock = () => {
    if (window.confirm(`When you save, the price details are saved again as the table shows them, and these parts are replaced: ${unfit}.\n\nContinue?`)) setUnlocked(true);
  };

  return (
    <div className="pb-8">
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <button type="button" onClick={() => navigate('/products')} aria-label="Back to products" className="p-2 text-ink-400 hover:text-heading bg-surface rounded-lg border border-fg/5">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <h2 className="text-[20px] font-semibold text-heading mb-1">Edit Product</h2>
          <p className="text-ink-400">Add detailed product specs and component pricing.</p>
        </div>
      </div>

      <fieldset disabled={saving} className="space-y-4 min-w-0">
        {linkedPieces.length > 0 && (
          <section className="bg-warning-500/10 border border-warning-500/30 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-warning-300 font-bold text-sm uppercase tracking-wider">
                <Barcode className="w-4 h-4" />
                <span>Linked Barcoded Stock ({linkedPieces.length} piece)</span>
              </div>
              {linkedPieces.every((p) => p.is_catalog_ready) ? (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-success-500/15 text-success-300 border border-success-500/30">Catalog Ready • Unlocked for Barcode Outward</span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-warning-500/20 text-warning-200 border border-warning-500/40">Awaiting Enrichment &amp; Publish for Barcode Outward</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 text-xs">
              {linkedPieces.map((lp) => (
                <div key={lp.id} className="bg-canvas border border-fg/10 rounded-xl px-4 py-3 space-y-1">
                  <div className="font-mono font-bold text-cyan-300">
                    {lp.barcode || lp.piece_code} <span className="text-ink-400 font-normal">({lp.piece_code})</span>
                  </div>
                  <div className="text-ink-300">
                    {lp.material} {purityLabel(lp.purity, lp.material)} • Gross {lp.actual_gross_weight_gm ?? lp.gross_weight_gm}g / Net {lp.actual_net_weight_gm ?? lp.net_gold_weight_gm}g
                    {lp.diamond_weight_ct ? ` / Dia ${lp.diamond_weight_ct}ct` : ''}
                  </div>
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-ink-200 cursor-pointer pt-1">
              <input type="checkbox" checked={applyToSiblings} onChange={(e) => setApplyToSiblings(e.target.checked)} className="w-4 h-4 rounded border-ink-600 bg-canvas text-info-500" />
              <span>Also apply this Category, Collection, Images &amp; Recommendations to all pending pieces from the same purchase line</span>
            </label>
          </section>
        )}

        <FormSection icon={Package} title="System details">
          {locked && (
            <div role="status" className="flex flex-wrap items-center gap-3 mb-5 bg-warning-500/10 border border-warning-500/30 rounded-xl px-4 py-3 text-sm text-warning-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="flex-1">The saved price details have parts this table cannot show: {unfit}. They stay as they are when you save.</span>
              <button type="button" onClick={unlock} className="px-3 py-1.5 rounded-lg border border-warning-500/40 hover:bg-warning-500/10 font-medium">Change them here</button>
            </div>
          )}
          {!priced && !writePrice && (
            <div role="status" className="flex flex-wrap items-center gap-3 mb-5 bg-info-500/10 border border-info-500/20 rounded-xl px-4 py-3 text-sm text-info-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="flex-1">No price details are saved for this product, so the website shows "Price on request".</span>
              <button type="button" onClick={() => setUnlocked(true)} className="px-3 py-1.5 rounded-lg border border-info-500/30 hover:bg-info-500/10 font-medium">Use these details for the price</button>
            </div>
          )}

          {/* Locked price details lock only the item table and the sub-items */}
          <fieldset disabled={locked} className="min-w-0">
            <h4 className={`${partTitle} mb-3`}>Items (1)</h4>
            <ItemTable
              rows={[row]}
              filled={[row]}
              previews={{ [row.key]: preview }}
              problems={problems ? { [row.key]: problems } : {}}
              selectedKey={row.key}
              bodyOf={(r) => editPreviewBody(product, r, writePrice)}
              onSelect={() => undefined}
              onChange={change}
              onPreview={receivePreview}
            />

            <div className={nextPart}>
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <h4 className={`${partTitle} flex-1`}>Sub-items of row 1{row.sku && ` • ${row.sku}`}</h4>
                <button type="button" onClick={() => set({ subItems: [...row.subItems, blankSubItem()] })} className="flex items-center gap-2 px-3 py-1.5 bg-info-500/10 text-info-400 rounded-lg hover:bg-info-500/20 text-sm font-medium">
                  <Plus className="w-4 h-4" /> Add sub-item
                </button>
              </div>
              <SubItemsTable subItems={row.subItems} fixed={isFixed(row)} onChange={(subItems) => set({ subItems })} />
            </div>
          </fieldset>

          <div className={nextPart}>
            <SystemPhotos photos={row.system_images} onChange={editPhotos('system_images')} {...photoForm} />
          </div>
        </FormSection>

        <FormSection icon={Globe} title="Website & app">
          <WebsitePhotos
            photos={row.images}
            onChange={editPhotos('images')}
            note={Boolean(row.on_website_app) && row.images.length === 0 && 'No photo yet. This product is shown on the website and app only after you add one.'}
            {...photoForm}
          />

          {/* In this order every row is full with 6, 4 and 2 columns, as on Add Multiple Products */}
          <div className={`${nextPart} grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 min-[100rem]:grid-cols-6 gap-4 text-xs text-ink-400`}>
            <label className="sm:col-span-2">
              <span className="block mb-1">Name on website</span>
              <input type="text" placeholder={rowName({ ...row, name: '' })} value={row.name} onChange={(e) => set({ name: e.target.value })} className={tallCell} />
            </label>
            <label>
              <span className="block mb-1">Counter Name</span>
              <input type="text" value={row.counter} onChange={(e) => set({ counter: e.target.value })} className={tallCell} />
            </label>
            <label>
              <span className="block mb-1">Tag Date</span>
              <input type={isDay(row.tag_date) ? 'date' : 'text'} value={row.tag_date} onChange={(e) => set({ tag_date: e.target.value })} className={tallCell} />
            </label>
            <label>
              <span className="block mb-1">Product Type</span>
              <select value={row.product_type ?? 'JEWELLERY'} onChange={(e) => set({ product_type: e.target.value })} className={tallCell}>
                {PRODUCT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label>
              <span className="block mb-1">Brand</span>
              <input type="text" maxLength={80} value={row.brand} onChange={(e) => set({ brand: e.target.value })} className={tallCell} />
            </label>

            <div>
              <span className="block mb-1">Category</span>
              <SearchableMultiSelect options={categories} selectedIds={row.category_id ? [row.category_id] : []} onChange={(ids) => set({ category_id: one(ids) })} placeholder="Select Category..." label="Category" multiSelect={false} />
            </div>
            <div>
              <span className="block mb-1">Collection</span>
              <SearchableMultiSelect options={collections} selectedIds={row.collection_id ? [row.collection_id] : []} onChange={(ids) => set({ collection_id: one(ids) })} placeholder="Select Collection..." label="Collection" multiSelect={false} />
            </div>
            <div>
              <span className="block mb-1">Store</span>
              <SearchableMultiSelect options={branches} selectedIds={row.branch_ids ?? []} onChange={(branch_ids) => set({ branch_ids })} placeholder="Select Stores..." label="Store" />
            </div>
            <label>
              <span className="block mb-1">Status</span>
              <select value={row.status ?? 'ACTIVE'} onChange={(e) => set({ status: e.target.value })} className={tallCell}>
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <label>
              <span className="block mb-1">Show on website / app</span>
              <select value={row.on_website_app ? 'YES' : 'NO'} onChange={(e) => set({ on_website_app: e.target.value === 'YES' })} className={tallCell}>
                <option value="YES">Yes</option>
                <option value="NO">No</option>
              </select>
            </label>
            <label>
              <span className="block mb-1">When sold out (tagged products)</span>
              <select value={row.sold_out_display ?? ''} onChange={(e) => set({ sold_out_display: e.target.value })} className={tallCell}>
                {SOLD_OUT_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>

            <label className="sm:col-span-2">
              <span className="block mb-1">Short Description</span>
              <textarea rows={2} value={row.short_description} onChange={(e) => set({ short_description: e.target.value })} className={`${cell} block py-2 !h-auto !rounded-lg min-h-[42px] field-sizing-content`} />
            </label>
            <label>
              <span className="block mb-1">Search Keywords</span>
              <input type="text" placeholder="temple, kangan, daily wear" value={row.keywords} onChange={(e) => set({ keywords: e.target.value })} className={tallCell} />
            </label>
            <div>
              <span className="block mb-1">Homepage</span>
              <label className={`${tallCell} flex items-center gap-3 cursor-pointer`}>
                <input type="checkbox" checked={row.is_featured} disabled={homepageFull && !row.is_featured} onChange={(e) => set({ is_featured: e.target.checked })} className="w-4 h-4" />
                Feature this product
              </label>
              {homepageFull && !row.is_featured && <span className="block mt-1 text-warning-400">The homepage already has {MAX_FEATURED}. Remove one there first.</span>}
            </div>
            <div className="sm:col-span-2 xl:col-span-4 min-[100rem]:col-span-2">
              <span className="block mb-1">Recommended Products (You May Also Like)</span>
              <SearchableMultiSelect
                options={recommendable}
                selectedIds={row.recommended_product_ids}
                onChange={(recommended_product_ids) => set({ recommended_product_ids })}
                placeholder="Select specific complementary jewellery recommendations..."
                label="Recommended Products"
              />
            </div>

            {categoryAttributes.map((a) => (
              <label key={a.key}>
                <span className="block mb-1">{a.label}{a.unit ? ` (${a.unit})` : ''}</span>
                <input type="text" maxLength={80} value={attributes[a.key] ?? ''} onChange={(e) => setAttributes({ ...attributes, [a.key]: e.target.value })} className={tallCell} />
              </label>
            ))}
          </div>

          <PriceHistoryPanel productId={id} className={nextPart} />
        </FormSection>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-4 mt-6">
        <p role={message ? 'alert' : 'status'} className="flex-1 text-sm text-danger-400">{message}</p>
        <button type="button" onClick={() => navigate('/products')} className="px-6 py-3 rounded-xl text-ink-400 font-medium hover:text-heading transition">Cancel</button>
        <button type="button" onClick={() => void save(false)} disabled={saving || uploading > 0} className="px-8 py-3 rounded-xl bg-info-600 hover:bg-info-700 text-on-color font-bold transition flex items-center gap-2 disabled:opacity-50">
          {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
          <span>{uploading > 0 ? 'Photos are uploading...' : 'Save Product'}</span>
        </button>
        {(linkedPieces.some((p) => !p.is_catalog_ready) || row.status !== 'ACTIVE') && (
          <button type="button" onClick={() => void save(true)} disabled={saving || uploading > 0} className="px-8 py-3 rounded-xl bg-success-600 hover:bg-success-700 text-on-color font-bold transition flex items-center gap-2 disabled:opacity-50">
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
            <span>Save &amp; Approve for Barcode Outward</span>
          </button>
        )}
      </div>
    </div>
  );
}
