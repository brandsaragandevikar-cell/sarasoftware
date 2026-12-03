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
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { apiRequest } from '../utils/api';

interface Product {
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
  category?: { name: string };
  collection?: { name: string };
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
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showFeaturedOnly, setShowFeaturedOnly] = useState<boolean>(false);

  // Bulk Edit State
  const [bulkEditIds, setBulkEditIds] = useState<string[]>([]);
  const [isBulkEditModalOpen, setIsBulkEditModalOpen] = useState(false);
  const [bulkEditCategory, setBulkEditCategory] = useState<string>('');
  const [bulkEditCollection, setBulkEditCollection] = useState<string>('');
  const [allCategories, setAllCategories] = useState<{id: string, name: string}[]>([]);
  const [allCollections, setAllCollections] = useState<{id: string, name: string}[]>([]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, qRes] = await Promise.all([
        fetch('http://localhost:3000/api/admin/products?limit=10000', {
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
        fetch('http://localhost:3000/api/admin/categories', { headers: { 'Authorization': `Bearer ${token}` } }),
        fetch('http://localhost:3000/api/collections')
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
      alert(res.message);
      await fetchProducts();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Publish failed');
    } finally {
      setPublishingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return alert('No auth token found.');
    if (!confirm('Are you sure you want to delete this product?')) return;

    try {
      const res = await fetch(`http://localhost:3000/api/admin/products/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Failed to delete');
      }

      fetchProducts();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleBulkDelete = async (ids: string[]) => {
    if (!token) return alert('No auth token found.');
    setLoading(true);
    try {
      await Promise.all(ids.map(id =>
        fetch(`http://localhost:3000/api/admin/products/${id}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        })
      ));
      fetchProducts();
    } catch (err: any) {
      alert("Failed to delete some products");
      setLoading(false);
    }
  };

  const openBulkEdit = (ids: string[]) => {
    setBulkEditIds(ids);
    setBulkEditCategory('');
    setBulkEditCollection('');
    setIsBulkEditModalOpen(true);
  };

  const handleBulkEditSubmit = async () => {
    if (!token) return;
    setLoading(true);
    setIsBulkEditModalOpen(false);

    const payload: any = { productIds: bulkEditIds };
    if (bulkEditCategory === 'CLEAR') payload.category_id = null;
    else if (bulkEditCategory !== '') payload.category_id = bulkEditCategory;
    
    if (bulkEditCollection === 'CLEAR') payload.collection_id = null;
    else if (bulkEditCollection !== '') payload.collection_id = bulkEditCollection;

    try {
      const res = await fetch(`http://localhost:3000/api/admin/products/bulk-update`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Bulk update failed');
      
      setBulkEditIds([]);
      setBulkEditCategory('');
      setBulkEditCollection('');
      fetchProducts();
    } catch (err: any) {
      alert(err.message);
      setLoading(false);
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

  const columns = useMemo<ColumnDef<Product, unknown>[]>(() => [
    {
      id: 'select',
      header: ({ table }) => (
        <input
          type="checkbox"
          className="w-4 h-4 rounded border-gray-600 text-indigo-600 focus:ring-indigo-500 bg-[#0a0a0a]"
          checked={table.getIsAllPageRowsSelected()}
          onChange={table.getToggleAllPageRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          className="w-4 h-4 rounded border-gray-600 text-indigo-600 focus:ring-indigo-500 bg-[#0a0a0a]"
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
        />
      ),
      size: 40,
    },
    {
      accessorKey: 'name',
      header: 'Product',
      cell: ({ row }) => {
        const product = row.original;
        const primaryImage = product.images?.find(img => img.is_primary) || product.images?.[0];
        
        return (
          <div className="flex items-center space-x-4">
            {primaryImage ? (
              <img src={primaryImage.image_url?.startsWith('/') ? `http://localhost:3000${primaryImage.image_url}` : primaryImage.image_url} alt={product.name} className="w-12 h-12 rounded-lg object-cover bg-[#0a0a0a]" />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-[#0a0a0a] border border-white/10 flex items-center justify-center text-xs text-gray-500">No Img</div>
            )}
            <div>
              <span className="text-white font-bold block text-base">{product.name}</span>
              {product.is_featured && <span className="inline-block mt-1 text-xs text-amber-500 font-medium bg-amber-500/10 px-2 py-0.5 rounded">Featured</span>}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'sku',
      header: 'SKU',
      cell: ({ row }) => (
        <div className="space-y-1">
          <span className="text-gray-300 font-mono bg-white/5 px-2 py-1 rounded text-sm inline-block">
            {row.original.sku}
          </span>
          {row.original.jewelleryPieces && row.original.jewelleryPieces.length > 0 && (
            <span className="block text-[11px] font-mono text-cyan-300">
              Piece: {row.original.jewelleryPieces[0].barcode || row.original.jewelleryPieces[0].piece_code}
            </span>
          )}
        </div>
      ),
    },
    {
      id: 'taxonomy',
      header: 'Taxonomy',
      cell: ({ row }) => (
        <div>
          <span className="text-gray-400 text-sm block">Cat: <span className="text-gray-300">{row.original.category?.name || '-'}</span></span>
          <span className="text-gray-400 text-sm block">Col: <span className="text-gray-300">{row.original.collection?.name || '-'}</span></span>
        </div>
      ),
    },
    {
      accessorKey: 'price',
      header: 'Live Price',
      cell: ({ row }) => {
        const price = row.original.price ?? 0;
        const breakup = row.original.price_breakup;
        if (!price) {
          return <span className="text-xs text-gray-500">—</span>;
        }
        return (
          <div>
            <span className="text-yellow-400 font-bold text-sm">
              ₹{price.toLocaleString('en-IN')}
            </span>
            {breakup && (
              <span className="block text-[11px] text-gray-500">
                Incl. {row.original.gst_rate ?? 3}% GST
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
          row.original.status === 'ACTIVE' 
            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            : row.original.status === 'DRAFT'
              ? 'bg-amber-500/10 text-amber-300 border border-amber-500/25'
              : 'bg-red-500/10 text-red-400 border border-red-500/20'
        }`}>
          {row.original.status === 'ACTIVE'
            ? 'Active'
            : row.original.status === 'DRAFT'
              ? 'Draft • Pending'
              : 'Inactive'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex items-center space-x-3">
          <button onClick={() => navigate(`/products/edit/${row.original.id}`)} className="p-2 text-gray-400 hover:text-white hover:bg-white/5 rounded-lg transition">
            <Edit2 className="w-4 h-4" />
          </button>
          <button onClick={() => handleDelete(row.original.id)} className="p-2 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ], [navigate]);

  return (
    <div className="max-w-7xl mx-auto pb-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-white mb-2">Products</h2>
          <p className="text-gray-400">Manage your entire jewellery catalogue.</p>
        </div>
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => navigate('/products/import')}
            className="flex items-center space-x-2 px-4 py-2 bg-[#141414] text-white border border-white/10 rounded-lg hover:bg-white/5 transition"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Bulk Import</span>
          </button>
          <button 
            onClick={() => navigate('/products/new')}
            className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      <SummaryCards 
        cards={[
          { label: 'Total Products', value: filteredProducts.length, color: 'text-indigo-400' },
          { label: 'Active Products', value: activeCount, color: 'text-emerald-400' },
          { label: 'Draft / Inactive', value: inactiveCount, color: 'text-amber-400' },
          { label: 'Barcode Enrichment Queue', value: queueItems.filter((q) => !q.isCatalogReady).length, color: 'text-cyan-400' },
        ]} 
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveView('CATALOG')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition ${
              activeView === 'CATALOG'
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-[#141414] text-gray-300 border-white/10 hover:border-white/25'
            }`}
          >
            All Catalog Products ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('QUEUE')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition inline-flex items-center gap-2 ${
              activeView === 'QUEUE'
                ? 'bg-amber-500 text-black border-amber-400'
                : 'bg-[#141414] text-amber-300 border-amber-500/30 hover:border-amber-400/60'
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
                    ? 'bg-white/15 text-white border-white/30'
                    : 'bg-[#141414] text-gray-400 border-white/10'
                }`}
              >
                {f === 'PENDING' ? 'Awaiting Enrichment' : f === 'READY' ? 'Ready for Outward' : 'All Tagged'}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl mb-8 flex items-start space-x-3 text-red-400">
          <AlertCircle className="w-5 h-5" />
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        </div>
      ) : activeView === 'QUEUE' ? (
        <div className="bg-[#141414] border border-white/10 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#1a1a1a] text-xs uppercase text-gray-400">
              <tr>
                <th className="px-4 py-3">Barcode &amp; Piece</th>
                <th className="px-4 py-3">Jewellery Details &amp; Weights</th>
                <th className="px-4 py-3">Pricing Engine Price</th>
                <th className="px-4 py-3">Enrichment Checklist</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {queueItems.map((row) => (
                <tr key={row.pieceId} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-cyan-300">{row.barcode}</div>
                    <div className="font-mono text-xs text-gray-400">
                      {row.pieceCode} {row.purchaseVoucherNumber ? `• ${row.purchaseVoucherNumber}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-white font-semibold">{row.itemName}</div>
                    <div className="text-xs text-gray-400 font-mono">
                      {row.material} {row.purity} • Gross {row.grossWeightGm}g / Net {row.netWeightGm}g
                      {row.diamondWeightCt > 0 ? ` / Dia ${row.diamondWeightCt}ct` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-bold text-yellow-400">
                      ₹{(row.livePrice || 0).toLocaleString('en-IN')}
                    </span>
                    <span className="block text-[11px] text-gray-500">Live from Pricing Engine</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className={`px-2 py-0.5 rounded border ${row.checklist.hasCategory ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : 'bg-white/5 text-gray-400 border-white/10'}`}>
                        Cat {row.product?.category?.name ? `(${row.product.category.name})` : row.checklist.hasCategory ? '✓' : '✕'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${row.checklist.hasCollection ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : 'bg-white/5 text-gray-400 border-white/10'}`}>
                        Col {row.product?.collection?.name ? `(${row.product.collection.name})` : row.checklist.hasCollection ? '✓' : '✕'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${row.checklist.hasImages ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : 'bg-white/5 text-gray-400 border-white/10'}`}>
                        Imgs {row.checklist.hasImages ? '✓' : '✕'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${row.checklist.hasRecommendations ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : 'bg-white/5 text-gray-400 border-white/10'}`}>
                        Recs {row.checklist.hasRecommendations ? '✓' : '✕'}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {row.productId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/products/edit/${row.productId}`)}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1"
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
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1"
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
                  <td colSpan={5} className="px-4 py-12 text-center text-gray-500 text-sm">
                    No tagged barcoded pieces found in this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <DataTable 
          data={filteredProducts} 
          columns={columns} 
          tableName="Products"
          onDeleteSelected={handleBulkDelete}
          onBulkEditSelected={openBulkEdit}
          toolbarActions={
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setShowFeaturedOnly(!showFeaturedOnly)}
                className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${showFeaturedOnly ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' : 'bg-[#2a2a2a] text-gray-400 border-white/10 hover:text-white'}`}
              >
                {showFeaturedOnly ? 'Show All' : 'Show Featured'}
              </button>
              <select 
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-[#2a2a2a] border border-white/10 text-white px-3 py-2 rounded-lg text-sm font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[#141414] border border-white/10 p-6 rounded-2xl w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-bold text-white mb-4">Bulk Edit Products ({bulkEditIds.length})</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Update Category</label>
                <select 
                  value={bulkEditCategory} 
                  onChange={e => setBulkEditCategory(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-white"
                >
                  <option value="">-- No Change --</option>
                  <option value="CLEAR">-- Clear Category --</option>
                  {allCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Update Collection</label>
                <select 
                  value={bulkEditCollection} 
                  onChange={e => setBulkEditCollection(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-white"
                >
                  <option value="">-- No Change --</option>
                  <option value="CLEAR">-- Clear Collection --</option>
                  {allCollections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button 
                onClick={() => setIsBulkEditModalOpen(false)}
                className="px-4 py-2 text-gray-400 hover:text-white"
              >
                Cancel
              </button>
              <button 
                onClick={handleBulkEditSubmit}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium"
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
