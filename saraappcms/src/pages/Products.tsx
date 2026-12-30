import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Loader2,
  AlertCircle,
  UploadCloud,
  Barcode,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useNavigate } from 'react-router-dom';
import { DataTable, type Column } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { apiRequest, API_BASE } from '../utils/api';
import { purityLabel } from '../utils/liveRates';
import { tagDetailsOf } from '../utils/itemRow';
import { centerCards } from '../utils/centerCounts';
import { bulkEditChanges, savedBulkValues, type BulkEditProduct } from '../utils/bulkEdit';
import { previewUrl } from './website/websiteApi';
import { downloadProductsExcel } from '../utils/productExcel';
import { askConfirm } from '../store/askStore';
import { notify } from '../utils/notify';

interface Product extends BulkEditProduct {
  id: string;
  sku: string;
  name: string;
  status: string;
  is_featured: boolean;
  price?: number;
  gst_rate?: number;
  price_breakup?: {
    gold: number;
    diamond: number;
    making: number;
    stone: number;
    other: number;
    subtotal: number;
    gst: number;
    total: number;
  };
  images: { image_url: string; is_primary: boolean }[];
  /** Photos for the CMS only, the main one first */
  system_photos?: string[];
  category?: { name: string };
  collection?: { name: string };
  created_at?: string;
  /** Tag details of the shop, such as Center Name */
  metadata?: unknown;
  facts?: { materials: string[]; purity: string | null; net_weight: number | null; gross_weight: number | null };
  jewelleryPieces?: Array<{
    id: string;
    piece_code: string;
    barcode?: string | null;
    is_catalog_ready: boolean;
    current_status: string;
  }>;
}

interface CatalogQueueItem {
  pieceId: string;
  pieceCode: string;
  barcode: string;
  itemName: string;
  material: string;
  purity: string;
  grossWeightGm: number;
  netWeightGm: number;
  stoneWeightGm: number;
  diamondWeightCt: number;
  purchaseVoucherNumber?: string | null;
  currentStatus: string;
  isBlockedForDispatch: boolean;
  isCatalogReady: boolean;
  productId?: string | null;
  livePrice: number;
  checklist: {
    hasCategory: boolean;
    hasCollection: boolean;
    hasImages: boolean;
    hasRecommendations: boolean;
  };
  product?: {
    id: string;
    sku: string;
    category?: { name: string } | null;
    collection?: { name: string } | null;
    images?: Array<{ image_url: string }>;
  } | null;
}

const productCount = (n: number) => `${n} ${n === 1 ? 'product' : 'products'}`;

export default function Products() {
  const { token } = useAuthStore();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [queueItems, setQueueItems] = useState<CatalogQueueItem[]>([]);
  const [activeView, setActiveView] = useState<'CATALOG' | 'QUEUE'>('CATALOG');
  const [queueFilter, setQueueFilter] = useState<'PENDING' | 'READY' | 'ALL'>('PENDING');
  const [loading, setLoading] = useState(true);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** A change of many products that is being saved */
  const [working, setWorking] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showFeaturedOnly, setShowFeaturedOnly] = useState<boolean>(false);

  // Bulk Edit State
  const [bulkEditIds, setBulkEditIds] = useState<string[]>([]);
  const [isBulkEditModalOpen, setIsBulkEditModalOpen] = useState(false);
  const [bulkEditCategory, setBulkEditCategory] = useState<string>('');
  const [bulkEditCollection, setBulkEditCollection] = useState<string>('');
  const [bulkWebsite, setBulkWebsite] = useState<string>('');
  const [bulkSoldOut, setBulkSoldOut] = useState<string>('');
  const [allCategories, setAllCategories] = useState<{id: string, name: string}[]>([]);
  const [allCollections, setAllCollections] = useState<{id: string, name: string}[]>([]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, qRes] = await Promise.all([
        fetch(`${API_BASE}/admin/products?limit=10000`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        apiRequest<{ data: CatalogQueueItem[] }>(
          `/admin/products/catalog-queue?filter=${queueFilter}`,
          token,
        ).catch(() => ({ data: [] })),
      ]);

      if (!prodRes.ok) {
        if (prodRes.status === 401) {
          throw new Error('Your session has expired. Please sign out and sign back in.');
        }
        throw new Error('Failed to fetch products');
      }
      const data = await prodRes.json();

      let productArray: Product[] = [];
      if (Array.isArray(data)) productArray = data;
      else if (Array.isArray(data.data)) productArray = data.data;
      else if (data.data && Array.isArray(data.data.data)) productArray = data.data.data;

      setProducts(productArray);
      setQueueItems(qRes.data || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch products');
    } finally {
      setLoading(false);
    }
  }, [token, queueFilter]);

  const fetchTaxonomy = useCallback(async () => {
    if (!token) return;
    try {
      const [catRes, colRes] = await Promise.all([
        fetch(`${API_BASE}/admin/categories`, { headers: { 'Authorization': `Bearer ${token}` } }),
        fetch(`${API_BASE}/collections`)
      ]);
      const catData = await catRes.json();
      const colData = await colRes.json();
      setAllCategories(catData.data || catData);
      setAllCollections(colData.data || colData);
    } catch (err) {
      console.error(err);
    }
  }, [token]);

  useEffect(() => {
    void fetchProducts();
    void fetchTaxonomy();
  }, [fetchProducts, fetchTaxonomy]);

  const handleQuickPublish = async (productId: string) => {
    if (!token) return;
    setPublishingId(productId);
    try {
      const res = await apiRequest<{ message: string }>(
        `/admin/products/${productId}/publish-catalog`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ apply_to_sibling_pieces: false }),
        },
      );
      notify.done(res.message);
      await fetchProducts();
    } catch (err: unknown) {
      notify.error(err, 'Publish failed');
    } finally {
      setPublishingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return notify.error('No auth token found.');
    if (!(await askConfirm({ title: 'Delete this product?', text: 'Are you sure you want to delete this product?', yes: 'Delete', danger: true }))) return;

    try {
      const res = await fetch(`${API_BASE}/admin/products/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Failed to delete');
      }

      fetchProducts();
    } catch (err: any) {
      notify.error(err);
    }
  };

  const handleBulkDelete = async (ids: string[]) => {
    if (!token) return notify.error('No auth token found.');
    setWorking(`Deleting ${productCount(ids.length)}…`);
    try {
      // One request for all of them: the server finishes it, also when this page is closed
      const { data } = await apiRequest<{ data: { deleted: number } }>('/admin/products/bulk-delete', token, { method: 'POST', body: JSON.stringify({ productIds: ids }) });
      notify.done(`${productCount(data.deleted)} deleted`);
    } catch (err) {
      notify.error(err, 'The products could not be deleted');
    } finally {
      setWorking(null);
    }
    void fetchProducts();
  };

  const bulkEditProducts = products.filter((p) => bulkEditIds.includes(p.id));
  const bulkShownCount = bulkEditProducts.filter((p) => p.on_website_app).length;

  /** Opens with what is saved now, so earlier changes can be seen. */
  const openBulkEdit = (ids: string[]) => {
    const saved = savedBulkValues(products.filter((p) => ids.includes(p.id)));
    setBulkEditIds(ids);
    setBulkEditCategory(saved.category);
    setBulkEditCollection(saved.collection);
    setBulkWebsite(saved.website);
    setBulkSoldOut(saved.soldOut);
    setIsBulkEditModalOpen(true);
  };

  const handleBulkEditSubmit = async () => {
    if (!token) return;
    setIsBulkEditModalOpen(false);

    const changes = bulkEditChanges(
      { category: bulkEditCategory, collection: bulkEditCollection, website: bulkWebsite, soldOut: bulkSoldOut },
      savedBulkValues(bulkEditProducts),
    );
    const send = (path: string, change: object) =>
      apiRequest(`/admin/products/${path}`, token, { method: 'PATCH', body: JSON.stringify({ productIds: bulkEditIds, ...change }) });

    if (Object.keys(changes.product).length + Object.keys(changes.listing).length === 0) return notify.check('Nothing was changed');

    setWorking(`Changing ${productCount(bulkEditIds.length)}…`);
    try {
      if (Object.keys(changes.product).length > 0) await send('bulk-update', changes.product);
      if (Object.keys(changes.listing).length > 0) await send('website-listing', changes.listing);
      notify.done(`${productCount(bulkEditIds.length)} changed`);

      setBulkEditIds([]);
      setBulkEditCategory('');
      setBulkEditCollection('');
      setBulkWebsite('');
      setBulkSoldOut('');
      void fetchProducts();
    } catch (err: any) {
      notify.error(err);
    } finally {
      setWorking(null);
    }
  };

  const uniqueCategories = useMemo(() => {
    return Array.from(new Set(products.filter(p => p.category?.name).map(p => p.category!.name))).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    let result = products;
    if (selectedCategory !== 'All') {
      result = result.filter(p => p.category?.name === selectedCategory);
    }
    if (showFeaturedOnly) {
      result = result.filter(p => p.is_featured);
    }
    return result;
  }, [products, selectedCategory, showFeaturedOnly]);

  const activeCount = filteredProducts.filter(p => p.status === 'ACTIVE').length;
  const inactiveCount = filteredProducts.filter(p => p.status !== 'ACTIVE').length;
  const centers = useMemo(() => centerCards(filteredProducts), [filteredProducts]);

  const columns = useMemo<Column<Product>[]>(
    () => [
      {
        id: 'name',
        header: 'Product',
        type: 'text',
        value: (p) => p.name,
        cell: (row) => {
          const product = row;
          const photo = product.system_photos?.[0] ?? (product.images?.find((img) => img.is_primary) || product.images?.[0])?.image_url;

          return (
            <div className="flex items-center space-x-4">
              {photo ? (
                <img
                  src={previewUrl(photo)}
                  alt={product.name}
                  loading="lazy"
                  className="w-12 h-12 rounded-lg object-cover bg-canvas"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-canvas border border-fg/10 flex items-center justify-center text-xs text-ink-500">No Img</div>
              )}
              <div>
                <span className="text-heading font-bold block text-base">{product.name}</span>
                {product.is_featured && (
                  <span className="inline-block mt-1 text-xs text-warning-500 font-medium bg-warning-500/10 px-2 py-0.5 rounded">Featured</span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'sku',
        header: 'SKU',
        type: 'text',
        value: (p) => p.sku,
        cell: (row) => (
          <div className="space-y-1">
            <span className="text-ink-300 font-mono bg-fg/5 px-2 py-1 rounded text-sm inline-block whitespace-nowrap">{row.sku}</span>
            {row.jewelleryPieces && row.jewelleryPieces.length > 0 && (
              <span className="block text-[11px] font-mono text-cyan-300">
                Piece: {row.jewelleryPieces[0].barcode || row.jewelleryPieces[0].piece_code}
              </span>
            )}
          </div>
        ),
      },
      { id: 'category', header: 'Category', type: 'choice', value: (p) => p.category?.name },
      { id: 'collection', header: 'Collection', type: 'choice', value: (p) => p.collection?.name, hidden: true },
      { id: 'center', header: 'Center Name', type: 'choice', value: (p) => tagDetailsOf(p.metadata).center },
      { id: 'metal', header: 'Metal', type: 'choice', value: (p) => p.facts?.materials.map((m) => m.charAt(0) + m.slice(1).toLowerCase()) },
      { id: 'purity', header: 'Purity', type: 'choice', value: (p) => p.facts?.purity },
      { id: 'net_weight', header: 'Net Weight', type: 'weight', value: (p) => p.facts?.net_weight, total: true },
      { id: 'gross_weight', header: 'Gross Weight', type: 'weight', value: (p) => p.facts?.gross_weight, hidden: true },
      // 0 means "no price yet", not free
      {
        id: 'price',
        header: 'Live Price',
        type: 'money',
        value: (p) => p.price || null,
        cell: (row) => {
          const price = row.price ?? 0;
          const breakup = row.price_breakup;
          if (!price) {
            return <span className="text-xs text-ink-500">—</span>;
          }
          return (
            <div>
              <span className="text-gold-400 font-bold text-sm">₹{price.toLocaleString('en-IN')}</span>
              {breakup && <span className="block text-[11px] text-ink-500">Incl. {row.gst_rate ?? 3}% GST</span>}
            </div>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        type: 'choice',
        value: (p) => (p.status === 'ACTIVE' ? 'Active' : p.status === 'DRAFT' ? 'Draft' : 'Inactive'),
        cell: (row) => (
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
              row.status === 'ACTIVE'
                ? 'bg-success-500/10 text-success-400 border border-success-500/20'
                : row.status === 'DRAFT'
                  ? 'bg-warning-500/10 text-warning-300 border border-warning-500/25'
                  : 'bg-danger-500/10 text-danger-400 border border-danger-500/20'
            }`}
          >
            {row.status === 'ACTIVE' ? 'Active' : row.status === 'DRAFT' ? 'Draft • Pending' : 'Inactive'}
          </span>
        ),
      },
      { id: 'featured', header: 'Featured', type: 'choice', value: (p) => (p.is_featured ? 'Yes' : 'No'), hidden: true },
      { id: 'barcode', header: 'Barcode', type: 'text', value: (p) => p.jewelleryPieces?.map((x) => x.barcode || x.piece_code), hidden: true },
      { id: 'photos', header: 'Website Photos', type: 'number', value: (p) => p.images?.length ?? 0, hidden: true },
      { id: 'created', header: 'Added on', type: 'date', value: (p) => p.created_at, hidden: true },
    ],
    [],
  );

  const rowActions = (row: Product) => (
    <div className="flex items-center space-x-3">
      <button
        onClick={() => navigate(`/products/edit/${row.id}`)}
        className="p-2 text-ink-400 hover:text-heading hover:bg-fg/5 rounded-lg transition"
      >
        <Edit2 className="w-4 h-4" />
      </button>
      <button onClick={() => handleDelete(row.id)} className="p-2 text-ink-400 hover:text-danger-400 hover:bg-danger-500/10 rounded-lg transition">
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <div className="pb-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-heading mb-2">Products</h2>
          <p className="text-ink-400">Manage your entire jewellery catalogue.</p>
        </div>
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => navigate('/products/import')}
            className="flex items-center space-x-2 px-4 py-2 bg-surface text-heading border border-fg/10 rounded-lg hover:bg-fg/5 transition"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Excel Upload</span>
          </button>
          <button
            onClick={() => navigate('/products/bulk')}
            className="flex items-center space-x-2 px-4 py-2 bg-info-600 text-on-color rounded-lg hover:bg-info-700 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      <SummaryCards 
        cards={[
          { label: 'Total Products', value: filteredProducts.length, color: 'text-info-400' },
          { label: 'Active Products', value: activeCount, color: 'text-success-400' },
          { label: 'Draft / Inactive', value: inactiveCount, color: 'text-warning-400' },
          { label: 'Barcode Enrichment Queue', value: queueItems.filter((q) => !q.isCatalogReady).length, color: 'text-cyan-400' },
        ]} 
      />

      <SummaryCards cards={centers} />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveView('CATALOG')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition ${
              activeView === 'CATALOG'
                ? 'bg-info-600 text-on-color border-info-500'
                : 'bg-surface text-ink-300 border-fg/10 hover:border-fg/25'
            }`}
          >
            All Catalog Products ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('QUEUE')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition inline-flex items-center gap-2 ${
              activeView === 'QUEUE'
                ? 'bg-warning-500 text-on-accent border-warning-400'
                : 'bg-surface text-warning-300 border-warning-500/30 hover:border-warning-400/60'
            }`}
          >
            <Barcode className="w-4 h-4" />
            <span>
              Barcode Enrichment Queue ({queueItems.filter((q) => !q.isCatalogReady).length} pending)
            </span>
          </button>
        </div>

        {activeView === 'QUEUE' && (
          <div className="flex items-center gap-2">
            {(['PENDING', 'READY', 'ALL'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setQueueFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  queueFilter === f
                    ? 'bg-fg/15 text-heading border-fg/30'
                    : 'bg-surface text-ink-400 border-fg/10'
                }`}
              >
                {f === 'PENDING' ? 'Awaiting Enrichment' : f === 'READY' ? 'Ready for Outward' : 'All Tagged'}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="bg-danger-500/10 border border-danger-500/20 p-4 rounded-xl mb-8 flex items-start space-x-3 text-danger-400">
          <AlertCircle className="w-5 h-5" />
          <p>{error}</p>
        </div>
      )}

      {working && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-info-500/20 bg-info-500/10 p-4 text-info-400">
          <Loader2 className="w-5 h-5 animate-spin" /> {working}
        </p>
      )}

      {loading && products.length === 0 ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-info-500 animate-spin" />
        </div>
      ) : activeView === 'QUEUE' ? (
        <div className="bg-surface border border-fg/10 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase text-ink-400">
              <tr>
                <th className="px-4 py-3">Barcode &amp; Piece</th>
                <th className="px-4 py-3">Jewellery Details &amp; Weights</th>
                <th className="px-4 py-3">Pricing Engine Price</th>
                <th className="px-4 py-3">Enrichment Checklist</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fg/5">
              {queueItems.map((row) => (
                <tr key={row.pieceId} className="hover:bg-fg/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-cyan-300">{row.barcode}</div>
                    <div className="font-mono text-xs text-ink-400">
                      {row.pieceCode} {row.purchaseVoucherNumber ? `• ${row.purchaseVoucherNumber}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-heading font-semibold">{row.itemName}</div>
                    <div className="text-xs text-ink-400 font-mono">
                      {row.material} {purityLabel(row.purity, row.material)} • Gross {row.grossWeightGm}g / Net {row.netWeightGm}g
                      {row.diamondWeightCt > 0 ? ` / Dia ${row.diamondWeightCt}ct` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-bold text-gold-400">
                      ₹{(row.livePrice || 0).toLocaleString('en-IN')}
                    </span>
                    <span className="block text-[11px] text-ink-500">Live from Pricing Engine</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className={`px-2 py-0.5 rounded border ${row.checklist.hasCategory ? 'bg-success-500/10 text-success-300 border-success-500/30' : 'bg-fg/5 text-ink-400 border-fg/10'}`}>
                        Cat {row.product?.category?.name ? `(${row.product.category.name})` : row.checklist.hasCategory ? '✓' : '✕'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${row.checklist.hasCollection ? 'bg-success-500/10 text-success-300 border-success-500/30' : 'bg-fg/5 text-ink-400 border-fg/10'}`}>
                        Col {row.product?.collection?.name ? `(${row.product.collection.name})` : row.checklist.hasCollection ? '✓' : '✕'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${row.checklist.hasImages ? 'bg-success-500/10 text-success-300 border-success-500/30' : 'bg-fg/5 text-ink-400 border-fg/10'}`}>
                        Imgs {row.checklist.hasImages ? '✓' : '✕'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${row.checklist.hasRecommendations ? 'bg-success-500/10 text-success-300 border-success-500/30' : 'bg-fg/5 text-ink-400 border-fg/10'}`}>
                        Recs {row.checklist.hasRecommendations ? '✓' : '✕'}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {row.productId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/products/edit/${row.productId}`)}
                        className="px-3 py-1.5 bg-info-600 hover:bg-info-700 text-on-color rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{row.isCatalogReady ? 'Edit Catalog' : 'Enrich & Publish'}</span>
                      </button>
                    )}
                    {row.productId && !row.isCatalogReady && row.checklist.hasCategory && (
                      <button
                        type="button"
                        disabled={publishingId === row.productId}
                        onClick={() => handleQuickPublish(row.productId!)}
                        className="px-3 py-1.5 bg-success-600 hover:bg-success-700 disabled:opacity-50 text-on-color rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{publishingId === row.productId ? 'Publishing...' : 'Approve Outward'}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {queueItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-ink-500 text-sm">
                    No tagged barcoded pieces found in this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <DataTable
          name="products"
          title="Products"
          data={filteredProducts}
          columns={columns}
          actions={rowActions}
          onDeleteSelected={handleBulkDelete}
          onBulkEditSelected={openBulkEdit}
          excelDownload={(rows) => downloadProductsExcel(API_BASE, rows.map((p) => p.id), token ?? '')}
          toolbarActions={
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setShowFeaturedOnly(!showFeaturedOnly)}
                className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${showFeaturedOnly ? 'bg-warning-500/10 text-warning-500 border-warning-500/20' : 'bg-surface-3 text-ink-400 border-fg/10 hover:text-heading'}`}
              >
                {showFeaturedOnly ? 'Show All' : 'Show Featured'}
              </button>
              <select 
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-surface-3 border border-fg/10 text-heading px-3 py-2 rounded-lg text-sm font-medium focus:outline-none focus:ring-1 focus:ring-info-500"
              >
                <option value="All">All Categories ({products.length})</option>
                {uniqueCategories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat} ({products.filter(p => p.category?.name === cat).length})
                  </option>
                ))}
              </select>
            </div>
          }
        />
      )}

      {isBulkEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/50 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 p-6 rounded-2xl w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-bold text-heading mb-4">Bulk Edit Products ({bulkEditIds.length})</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-ink-400 mb-1">Update Category</label>
                <select 
                  value={bulkEditCategory} 
                  onChange={e => setBulkEditCategory(e.target.value)}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading"
                >
                  <option value="">-- No Change --</option>
                  <option value="CLEAR">-- Clear Category --</option>
                  {allCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-ink-400 mb-1">Update Collection</label>
                <select 
                  value={bulkEditCollection} 
                  onChange={e => setBulkEditCollection(e.target.value)}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading"
                >
                  <option value="">-- No Change --</option>
                  <option value="CLEAR">-- Clear Collection --</option>
                  {allCollections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-ink-400 mb-1">Website and mobile app</label>
                <select
                  value={bulkWebsite}
                  onChange={e => setBulkWebsite(e.target.value)}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading"
                >
                  <option value="">-- No Change --</option>
                  <option value="SHOW">Show on website and app</option>
                  <option value="HIDE">Remove from website and app</option>
                </select>
                {bulkShownCount > 0 && bulkShownCount < bulkEditProducts.length && (
                  <p className="mt-1 text-xs text-ink-500">Now: {bulkShownCount} shown, {bulkEditProducts.length - bulkShownCount} removed.</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-ink-400 mb-1">When sold out (tagged products)</label>
                <select
                  value={bulkSoldOut}
                  onChange={e => setBulkSoldOut(e.target.value)}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading"
                >
                  <option value="">-- No Change --</option>
                  <option value="CLEAR">-- Use the website setting --</option>
                  <option value="SHOW_UNAVAILABLE">Show as unavailable</option>
                  <option value="HIDE">Hide from website and app</option>
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button 
                onClick={() => setIsBulkEditModalOpen(false)}
                className="px-4 py-2 text-ink-400 hover:text-heading"
              >
                Cancel
              </button>
              <button 
                onClick={handleBulkEditSubmit}
                className="px-4 py-2 bg-info-600 hover:bg-info-700 text-on-color rounded-lg font-medium"
              >
                Apply Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
