import { useState, useEffect, useMemo } from 'react';
import { Plus, Edit2, Trash2, Loader2, AlertCircle, UploadCloud } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useNavigate } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';

interface Product {
  id: string;
  sku: string;
  name: string;
  status: string;
  is_featured: boolean;
  images: { image_url: string; is_primary: boolean }[];
  category?: { name: string };
  collection?: { name: string };
}

export default function Products() {
  const { token } = useAuthStore();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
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

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch('http://localhost:3000/api/admin/products?limit=10000', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Your session has expired. Please sign out and sign back in.');
        }
        throw new Error('Failed to fetch products');
      }
      const data = await res.json();
      
      let productArray = [];
      if (Array.isArray(data)) productArray = data;
      else if (Array.isArray(data.data)) productArray = data.data;
      else if (data.data && Array.isArray(data.data.data)) productArray = data.data.data;
      
      setProducts(productArray);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchTaxonomy = async () => {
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
  };

  useEffect(() => {
    fetchProducts();
    fetchTaxonomy();
  }, [token]);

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
      cell: ({ row }) => <span className="text-gray-300 font-mono bg-white/5 px-2 py-1 rounded text-sm">{row.original.sku}</span>,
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
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
          row.original.status === 'ACTIVE' 
            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            : 'bg-red-500/10 text-red-400 border border-red-500/20'
        }`}>
          {row.original.status === 'ACTIVE' ? 'Active' : 'Inactive'}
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
          <h2 className="text-3xl font-bold text-white mb-2">Products</h2>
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
          { label: 'Inactive Products', value: inactiveCount, color: 'text-red-400' }
        ]} 
      />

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
