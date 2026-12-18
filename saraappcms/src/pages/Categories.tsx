import { useState, useEffect, useMemo } from 'react';
import { Plus, Edit2, Trash2, Loader2, AlertCircle } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '../components/DataTable/DataTable';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { API_BASE } from '../utils/api';
import { ImageField } from './website/ImageField';
import { previewUrl } from './website/websiteApi';
import { attributeKey, type CategoryAttribute } from '../utils/categoryAttributes';

interface Category {
  id: string;
  name: string;
  description: string;
  image_url: string;
  parent_id?: string | null;
  attribute_schema?: CategoryAttribute[] | null;
  recommendation_rule?: {
    is_enabled: boolean;
    max_products: number;
    targets?: { target_category_id: string }[];
  } | null;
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
    attribute_schema: [] as CategoryAttribute[],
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

  /** Edit fills the form from the clicked row; the category list already carries every field, recommendations included. */
  const handleOpenModal = (category?: Category) => {
    if (category) {
      const rule = category.recommendation_rule;
      setEditingId(category.id);
      setFormData({
        name: category.name,
        description: category.description || '',
        image_url: category.image_url || '',
        parent_id: category.parent_id || '',
        attribute_schema: category.attribute_schema ?? [],
        recommendation_rule: {
          is_enabled: rule?.is_enabled ?? true,
          max_products: rule?.max_products ?? 8,
          targets: rule?.targets?.map((t) => t.target_category_id) ?? [],
        },
      });
    } else {
      setEditingId(null);
      setFormData({ name: '', description: '', image_url: '', parent_id: '', attribute_schema: [], recommendation_rule: { is_enabled: true, max_products: 8, targets: [] } });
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

      // Attributes keep their key when renamed, so products do not lose their values
      const attributes: CategoryAttribute[] = [];
      for (const a of formData.attribute_schema.filter((x) => x.label.trim())) {
        const key = a.key || attributeKey(a.label, [...formData.attribute_schema.map((x) => x.key), ...attributes.map((x) => x.key)]);
        attributes.push({ key, label: a.label.trim(), ...(a.unit?.trim() ? { unit: a.unit.trim() } : {}) });
      }
      const payload: Record<string, unknown> = {
        ...formData,
        parent_id: formData.parent_id || null,
        image_url: formData.image_url || null,
        attribute_schema: attributes,
      };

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
          className="w-4 h-4 rounded border-ink-600 text-info-600 focus:ring-info-500 bg-canvas"
          checked={table.getIsAllPageRowsSelected()}
          onChange={table.getToggleAllPageRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          className="w-4 h-4 rounded border-ink-600 text-info-600 focus:ring-info-500 bg-canvas"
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
          <img src={previewUrl(row.original.image_url)} alt={row.original.name} className="w-10 h-10 rounded-lg object-cover bg-canvas" />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-canvas flex items-center justify-center text-xs text-ink-500 font-medium border border-fg/5">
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
        <span className="font-medium text-ink-300">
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
            <span className="font-bold text-heading">{row.original.name}</span>
            {parent && <p className="text-xs text-ink-500">Under {parent.name}</p>}
          </div>
        );
      },
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ row }) => <span className="text-ink-400">{row.original.description || '-'}</span>,
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex items-center space-x-3">
          <button onClick={() => handleOpenModal(row.original)} className="p-2 text-ink-400 hover:text-heading hover:bg-fg/5 rounded-lg transition">
            <Edit2 className="w-4 h-4" />
          </button>
          <button onClick={() => handleDelete(row.original.id)} className="p-2 text-ink-400 hover:text-danger-400 hover:bg-danger-500/10 rounded-lg transition">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ], [categories]);

  return (
    <div className="pb-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-heading mb-2">Categories</h2>
          <p className="text-ink-400">Manage your product categories.</p>
        </div>
        <button 
          onClick={() => handleOpenModal()}
          className="flex items-center space-x-2 px-4 py-2 bg-info-600 text-on-color rounded-lg hover:bg-info-700 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Add Category</span>
        </button>
      </div>

      <SummaryCards 
        cards={[
          { label: 'Total Categories', value: categories.length, color: 'text-info-400' }
        ]} 
      />

      {error && (
        <div className="bg-danger-500/10 border border-danger-500/20 p-4 rounded-xl mb-8 flex items-start space-x-3 text-danger-400">
          <AlertCircle className="w-5 h-5" />
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 text-info-500 animate-spin" />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/80 backdrop-blur-sm">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl">
            <div className="flex justify-between items-center p-6 border-b border-fg/5 bg-surface-2">
              <h3 className="text-xl font-bold text-heading">{editingId ? 'Edit Category' : 'New Category'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-ink-400 hover:text-heading transition">
                &times;
              </button>
            </div>
            
            <form onSubmit={handleSave} className="p-6 space-y-6">
              <div>
                <label className="block text-sm font-medium text-ink-400 mb-2">Category Name *</label>
                <input 
                  type="text" 
                  required
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-info-500 focus:ring-1 focus:ring-info-500 outline-none transition"
                  placeholder="e.g. Rings"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-400 mb-2">Parent Category</label>
                <select
                  value={formData.parent_id}
                  onChange={e => setFormData({...formData, parent_id: e.target.value})}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-info-500 focus:ring-1 focus:ring-info-500 outline-none transition"
                >
                  <option value="">None (main category)</option>
                  {categories
                    .filter(c => c.id !== editingId && !c.parent_id && !(editingId && categories.some(x => x.parent_id === editingId)))
                    .map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <p className="mt-1 text-xs text-ink-500">Sub-categories appear under their parent in the website menu.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-400 mb-2">Description</label>
                <textarea 
                  value={formData.description}
                  onChange={e => setFormData({...formData, description: e.target.value})}
                  className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading h-24 resize-none focus:border-info-500 focus:ring-1 focus:ring-info-500 outline-none transition"
                  placeholder="Optional description"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink-400 mb-2">Image</label>
                <ImageField value={formData.image_url} onChange={(image_url) => setFormData((f) => ({ ...f, image_url }))} />
                <p className="mt-1 text-xs text-ink-500">Without an image the website shows a photo of one of its products.</p>
              </div>

              <div className="pt-4 border-t border-fg/10 space-y-3">
                <h4 className="text-lg font-bold text-heading">Website Filters</h4>
                <p className="text-xs text-ink-500">Extra filters on this category's page, such as ring size or chain length. Enter the values on each product.</p>
                {formData.attribute_schema.map((a, i) => {
                  const change = (patch: Partial<CategoryAttribute>) =>
                    setFormData((f) => ({ ...f, attribute_schema: f.attribute_schema.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
                  const field = 'bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading focus:border-info-500 outline-none';
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <input aria-label="Filter name" placeholder="Ring size" maxLength={40} value={a.label} onChange={(e) => change({ label: e.target.value })} className={`${field} min-w-0 flex-1`} />
                      <input aria-label="Unit (optional)" placeholder="Unit" maxLength={12} value={a.unit ?? ''} onChange={(e) => change({ unit: e.target.value })} className={`${field} w-20`} />
                      <button
                        type="button"
                        aria-label={`Remove filter ${a.label}`}
                        onClick={() => setFormData((f) => ({ ...f, attribute_schema: f.attribute_schema.filter((_, j) => j !== i) }))}
                        className="p-2 text-ink-400 hover:text-danger-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
                {formData.attribute_schema.length < 12 && (
                  <button
                    type="button"
                    onClick={() => setFormData((f) => ({ ...f, attribute_schema: [...f.attribute_schema, { key: '', label: '' }] }))}
                    className="flex items-center gap-2 text-sm text-info-400 hover:text-info-300"
                  >
                    <Plus className="w-4 h-4" /> Add filter
                  </button>
                )}
              </div>

              <div className="pt-4 border-t border-fg/10 space-y-4">
                <h4 className="text-lg font-bold text-heading">Recommendations (You May Also Like)</h4>
                
                <div className="flex items-center space-x-3">
                  <input
                    type="checkbox"
                    checked={formData.recommendation_rule.is_enabled}
                    onChange={e => setFormData(f => ({ ...f, recommendation_rule: { ...f.recommendation_rule, is_enabled: e.target.checked } }))}
                    className="w-4 h-4 rounded border-ink-600 text-info-600 focus:ring-info-500 bg-canvas"
                  />
                  <label className="text-sm font-medium text-ink-400">Enable Custom Recommendations</label>
                </div>

                <div>
                  <label className="block text-sm font-medium text-ink-400 mb-2">Max Recommended Products</label>
                  <input 
                    type="number" 
                    min="3" max="20"
                    value={formData.recommendation_rule.max_products}
                    onChange={e => setFormData(f => ({ ...f, recommendation_rule: { ...f.recommendation_rule, max_products: parseInt(e.target.value) || 8 } }))}
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-ink-400 mb-2">Related Categories (Priority Order)</label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {formData.recommendation_rule.targets.map((tId, idx) => {
                      const cat = categories.find(c => c.id === tId);
                      return (
                        <span key={tId} className="bg-info-600 text-on-color text-xs px-3 py-1.5 rounded-full flex items-center">
                          {idx + 1}. {cat?.name || 'Unknown'}
                          <button type="button" onClick={() => {
                            setFormData(f => ({ ...f, recommendation_rule: { ...f.recommendation_rule, targets: f.recommendation_rule.targets.filter(id => id !== tId) } }))
                          }} className="ml-2 font-bold hover:text-danger-300 transition">&times;</button>
                        </span>
                      )
                    })}
                  </div>
                  <select
                    className="w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading outline-none focus:border-info-500 focus:ring-1 focus:ring-info-500"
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

              <div className="flex justify-end space-x-3 pt-4 border-t border-fg/5">
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 text-ink-400 hover:text-heading transition font-medium"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={saving}
                  className="px-5 py-2.5 bg-info-600 text-on-color rounded-lg hover:bg-info-700 transition font-medium disabled:opacity-50"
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
