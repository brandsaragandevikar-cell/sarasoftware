import { useState, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  Loader2,
  Image as ImageIcon,
  UploadCloud,
  Barcode,
  CheckCircle2,
} from 'lucide-react';
import { SearchableMultiSelect } from '../components/SearchableMultiSelect';
import { API_BASE, BACKEND_ORIGIN } from '../utils/api';
import { PriceHistoryPanel } from '../components/PriceHistoryPanel';
import { PurityInput } from '../components/PurityInput';
import { purityForMaterial, purityLabel } from '../utils/liveRates';
import type { CategoryAttribute } from '../utils/categoryAttributes';

const PRODUCT_TYPES = [
  { value: 'JEWELLERY', label: 'Jewellery' },
  { value: 'COIN', label: 'Coin or bar' },
  { value: 'ACCESSORY', label: 'Accessory' },
  { value: 'WATCH', label: 'Watch' },
  { value: 'MURTI', label: 'Murti or frame' },
];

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

/** Tag details, and the ERP sheet's column names they are stored under */
const TAG_FIELDS = [
  { key: 'huid', label: 'HUID', column: 'HUID' },
  { key: 'item', label: 'Item', column: 'Item' },
  { key: 'sub_item', label: 'Sub Item Name', column: 'Sub Item Name' },
  { key: 'size', label: 'Size', column: 'Size' },
  { key: 'design_code', label: 'Design Code', column: 'Design Code' },
  { key: 'counter', label: 'Counter Name', column: 'Cntr Name' },
  { key: 'tag_date', label: 'Tag Date', column: 'Tag Gen. Date' },
] as const;

const fieldClass = 'w-full bg-canvas border border-fg/10 rounded-lg px-3 text-[14px] text-heading focus:border-info-500';
const inputClass = `${fieldClass} h-[42px]`;

interface CatalogOption {
  id: string;
  name: string;
}

interface ProductPricePreview {
  price: number;
  gst_rate: number;
  rounding_amount: number;
  price_breakup: {
    gold: number;
    diamond: number;
    making: number;
    stone: number;
    other: number;
    subtotal: number;
    discount: number;
    gst: number;
    total: number;
  };
  /** "Set the price first" text when the Live Rate of its metal is 0 */
  rate_missing?: string;
  making_source?: 'PRODUCT' | 'RULE' | 'DEFAULT' | 'NONE';
}

export default function ProductForm() {
  const { id } = useParams();
  const isEditing = !!id;
  const { token } = useAuthStore();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [pricePreview, setPricePreview] = useState<ProductPricePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [categories, setCategories] = useState<{ id: string, name: string, attribute_schema?: CategoryAttribute[] | null }[]>([]);
  const [collections, setCollections] = useState<{ id: string, name: string }[]>([]);
  const [recommendationOptions, setRecommendationOptions] = useState<CatalogOption[]>([]);
  const { branches } = useSyncedBranches();

  /** Multi-select state — stored as arrays; backend receives the first element as the single FK */
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>([]);
  const [selectedRecommendationIds, setSelectedRecommendationIds] = useState<string[]>([]);
  const [linkedPieces, setLinkedPieces] = useState<LinkedPieceSummary[]>([]);
  const [applyToSiblings, setApplyToSiblings] = useState(false);

  /** Only the tag details changed here are sent, so imported values stay as they are */
  const [savedTags, setSavedTags] = useState<Record<string, unknown>>({});
  const [changedTags, setChangedTags] = useState<Record<string, string>>({});

  const [formData, setFormData] = useState<any>({
    sku: '',
    name: '',
    description: '',
    short_description: '',
    category_id: '',
    collection_id: '',
    status: 'ACTIVE',
    is_featured: false,
    on_website_app: false,
    sold_out_display: '',
    gross_weight: '',
    net_weight: '',
    product_type: 'JEWELLERY',
    brand: '',
    keywords: '',
    attributes: {},
    branch_ids: [],
    components: [],
    images: []
  });
  /** Website filters of the chosen category, e.g. ring size */
  const categoryAttributes = categories.find((c) => c.id === selectedCategoryIds[0])?.attribute_schema ?? [];

  useEffect(() => {
    // Fetch categories, collections, and active catalog products for recommendations
    const fetchTaxonomy = async () => {
      try {
        const [catRes, colRes, prodRes] = await Promise.all([
          // Use admin endpoint so ALL categories appear (not just ACTIVE ones)
          fetch(`${API_BASE}/admin/categories`, {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
          }),
          fetch(`${API_BASE}/collections`),
          fetch(`${API_BASE}/admin/products?limit=500&status=ACTIVE`, {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
          }),
        ]);
        const catData = await catRes.json();
        const colData = await colRes.json();
        const prodData = await prodRes.json();
        setCategories(catData.data || catData);
        setCollections(colData.data || colData);
        const rawProds: Array<{ id: string; sku: string; name: string }> =
          prodData.data?.data || prodData.data || (Array.isArray(prodData) ? prodData : []);
        setRecommendationOptions(
          rawProds
            .filter((p) => p.id !== id)
            .map((p) => ({ id: p.id, name: `${p.name} (${p.sku})` })),
        );
      } catch (err) {
        console.error("Failed to load taxonomy", err);
      }
    };
    fetchTaxonomy();

    if (isEditing) {
      // Fetch product
      fetch(`${API_BASE}/admin/products/${id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
        .then(r => r.json())
        .then(data => {
          const product = data.data || data;
          setFormData({
            sku: product.sku || '',
            name: product.name || '',
            description: product.description || '',
            short_description: product.short_description || '',
            category_id: product.category_id || '',
            collection_id: product.collection_id || '',
            status: product.status || 'ACTIVE',
            is_featured: product.is_featured || false,
            on_website_app: product.on_website_app ?? false,
            sold_out_display: product.sold_out_display || '',
            gross_weight: product.gross_weight ?? '',
            net_weight: product.net_weight ?? '',
            product_type: product.product_type || 'JEWELLERY',
            brand: product.brand || '',
            keywords: (product.keywords || []).join(', '),
            attributes: product.attributes || {},
            branch_ids: product.branches ? product.branches.map((b: any) => b.branch_id) : [],
            components: (product.components || []).map((comp: any) => ({
              ...comp,
              component_type: comp.component_type === 'MAKING_CHARGE' ? 'MAKING' : comp.component_type,
            })),
            images: product.images || []
          });
          setSavedTags(product.metadata || {});
          // Seed multi-select state from existing single-FK values
          if (product.category_id) setSelectedCategoryIds([product.category_id]);
          if (product.collection_id) setSelectedCollectionIds([product.collection_id]);
          if (Array.isArray(product.recommendations)) {
            setSelectedRecommendationIds(
              product.recommendations
                .map((r: { recommended_product_id?: string; recommended_product?: { id: string } }) =>
                  r.recommended_product_id || r.recommended_product?.id || '',
                )
                .filter(Boolean),
            );
          }
          if (Array.isArray(product.jewelleryPieces)) {
            setLinkedPieces(product.jewelleryPieces);
          }
        })
        .catch(err => alert(err.message))
        .finally(() => setLoading(false));
    }
  }, [id, isEditing, token]);

  useEffect(() => {
    if (!token || !formData.components || formData.components.length === 0) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const sanitizedComponents = formData.components.map((c: any) => ({
          component_type: c.component_type === 'MAKING_CHARGE' ? 'MAKING' : c.component_type,
          material: c.material || undefined,
          purity: c.purity || undefined,
          weight: c.weight ? Number(c.weight) : undefined,
          weight_unit: c.weight_unit || undefined,
          rate_source: c.rate_source || undefined,
          fixed_charge: c.fixed_charge ? Number(c.fixed_charge) : undefined,
          percentage_charge: c.percentage_charge ? Number(c.percentage_charge) : undefined,
          per_gram_charge: c.per_gram_charge ? Number(c.per_gram_charge) : undefined,
          labour_amount: c.labour_amount ? Number(c.labour_amount) : undefined,
          labour_type: c.labour_type || undefined,
        }));
        const res = await fetch(`${API_BASE}/pricing/product-preview`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            sku: formData.sku || 'PREVIEW',
            product_id: id,
            category_id: selectedCategoryIds[0] || undefined,
            branch_id: formData.branch_ids?.[0] || undefined,
            net_weight: formData.net_weight ? Number(formData.net_weight) : undefined,
            components: sanitizedComponents,
          }),
        });
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const data = (json.data || json) as ProductPricePreview;
        if (!cancelled && data?.price_breakup) {
          setPricePreview(data);
        }
      } catch {
        // Ignore transient preview errors while typing
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token, id, selectedCategoryIds, formData.sku, formData.branch_ids, formData.components, formData.net_weight]);

  const submitProduct = async (publishForDispatch: boolean) => {
    if (publishForDispatch && selectedCategoryIds.length === 0) {
      alert('Select a Category before approving this product for Barcode Outward dispatch.');
      return;
    }

    setSaving(true);

    // Derive single FK values from the multi-select arrays (backend contract unchanged)
    const payload = { ...formData };
    // Blank number boxes are left out, so the server does not read them as text
    payload.components = (formData.components || []).map((c: any) => {
      const row: any = { ...c };
      for (const key of ['weight', 'fixed_charge', 'percentage_charge', 'per_gram_charge', 'labour_amount']) {
        row[key] = c[key] === '' || c[key] === null || c[key] === undefined ? undefined : Number(c[key]);
      }
      row.labour_type = c.labour_type || null;
      return row;
    });
    if (Object.keys(changedTags).length) payload.tag_details = changedTags;
    payload.sold_out_display = payload.sold_out_display || null;
    payload.category_id = selectedCategoryIds.length > 0 ? selectedCategoryIds[0] : null;
    payload.collection_id = selectedCollectionIds.length > 0 ? selectedCollectionIds[0] : null;
    payload.recommended_product_ids = selectedRecommendationIds;
    payload.keywords = String(payload.keywords).split(',').map((k: string) => k.trim()).filter(Boolean);
    payload.attributes = Object.fromEntries(
      Object.entries(payload.attributes as Record<string, string>).map(([k, v]) => [k, String(v).trim()]).filter(([, v]) => v),
    );
    if (publishForDispatch) {
      payload.status = 'ACTIVE';
      payload.publish_for_dispatch = true;
      payload.apply_to_sibling_pieces = applyToSiblings;
    }

    // Convert weight fields to numbers, remove if empty
    if (payload.gross_weight !== '' && payload.gross_weight !== null) {
      payload.gross_weight = Number(payload.gross_weight);
    } else {
      delete payload.gross_weight;
    }
    if (payload.net_weight !== '' && payload.net_weight !== null) {
      payload.net_weight = Number(payload.net_weight);
    } else {
      delete payload.net_weight;
    }

    // Convert string inputs to numbers where required and remove db fields
    payload.components = payload.components.map((c: any) => {
      const { id, product_id, created_at, updated_at, ...rest } = c;
      return {
        ...rest,
        component_type: rest.component_type === 'MAKING_CHARGE' ? 'MAKING' : rest.component_type,
        weight: rest.weight ? Number(rest.weight) : undefined,
        fixed_charge: rest.fixed_charge ? Number(rest.fixed_charge) : undefined,
        percentage_charge: rest.percentage_charge ? Number(rest.percentage_charge) : undefined,
        per_gram_charge: rest.per_gram_charge ? Number(rest.per_gram_charge) : undefined
      };
    });

    // Clean up images array to remove db fields
    payload.images = payload.images.map((img: any) => ({
      image_url: img.image_url,
      is_primary: Boolean(img.is_primary),
      sort_order: Number(img.sort_order) || 0
    }));

    try {
      const url = isEditing
        ? `${API_BASE}/admin/products/${id}`
        : `${API_BASE}/admin/products`;

      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Failed to save');
      }

      navigate('/products');
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    void submitProduct(false);
  };

  const addComponent = () => {
    setFormData({
      ...formData,
      components: [
        ...formData.components,
        { component_type: 'METAL', material: 'GOLD', purity: '22K', weight_unit: 'GM' }
      ]
    });
  };

  const removeComponent = (index: number) => {
    const newComps = [...formData.components];
    newComps.splice(index, 1);
    setFormData({ ...formData, components: newComps });
  };

  const updateComponent = (index: number, field: string, value: any) => {
    const newComps = [...formData.components];
    newComps[index][field] = value;
    if (field === 'material') {
      newComps[index].purity = purityForMaterial(String(value), newComps[index].purity || '');
    }
    setFormData({ ...formData, components: newComps });
  };

  const addImage = () => {
    setFormData({
      ...formData,
      images: [
        ...formData.images,
        { image_url: '', is_primary: formData.images.length === 0, sort_order: formData.images.length }
      ]
    });
  };

  const removeImage = (index: number) => {
    const newImgs = [...formData.images];
    newImgs.splice(index, 1);
    setFormData({ ...formData, images: newImgs });
  };

  const updateImage = (index: number, field: string, value: any) => {
    const newImgs = [...formData.images];
    newImgs[index][field] = value;
    setFormData({ ...formData, images: newImgs });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const uploadedImages: any[] = [];

    for (const file of files) {
      const uploadData = new FormData();
      uploadData.append('file', file);

      try {
        const res = await fetch(`${API_BASE}/admin/products/upload-image`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`
          },
          body: uploadData
        });

        if (!res.ok) throw new Error(`Upload failed for ${file.name}`);
        const data = await res.json();

        const payload = data.data || data;
        // Save relative path exactly as backend returned it
        uploadedImages.push({ image_url: payload.url });
      } catch (err: any) {
        alert(err.message);
      }
    }

    if (uploadedImages.length > 0) {
      setFormData((prev: any) => {
        const newImages = [...prev.images];
        const currentLength = newImages.length;

        uploadedImages.forEach((img, idx) => {
          newImages.push({
            image_url: img.image_url,
            is_primary: currentLength === 0 && idx === 0,
            sort_order: currentLength + idx
          });
        });

        return { ...prev, images: newImages };
      });
    }

    e.target.value = ''; // reset input
  };

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 text-info-500 animate-spin" /></div>;
  }

  return (
    <div className="pb-8">
      <div className="flex items-center space-x-4 mb-8">
        <button type="button" onClick={() => navigate('/products')} className="p-2 text-ink-400 hover:text-heading bg-surface rounded-lg border border-fg/5">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <h2 className="text-[20px] font-semibold text-heading mb-1">{isEditing ? 'Edit Product' : 'New Product'}</h2>
          <p className="text-ink-400">Add detailed product specs and component pricing.</p>
        </div>
        {!isEditing && (
          <button
            type="button"
            onClick={() => navigate('/products/bulk')}
            className="flex items-center space-x-2 px-4 py-2 bg-surface text-heading border border-fg/10 rounded-lg hover:bg-fg/5 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Multiple Products</span>
          </button>
        )}
        {!isEditing && (
          <button
            type="button"
            onClick={() => navigate('/products/import')}
            className="flex items-center space-x-2 px-4 py-2 bg-surface text-heading border border-fg/10 rounded-lg hover:bg-fg/5 transition"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Excel Upload</span>
          </button>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {linkedPieces.length > 0 && (
          <div className="bg-warning-500/10 border border-warning-500/30 rounded-2xl p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-warning-300 font-bold text-sm uppercase tracking-wider">
                <Barcode className="w-4 h-4" />
                <span>Linked Barcoded Stock ({linkedPieces.length} piece)</span>
              </div>
              {linkedPieces.every((p) => p.is_catalog_ready) ? (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-success-500/15 text-success-300 border border-success-500/30">
                  Catalog Ready • Unlocked for Barcode Outward
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-warning-500/20 text-warning-200 border border-warning-500/40">
                  Awaiting Enrichment &amp; Publish for Barcode Outward
                </span>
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
              <input
                type="checkbox"
                checked={applyToSiblings}
                onChange={(e) => setApplyToSiblings(e.target.checked)}
                className="w-4 h-4 rounded border-ink-600 bg-canvas text-info-500"
              />
              <span>
                Also apply this Category, Collection, Images &amp; Recommendations to all pending pieces from the same purchase line
              </span>
            </label>
          </div>
        )}

        {/* Basic Info */}
        <div className="bg-surface border border-fg/5 rounded-2xl p-6 shadow-2xl">
          <h3 className="text-lg font-bold text-heading mb-5">Basic Information</h3>
          {/* In this order every row is full with 6, 4 and 2 columns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-6 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-ink-400 mb-2">Product Name *</label>
              <input type="text" required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-400 mb-2">SKU *</label>
              <input type="text" required value={formData.sku} onChange={e => setFormData({ ...formData, sku: e.target.value })} className={`${inputClass} font-mono`} />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-400 mb-2">Category</label>
              <SearchableMultiSelect
                options={categories}
                selectedIds={selectedCategoryIds}
                onChange={setSelectedCategoryIds}
                placeholder="Select Category..."
                label="Category"
                multiSelect={false}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-400 mb-2">Collection</label>
              <SearchableMultiSelect
                options={collections}
                selectedIds={selectedCollectionIds}
                onChange={setSelectedCollectionIds}
                placeholder="Select Collection..."
                label="Collection"
                multiSelect={true}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-400 mb-2">Status</label>
              <select value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })} className={inputClass}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="DRAFT">Draft</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-ink-400 mb-2">Gross Weight (g)</label>
              <input
                type="number"
                step="0.001"
                min="0"
                placeholder="e.g. 5.50"
                value={formData.gross_weight}
                onChange={e => setFormData({ ...formData, gross_weight: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink-400 mb-2">Net Weight (g)</label>
              <input
                type="number"
                step="0.001"
                min="0"
                placeholder="e.g. 4.80"
                value={formData.net_weight}
                onChange={e => setFormData({ ...formData, net_weight: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="product-type" className="block text-sm font-medium text-ink-400 mb-2">Product Type</label>
              <select id="product-type" value={formData.product_type} onChange={e => setFormData({ ...formData, product_type: e.target.value })} className={inputClass}>
                {PRODUCT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <p className="mt-1 text-xs text-ink-500">Coins do not appear under the Gold and Silver jewellery filters.</p>
            </div>
            <div>
              <label htmlFor="product-brand" className="block text-sm font-medium text-ink-400 mb-2">Brand</label>
              <input id="product-brand" type="text" maxLength={80} value={formData.brand} onChange={e => setFormData({ ...formData, brand: e.target.value })} className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="product-keywords" className="block text-sm font-medium text-ink-400 mb-2">Search Keywords</label>
              <input id="product-keywords" type="text" placeholder="temple, kangan, daily wear" value={formData.keywords} onChange={e => setFormData({ ...formData, keywords: e.target.value })} className={inputClass} />
              <p className="mt-1 text-xs text-ink-500">Other words customers may search for, separated by commas.</p>
            </div>

            <div className="sm:col-span-2 2xl:col-span-3">
              <label htmlFor="product-short-description" className="block text-sm font-medium text-ink-400 mb-2">Short Description</label>
              {/* Grows with the text, so all of it can be read */}
              <textarea id="product-short-description" rows={3} value={formData.short_description} onChange={e => setFormData({ ...formData, short_description: e.target.value })} className={`${fieldClass} block py-2 min-h-[82px] field-sizing-content`} />
            </div>
            <div className="sm:col-span-2 2xl:col-span-3">
              <label className="block text-sm font-medium text-ink-400 mb-2">
                Recommended Products (You May Also Like)
              </label>
              <SearchableMultiSelect
                options={recommendationOptions}
                selectedIds={selectedRecommendationIds}
                onChange={setSelectedRecommendationIds}
                placeholder="Select specific complementary jewellery recommendations..."
                label="Recommended Products"
                multiSelect={true}
              />
            </div>

            {categoryAttributes.map((a) => (
              <div key={a.key}>
                <label htmlFor={`attribute-${a.key}`} className="block text-sm font-medium text-ink-400 mb-2">{a.label}{a.unit ? ` (${a.unit})` : ''}</label>
                <input
                  id={`attribute-${a.key}`}
                  type="text"
                  maxLength={80}
                  value={formData.attributes[a.key] ?? ''}
                  onChange={e => setFormData({ ...formData, attributes: { ...formData.attributes, [a.key]: e.target.value } })}
                  className={inputClass}
                />
              </div>
            ))}
          </div>

          <div className="mt-6 pt-6 border-t border-fg/5">
            <p className="text-sm font-bold text-heading mb-4">Tag Details <span className="font-normal text-ink-500">(not shown to customers)</span></p>
            <div className="grid grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7 gap-4">
              {TAG_FIELDS.map((t) => (
                <div key={t.key}>
                  <label htmlFor={`tag-${t.key}`} className="block text-sm font-medium text-ink-400 mb-2">{t.label}</label>
                  <input
                    id={`tag-${t.key}`}
                    type="text"
                    maxLength={t.key === 'tag_date' ? 20 : t.key === 'size' ? 40 : 80}
                    value={changedTags[t.key] ?? String(savedTags[t.column] ?? '')}
                    onChange={(e) => setChangedTags({ ...changedTags, [t.key]: e.target.value })}
                    className={inputClass}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-fg/5 grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-4">
            {/* Same names and choices as the bulk edit popup on the Products page */}
            <div>
              <label htmlFor="product-website" className="block text-sm font-medium text-ink-400 mb-2">Website and mobile app</label>
              <select
                id="product-website"
                value={formData.on_website_app ? 'SHOW' : 'HIDE'}
                onChange={(e) => setFormData({ ...formData, on_website_app: e.target.value === 'SHOW' })}
                className={inputClass}
              >
                <option value="SHOW">Show on website and app</option>
                <option value="HIDE">{isEditing ? 'Remove from website and app' : 'Do not show'}</option>
              </select>
            </div>
            <div>
              <label htmlFor="product-sold-out" className="block text-sm font-medium text-ink-400 mb-2">When sold out (tagged products)</label>
              <select
                id="product-sold-out"
                value={formData.sold_out_display}
                onChange={(e) => setFormData({ ...formData, sold_out_display: e.target.value })}
                className={inputClass}
              >
                <option value="">Use the website setting</option>
                <option value="SHOW_UNAVAILABLE">Show as unavailable</option>
                <option value="HIDE">Hide from website and app</option>
              </select>
              <p className="mt-1 text-xs text-ink-500">Used only while the product is shown on the website and app.</p>
            </div>
            <div>
              <p className="block text-sm font-medium text-ink-400 mb-2">Homepage</p>
              <label className={`${inputClass} flex items-center space-x-3 cursor-pointer`}>
                <input
                  type="checkbox"
                  checked={formData.is_featured}
                  onChange={async (e) => {
                    const isChecked = e.target.checked;
                    if (isChecked) {
                      try {
                        const res = await fetch(`${API_BASE}/admin/products?limit=1000`, {
                          headers: { 'Authorization': `Bearer ${token}` }
                        });
                        const data = await res.json();
                        let productArray = [];
                        if (Array.isArray(data)) productArray = data;
                        else if (Array.isArray(data.data)) productArray = data.data;
                        else if (data.data && Array.isArray(data.data.data)) productArray = data.data.data;

                        const featuredCount = productArray.filter((p: any) => p.is_featured && p.id !== id).length;
                        if (featuredCount >= 6) {
                          alert('You can only feature a maximum of 6 products on the homepage. Please unfeature another product first.');
                          return;
                        }
                      } catch (err) {
                        console.error('Failed to check featured products count', err);
                      }
                    }
                    setFormData({ ...formData, is_featured: isChecked });
                  }}
                  className="w-5 h-5 rounded border-ink-600 bg-canvas text-info-500 focus:ring-info-500"
                />
                <span className="font-medium">Feature this product</span>
              </label>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-fg/5">
            <label className="block text-sm font-bold text-heading mb-4">Store Availability</label>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-4">
              {branches.map(b => (
                <label key={b.id} className="flex items-start space-x-3 cursor-pointer p-3 rounded-lg border border-fg/5 bg-canvas hover:bg-fg/5 transition">
                  <input
                    type="checkbox"
                    className="w-5 h-5 rounded border-ink-600 bg-surface text-info-500 focus:ring-info-500 mt-0.5"
                    checked={formData.branch_ids.includes(b.id)}
                    onChange={e => {
                      const isChecked = e.target.checked;
                      setFormData((prev: any) => ({
                        ...prev,
                        branch_ids: isChecked
                          ? [...prev.branch_ids, b.id]
                          : prev.branch_ids.filter((id: string) => id !== b.id)
                      }));
                    }}
                  />
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-heading leading-snug">{b.name}</span>
                    <span className="text-xs text-ink-500 mt-1">{b.city || 'No city specified'}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Images */}
        <div className="bg-surface border border-fg/5 rounded-2xl p-6 shadow-2xl">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-heading">Product Images</h3>
            <div className="flex space-x-4">
              <label className="flex items-center space-x-2 text-sm text-info-400 hover:text-info-300 cursor-pointer">
                <UploadCloud className="w-4 h-4" /> <span>Upload Image(s)</span>
                <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} />
              </label>
              <button type="button" onClick={addImage} className="flex items-center space-x-2 text-sm text-info-400 hover:text-info-300">
                <Plus className="w-4 h-4" /> <span>Add URL</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(420px,100%),1fr))] gap-4">
            {formData.images.map((img: any, i: number) => (
              <div key={i} className="flex items-start space-x-3 bg-canvas p-3 rounded-xl border border-fg/5">
                <div className="w-16 h-16 shrink-0 bg-surface-2 rounded-lg flex items-center justify-center border border-fg/10 overflow-hidden">
                  {img.image_url ? <img src={img.image_url?.startsWith('/') ? `${BACKEND_ORIGIN}${img.image_url}` : img.image_url} alt="" className="w-full h-full object-cover" /> : <ImageIcon className="w-6 h-6 text-ink-600" />}
                </div>
                <div className="flex-1 min-w-0 space-y-3">
                  <input type="text" placeholder="Image URL or Path (e.g. /uploads/... or https://...)" required value={img.image_url} onChange={e => updateImage(i, 'image_url', e.target.value)} className="w-full bg-transparent border-b border-fg/10 px-2 py-1 text-heading focus:outline-none focus:border-info-500" />
                  <div className="flex space-x-4 px-2">
                    <label className="flex items-center space-x-2 text-sm text-ink-400">
                      <input type="radio" name="primary_image" checked={img.is_primary} onChange={() => {
                        const newImgs = formData.images.map((img: any) => ({ ...img, is_primary: false }));
                        newImgs[i].is_primary = true;
                        setFormData({ ...formData, images: newImgs });
                      }} />
                      <span>Primary</span>
                    </label>
                  </div>
                </div>
                <button type="button" onClick={() => removeImage(i)} className="p-2 text-ink-500 hover:text-danger-400 mt-2">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {formData.images.length === 0 && <div className="col-span-full text-center py-6 text-ink-500 text-sm border border-dashed border-fg/10 rounded-xl">No images added.</div>}
          </div>
        </div>

        {/* Components */}
        <div className="bg-surface border border-fg/5 rounded-2xl p-6 shadow-2xl">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold text-heading mb-1">Pricing Components</h3>
              <p className="text-xs text-ink-500">Define the metal, stones, and labor charges that make up the final price.</p>
            </div>
            <button type="button" onClick={addComponent} className="flex items-center space-x-2 px-3 py-1.5 bg-info-500/10 text-info-400 rounded-lg hover:bg-info-500/20 text-sm font-medium">
              <Plus className="w-4 h-4" /> <span>Add Component</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-fg/5">
            <table className="w-full min-w-[1040px] table-fixed text-[13px]">
              <thead className="bg-surface text-xs uppercase tracking-wider text-ink-500">
                <tr>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-left font-medium">Item</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-left font-medium w-[142px]">Type</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-left font-medium">Material</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-left font-medium">Purity</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-left font-medium">Rate link</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-right font-medium w-[98px]">Weight</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-left font-medium w-[58px]">Unit</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-left font-medium w-[198px]">Labour</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 text-right font-medium w-[106px]">Stone / Other ₹</th>
                  <th className="px-1 first:pl-2 last:pr-2 py-2 w-[44px]" />
                </tr>
              </thead>
              <tbody>
                {formData.components.map((comp: any, i: number) => {
                  const isMetal = comp.component_type === 'METAL';
                  const isMaking = comp.component_type === 'MAKING' || comp.component_type === 'MAKING_CHARGE';
                  const isStone = comp.component_type === 'STONE' || comp.component_type === 'OTHER';
                  const labourMode = comp.labour_type || (isMetal ? 'PERCENT' : 'FIXED');
                  const cell = 'w-full bg-surface border border-fg/10 rounded px-1.5 py-1 text-heading disabled:opacity-40 disabled:cursor-not-allowed';
                  return (
                    <tr key={i} className="border-t border-fg/5">
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        <input type="text" placeholder="e.g. SPRING" value={comp.metadata?.label || ''} onChange={e => updateComponent(i, 'metadata', { ...(comp.metadata || {}), label: e.target.value })} className={cell} />
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        <select value={comp.component_type} onChange={e => updateComponent(i, 'component_type', e.target.value)} className={cell}>
                          <option value="METAL">Metal</option>
                          <option value="DIAMOND">Diamond</option>
                          <option value="STONE">Stone</option>
                          <option value="OTHER">Other</option>
                          <option value="MAKING">Making Charge</option>
                        </select>
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        <input type="text" placeholder="e.g. GOLD" value={comp.material || ''} onChange={e => updateComponent(i, 'material', e.target.value)} className={cell} />
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        <PurityInput material={comp.material} placeholder="e.g. 22K" value={comp.purity || ''} onChange={v => updateComponent(i, 'purity', v)} className={cell} />
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        <input type="text" placeholder="e.g. GOLD_22K" value={comp.rate_source || ''} onChange={e => updateComponent(i, 'rate_source', e.target.value)} className={cell} />
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        <input type="number" step="0.001" placeholder={isMetal && formData.net_weight ? `Net ${formData.net_weight}` : ''} value={comp.weight ?? ''} onChange={e => updateComponent(i, 'weight', e.target.value)} className={`${cell} text-right`} />
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        <input type="text" placeholder="GM / CT" value={comp.weight_unit || ''} onChange={e => updateComponent(i, 'weight_unit', e.target.value)} className={cell} />
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        {isMaking ? (
                          <input type="number" step="0.01" title="Making charge %" value={comp.percentage_charge ?? ''} onChange={e => updateComponent(i, 'percentage_charge', e.target.value)} className={`${cell} text-right`} />
                        ) : (
                          <div className="flex gap-1">
                            <select value={labourMode} onChange={e => updateComponent(i, 'labour_type', e.target.value)} className={`${cell} min-w-[122px]`} title="How labour is taken on this row">
                              <option value="PERCENT">% of Amount</option>
                              <option value="FIXED">Fixed</option>
                            </select>
                            <input type="number" step="0.01" value={(labourMode === 'PERCENT' ? comp.percentage_charge : comp.labour_amount) ?? ''} onChange={e => updateComponent(i, labourMode === 'PERCENT' ? 'percentage_charge' : 'labour_amount', e.target.value)} className={`${cell} text-right`} />
                          </div>
                        )}
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1">
                        <input type="number" step="0.01" disabled={!isStone} title="Value of this stone or other item" value={comp.fixed_charge ?? ''} onChange={e => updateComponent(i, 'fixed_charge', e.target.value)} className={`${cell} text-right`} />
                      </td>
                      <td className="px-1 first:pl-2 last:pr-2 py-1 text-right">
                        <button type="button" onClick={() => removeComponent(i)} className="p-1.5 bg-danger-500/10 text-danger-400 rounded hover:bg-danger-500/20" title="Remove row">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {formData.components.length === 0 && <div className="text-center py-6 text-ink-500 text-sm">No pricing components defined. The website shows “Price on request” until you add a metal row with its weight.</div>}
          </div>
          <p className="mt-2 text-xs text-ink-500">Labour: choose % of Amount (the % is taken on that row&apos;s own value) or Fixed (the Rs amount is taken as typed). A blank metal weight uses the product Net Weight.</p>

          {formData.components.length > 0 && pricePreview && (
            <div className="mt-6 bg-canvas border border-gold-500/25 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gold-400">
                  Live Pricing Engine Preview
                </span>
                <span className="text-xs text-ink-400">
                  {previewLoading ? 'Recalculating...' : `GST ${pricePreview.gst_rate}% applied`}
                </span>
              </div>
              {pricePreview.rate_missing && (
                <p role="alert" className="text-sm text-warning-300">{pricePreview.rate_missing}</p>
              )}
              {!pricePreview.rate_missing && (
                <p className="text-xs text-ink-400">
                  Making charge: {pricePreview.making_source === 'RULE' ? 'from a pricing rule' : pricePreview.making_source === 'DEFAULT' ? 'default %, because this product and the pricing rules have none' : 'typed on this product'}
                  {pricePreview.price_breakup.discount > 0 && ` • Discount rule: −₹${pricePreview.price_breakup.discount.toLocaleString('en-IN')}`}
                </p>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-7 gap-3 text-xs">
                <div>
                  <span className="text-ink-500 block">Gold / Metal</span>
                  <span className="text-heading font-semibold">₹{pricePreview.price_breakup.gold.toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-ink-500 block">Diamond</span>
                  <span className="text-heading font-semibold">₹{pricePreview.price_breakup.diamond.toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-ink-500 block">Making / Labour</span>
                  <span className="text-heading font-semibold">₹{pricePreview.price_breakup.making.toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-ink-500 block">Stone / Other</span>
                  <span className="text-heading font-semibold">
                    ₹{(pricePreview.price_breakup.stone + pricePreview.price_breakup.other).toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-ink-500 block">Before GST</span>
                  <span className="text-heading font-bold text-sm">₹{(pricePreview.price_breakup.subtotal - pricePreview.price_breakup.discount).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-ink-500 block">GST ({pricePreview.gst_rate}%)</span>
                  <span className="text-heading font-semibold">₹{pricePreview.price_breakup.gst.toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-ink-500 block">Including GST</span>
                  <span className="text-gold-400 font-bold text-sm">₹{pricePreview.price.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {id && <PriceHistoryPanel productId={id} />}

        <div className="flex flex-wrap justify-end gap-4">
          <button type="button" onClick={() => navigate('/products')} className="px-6 py-3 rounded-xl text-ink-400 font-medium hover:text-heading transition">Cancel</button>
          <button type="submit" disabled={saving} className="px-8 py-3 rounded-xl bg-info-600 hover:bg-info-700 text-on-color font-bold transition flex items-center space-x-2 disabled:opacity-50">
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            <span>Save Product</span>
          </button>
          {isEditing && (linkedPieces.some((p) => !p.is_catalog_ready) || formData.status !== 'ACTIVE') && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitProduct(true)}
              className="px-8 py-3 rounded-xl bg-success-600 hover:bg-success-700 text-on-color font-bold transition flex items-center space-x-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
              <span>Save &amp; Approve for Barcode Outward</span>
            </button>
          )}
        </div>

      </form>
    </div>
  );
}
