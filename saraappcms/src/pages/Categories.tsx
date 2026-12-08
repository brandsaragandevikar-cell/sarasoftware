import { useState, useEffect, useMemo } from 'react';
import { Plus, Edit2, Trash2, Loader2, AlertCircle } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { API_BASE } from '../utils/api';

interface Category {
  id: string;
  name: string;
  description: string;
  image_url: string;
  parent_id?: string | null;
  _count?: {
    products?: number;
  };
}

export default function Categories() {
  const { token } = useAuthStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [formData, setFormData] = useState({ 
    name: '', 
    description: '', 
    image_url: '',
    parent_id: '',
    recommendation_rule: { is_enabled: true, max_products: 8, targets: [] as string[] }
  });
  const [saving, setSaving] = useState(false);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/categories`);
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      setCategories(data.data || data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const handleOpenModal = async (category?: Category) => {
    if (category) {
      setEditingId(category.id);
      try {
        const res = await fetch(`${API_BASE}/admin/categories/${category.id}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const fullCat = await res.json();
        const rule = fullCat.recommendation_rule;
        setFormData({ 
          name: fullCat.name, 
          description: fullCat.description || '', 
          image_url: fullCat.image_url || '',
          parent_id: fullCat.parent_id || '',
          recommendation_rule: {
            is_enabled: rule ? rule.is_enabled : true,
            max_products: rule ? rule.max_products : 8,
            targets: rule?.targets?.map((t: any) => t.target_category_id) || []
          }
        });
      } catch (err) {
        setFormData({ name: category.name, description: category.description || '', image_url: category.image_url || '', parent_id: category.parent_id || '', recommendation_rule: { is_enabled: true, max_products: 8, targets: [] } });
      }
    } else {
      setEditingId(null);
      setFormData({ name: '', description: '', image_url: '', parent_id: '', recommendation_rule: { is_enabled: true, max_products: 8, targets: [] } });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return alert('Please enter your Admin Token in the top header first.');
    
    setSaving(true);
    try {
      const url = editingId 
        ? `${API_BASE}/admin/categories/${editingId}`
        : `${API_BASE}/admin/categories`;
      
      const method = editingId ? 'PUT' : 'POST';

      const payload: Record<string, unknown> = { ...formData, parent_id: formData.parent_id || null };
      if (!payload.image_url) {
        delete payload.image_url;
      }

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

      setIsModalOpen(false);
      fetchCategories();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return alert('Please enter your Admin Token.');
    if (!confirm('Are you sure you want to delete this category?')) return;

    try {
      const res = await fetch(`${API_BASE}/admin/categories/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Failed to delete');
      }

      fetchCategories();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleBulkDelete = async (ids: string[]) => {
    if (!token) return alert('Please enter your Admin Token.');
    setLoading(true);
    try {
      await Promise.all(ids.map(async (id) => {
        const res = await fetch(`${API_BASE}/admin/categories/${id}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.message || 'Failed to delete');
        }
      }));
      fetchCategories();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const columns = useMemo<ColumnDef<Category, unknown>[]>(() => [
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
      accessorKey: 'image_url',
      header: 'Image',
      cell: ({ row }) => (
        row.original.image_url ? (
          <img src={row.original.image_url} alt={row.original.name} className="w-10 h-10 rounded-lg object-cover bg-[#0a0a0a]" />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-[#0a0a0a] flex items-center justify-center text-xs text-gray-500 font-medium border border-white/5">
            N/A
          </div>
        )
      ),
    },
    {
      id: 'products',
      header: 'Products',
      accessorFn: (row) => row._count?.products ?? 0,
      cell: ({ getValue }) => (
        <span className="font-medium text-gray-300">
          {getValue() as number}
        </span>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => {
        const parent = row.original.parent_id ? categories.find(c => c.id === row.original.parent_id) : undefined;
        return (
          <div>
            <span className="font-bold text-white">{row.original.name}</span>
            {parent && <p className="text-xs text-gray-500">Under {parent.name}</p>}
          </div>
        );
      },
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ row }) => <span className="text-gray-400">{row.original.description || '-'}</span>,
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex items-center space-x-3">
          <button onClick={() => handleOpenModal(row.original)} className="p-2 text-gray-400 hover:text-white hover:bg-white/5 rounded-lg transition">
            <Edit2 className="w-4 h-4" />
          </button>
          <button onClick={() => handleDelete(row.original.id)} className="p-2 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ], [categories]);

  return (
    <div className="max-w-6xl mx-auto pb-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-white mb-2">Categories</h2>
          <p className="text-gray-400">Manage your product categories.</p>
        </div>
        <button 
          onClick={() => handleOpenModal()}
          className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Add Category</span>
        </button>
      </div>

      <SummaryCards 
        cards={[
          { label: 'Total Categories', value: categories.length, color: 'text-indigo-400' }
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
          data={categories} 
          columns={columns} 
          tableName="Categories"
          onDeleteSelected={handleBulkDelete}
        />
      )}

      {/* Modal for Add/Edit Category */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#141414] border border-white/10 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center p-6 border-b border-white/5 bg-[#1a1a1a]">
              <h3 className="text-xl font-bold text-white">{editingId ? 'Edit Category' : 'New Category'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-white transition">
                &times;
              </button>
            </div>
            
            <form onSubmit={handleSave} className="p-6 space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Category Name *</label>
                <input 
                  type="text" 
                  required
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
                  placeholder="e.g. Rings"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Parent Category</label>
                <select
                  value={formData.parent_id}
                  onChange={e => setFormData({...formData, parent_id: e.target.value})}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
                >
                  <option value="">None (main category)</option>
                  {categories
                    .filter(c => c.id !== editingId && !c.parent_id && !(editingId && categories.some(x => x.parent_id === editingId)))
                    .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <p className="mt-1 text-xs text-gray-500">Sub-categories appear under their parent in the website menu.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Description</label>
                <textarea 
                  value={formData.description}
                  onChange={e => setFormData({...formData, description: e.target.value})}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white h-24 resize-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
                  placeholder="Optional description"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Image URL</label>
                <input 
                  type="url" 
                  value={formData.image_url}
                  onChange={e => setFormData({...formData, image_url: e.target.value})}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
                  placeholder="https://..."
                />
              </div>

              <div className="pt-4 border-t border-white/10 space-y-4">
                <h4 className="text-lg font-bold text-white">Recommendations (You May Also Like)</h4>
                
                <div className="flex items-center space-x-3">
                  <input
                    type="checkbox"
                    checked={formData.recommendation_rule.is_enabled}
                    onChange={e => setFormData(f => ({ ...f, recommendation_rule: { ...f.recommendation_rule, is_enabled: e.target.checked } }))}
                    className="w-4 h-4 rounded border-gray-600 text-indigo-600 focus:ring-indigo-500 bg-[#0a0a0a]"
                  />
                  <label className="text-sm font-medium text-gray-400">Enable Custom Recommendations</label>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Max Recommended Products</label>
                  <input 
                    type="number" 
                    min="3" max="20"
                    value={formData.recommendation_rule.max_products}
                    onChange={e => setFormData(f => ({ ...f, recommendation_rule: { ...f.recommendation_rule, max_products: parseInt(e.target.value) || 8 } }))}
                    className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Related Categories (Priority Order)</label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {formData.recommendation_rule.targets.map((tId, idx) => {
                      const cat = categories.find(c => c.id === tId);
                      return (
                        <span key={tId} className="bg-indigo-600 text-white text-xs px-3 py-1.5 rounded-full flex items-center">
                          {idx + 1}. {cat?.name || 'Unknown'}
                          <button type="button" onClick={() => {
                            setFormData(f => ({ ...f, recommendation_rule: { ...f.recommendation_rule, targets: f.recommendation_rule.targets.filter(id => id !== tId) } }))
                          }} className="ml-2 font-bold hover:text-red-300 transition">&times;</button>
                        </span>
                      )
                    })}
                  </div>
                  <select
                    className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    onChange={e => {
                      if (e.target.value) {
                        const val = e.target.value;
                        if (!formData.recommendation_rule.targets.includes(val)) {
                          setFormData(f => ({ ...f, recommendation_rule: { ...f.recommendation_rule, targets: [...f.recommendation_rule.targets, val] } }));
                        }
                        e.target.value = '';
                      }
                    }}
                  >
                    <option value="">+ Add category...</option>
                    {categories.filter(c => c.id !== editingId && !formData.recommendation_rule.targets.includes(c.id)).map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-white/5">
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 text-gray-400 hover:text-white transition font-medium"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={saving}
                  className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition font-medium disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
