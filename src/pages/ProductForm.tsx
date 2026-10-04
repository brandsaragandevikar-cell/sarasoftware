import { useState, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Save, Loader2, Image as ImageIcon, UploadCloud } from 'lucide-react';
import { SearchableMultiSelect } from '../components/SearchableMultiSelect';

export default function ProductForm() {
  const { id } = useParams();
  const isEditing = !!id;
  const { token } = useAuthStore();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);

  const [categories, setCategories] = useState<{ id: string, name: string }[]>([]);
  const [collections, setCollections] = useState<{ id: string, name: string }[]>([]);
  const [branches, setBranches] = useState<{ id: string, name: string, city?: string }[]>([]);

  /** Multi-select state — stored as arrays; backend receives the first element as the single FK */
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>([]);

  const [formData, setFormData] = useState<any>({
    sku: '',
    name: '',
    description: '',
    short_description: '',
    category_id: '',
    collection_id: '',
    status: 'ACTIVE',
    is_featured: false,
    gross_weight: '',
    net_weight: '',
    branch_ids: [],
    components: [],
    images: []
  });

  useEffect(() => {
    // Fetch categories and collections for dropdowns
    const fetchTaxonomy = async () => {
      try {
        const [catRes, colRes, branchRes] = await Promise.all([
          // Use admin endpoint so ALL categories appear (not just ACTIVE ones)
          fetch('http://localhost:3000/api/admin/categories', {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
          }),
          fetch('http://localhost:3000/api/collections'),
          fetch('http://localhost:3000/api/branches')
        ]);
        const catData = await catRes.json();
        const colData = await colRes.json();
        const branchData = await branchRes.json();
        setCategories(catData.data || catData);
        setCollections(colData.data || colData);
        setBranches(branchData.data || branchData);
      } catch (err) {
        console.error("Failed to load taxonomy/branches", err);
      }
    };
    fetchTaxonomy();

    if (isEditing) {
      // Fetch product
      fetch(`http://localhost:3000/api/admin/products/${id}`, {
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
            gross_weight: product.gross_weight ?? '',
            net_weight: product.net_weight ?? '',
            branch_ids: product.branches ? product.branches.map((b: any) => b.branch_id) : [],
            components: product.components || [],
            images: product.images || []
          });
          // Seed multi-select state from existing single-FK values
          if (product.category_id) setSelectedCategoryIds([product.category_id]);
          if (product.collection_id) setSelectedCollectionIds([product.collection_id]);
        })
        .catch(err => alert(err.message))
        .finally(() => setLoading(false));
    }
  }, [id, isEditing, token]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    // Derive single FK values from the multi-select arrays (backend contract unchanged)
    const payload = { ...formData };
    payload.category_id = selectedCategoryIds[0] ?? '';
    payload.collection_id = selectedCollectionIds[0] ?? '';
    if (!payload.category_id) delete payload.category_id;
    if (!payload.collection_id) delete payload.collection_id;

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
        weight: rest.weight ? Number(rest.weight) : undefined,
        fixed_charge: rest.fixed_charge ? Number(rest.fixed_charge) : undefined,
        percentage_charge: rest.percentage_charge ? Number(rest.percentage_charge) : undefined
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
        ? `http://localhost:3000/api/admin/products/${id}`
        : 'http://localhost:3000/api/admin/products';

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

  const addComponent = () => {
    setFormData({
      ...formData,
      components: [
        ...formData.components,
        { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 0, weight_unit: 'GM' }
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
        const res = await fetch('http://localhost:3000/api/admin/products/upload-image', {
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
    return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 text-indigo-500 animate-spin" /></div>;
  }

  return (
    <div className="max-w-5xl mx-auto pb-8">
      <div className="flex items-center space-x-4 mb-8">
        <button type="button" onClick={() => navigate('/products')} className="p-2 text-gray-400 hover:text-white bg-[#141414] rounded-lg border border-white/5">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <h2 className="text-3xl font-bold text-white mb-1">{isEditing ? 'Edit Product' : 'New Product'}</h2>
          <p className="text-gray-400">Add detailed product specs and component pricing.</p>
        </div>
        {!isEditing && (
          <button
            type="button"
            onClick={() => navigate('/products/import')}
            className="flex items-center space-x-2 px-4 py-2 bg-[#141414] text-white border border-white/10 rounded-lg hover:bg-white/5 transition"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Bulk Import</span>
          </button>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-8">

        {/* Basic Info */}
        <div className="bg-[#141414] border border-white/5 rounded-2xl p-8 shadow-2xl">
          <h3 className="text-lg font-bold text-white mb-6">Basic Information</h3>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Product Name *</label>
              <input type="text" required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-4 py-2.5 text-white focus:border-indigo-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">SKU *</label>
              <input type="text" required value={formData.sku} onChange={e => setFormData({ ...formData, sku: e.target.value })} className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-4 py-2.5 text-white focus:border-indigo-500 font-mono text-sm" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-400 mb-2">Short Description</label>
              <input type="text" value={formData.short_description} onChange={e => setFormData({ ...formData, short_description: e.target.value })} className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-4 py-2.5 text-white focus:border-indigo-500" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Category</label>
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
              <label className="block text-sm font-medium text-gray-400 mb-2">Collection</label>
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
              <label className="block text-sm font-medium text-gray-400 mb-2">Status</label>
              <select value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })} className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-4 py-2.5 text-white focus:border-indigo-500">
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="DRAFT">Draft</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Gross Weight (g)</label>
              <input
                type="number"
                step="0.001"
                min="0"
                placeholder="e.g. 5.50"
                value={formData.gross_weight}
                onChange={e => setFormData({ ...formData, gross_weight: e.target.value })}
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-4 py-2.5 text-white focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Net Weight (g)</label>
              <input
                type="number"
                step="0.001"
                min="0"
                placeholder="e.g. 4.80"
                value={formData.net_weight}
                onChange={e => setFormData({ ...formData, net_weight: e.target.value })}
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-4 py-2.5 text-white focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center mt-8">
              <label className="flex items-center space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.is_featured}
                  onChange={async (e) => {
                    const isChecked = e.target.checked;
                    if (isChecked) {
                      try {
                        const res = await fetch('http://localhost:3000/api/admin/products?limit=1000', {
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
                  className="w-5 h-5 rounded border-gray-600 bg-[#0a0a0a] text-indigo-500 focus:ring-indigo-500"
                />
                <span className="text-white font-medium">Feature this product on homepage</span>
              </label>
            </div>
          </div>

          <div className="mt-8 pt-8 border-t border-white/5">
            <label className="block text-sm font-bold text-white mb-4">Store Availability</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {branches.map(b => (
                <label key={b.id} className="flex items-start space-x-3 cursor-pointer p-4 rounded-xl border border-white/5 bg-[#0a0a0a] hover:bg-white/5 transition">
                  <input
                    type="checkbox"
                    className="w-5 h-5 rounded border-gray-600 bg-[#141414] text-indigo-500 focus:ring-indigo-500 mt-0.5"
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
                    <span className="text-sm font-medium text-white leading-snug">{b.name}</span>
                    <span className="text-xs text-gray-500 mt-1">{b.city || 'No city specified'}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Images */}
        <div className="bg-[#141414] border border-white/5 rounded-2xl p-8 shadow-2xl">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-white">Product Images</h3>
            <div className="flex space-x-4">
              <label className="flex items-center space-x-2 text-sm text-indigo-400 hover:text-indigo-300 cursor-pointer">
                <UploadCloud className="w-4 h-4" /> <span>Upload Image(s)</span>
                <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} />
              </label>
              <button type="button" onClick={addImage} className="flex items-center space-x-2 text-sm text-indigo-400 hover:text-indigo-300">
                <Plus className="w-4 h-4" /> <span>Add URL</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {formData.images.map((img: any, i: number) => (
              <div key={i} className="flex items-start space-x-4 bg-[#0a0a0a] p-4 rounded-xl border border-white/5">
                <div className="w-16 h-16 shrink-0 bg-[#1a1a1a] rounded-lg flex items-center justify-center border border-white/10 overflow-hidden">
                  {img.image_url ? <img src={img.image_url?.startsWith('/') ? `http://localhost:3000${img.image_url}` : img.image_url} alt="" className="w-full h-full object-cover" /> : <ImageIcon className="w-6 h-6 text-gray-600" />}
                </div>
                <div className="flex-1 space-y-3">
                  <input type="text" placeholder="Image URL or Path (e.g. /uploads/... or https://...)" required value={img.image_url} onChange={e => updateImage(i, 'image_url', e.target.value)} className="w-full bg-transparent border-b border-white/10 px-2 py-1 text-white focus:outline-none focus:border-indigo-500" />
                  <div className="flex space-x-4 px-2">
                    <label className="flex items-center space-x-2 text-sm text-gray-400">
                      <input type="radio" name="primary_image" checked={img.is_primary} onChange={() => {
                        const newImgs = formData.images.map((img: any) => ({ ...img, is_primary: false }));
                        newImgs[i].is_primary = true;
                        setFormData({ ...formData, images: newImgs });
                      }} />
                      <span>Primary</span>
                    </label>
                  </div>
                </div>
                <button type="button" onClick={() => removeImage(i)} className="p-2 text-gray-500 hover:text-red-400 mt-2">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {formData.images.length === 0 && <div className="text-center py-6 text-gray-500 text-sm border border-dashed border-white/10 rounded-xl">No images added.</div>}
          </div>
        </div>

        {/* Components */}
        <div className="bg-[#141414] border border-white/5 rounded-2xl p-8 shadow-2xl">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="text-lg font-bold text-white mb-1">Pricing Components</h3>
              <p className="text-xs text-gray-500">Define the metal, stones, and labor charges that make up the final price.</p>
            </div>
            <button type="button" onClick={addComponent} className="flex items-center space-x-2 px-3 py-1.5 bg-indigo-500/10 text-indigo-400 rounded-lg hover:bg-indigo-500/20 text-sm font-medium">
              <Plus className="w-4 h-4" /> <span>Add Component</span>
            </button>
          </div>

          <div className="space-y-4">
            {formData.components.map((comp: any, i: number) => (
              <div key={i} className="bg-[#0a0a0a] p-5 rounded-xl border border-white/5 relative group">
                <div className="grid grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">Type</label>
                    <select value={comp.component_type} onChange={e => updateComponent(i, 'component_type', e.target.value)} className="w-full bg-[#141414] border border-white/10 rounded text-sm px-2 py-1.5 text-white">
                      <option value="METAL">Metal</option>
                      <option value="DIAMOND">Diamond</option>
                      <option value="STONE">Stone</option>
                      <option value="MAKING_CHARGE">Making Charge</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">Material</label>
                    <input type="text" placeholder="e.g. GOLD" value={comp.material || ''} onChange={e => updateComponent(i, 'material', e.target.value)} className="w-full bg-[#141414] border border-white/10 rounded text-sm px-2 py-1.5 text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">Purity</label>
                    <input type="text" placeholder="e.g. 22K" value={comp.purity || ''} onChange={e => updateComponent(i, 'purity', e.target.value)} className="w-full bg-[#141414] border border-white/10 rounded text-sm px-2 py-1.5 text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">Rate Link</label>
                    <input type="text" placeholder="e.g. GOLD_22K" value={comp.rate_source || ''} onChange={e => updateComponent(i, 'rate_source', e.target.value)} className="w-full bg-[#141414] border border-white/10 rounded text-sm px-2 py-1.5 text-white font-mono" />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">Weight</label>
                    <input type="number" step="0.001" value={comp.weight || ''} onChange={e => updateComponent(i, 'weight', e.target.value)} className="w-full bg-[#141414] border border-white/10 rounded text-sm px-2 py-1.5 text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">Unit</label>
                    <input type="text" placeholder="e.g. GM, CT" value={comp.weight_unit || ''} onChange={e => updateComponent(i, 'weight_unit', e.target.value)} className="w-full bg-[#141414] border border-white/10 rounded text-sm px-2 py-1.5 text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">Fixed Charge (₹)</label>
                    <input type="number" value={comp.fixed_charge || ''} onChange={e => updateComponent(i, 'fixed_charge', e.target.value)} className="w-full bg-[#141414] border border-white/10 rounded text-sm px-2 py-1.5 text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wider">% Charge (e.g. Tax)</label>
                    <input type="number" value={comp.percentage_charge || ''} onChange={e => updateComponent(i, 'percentage_charge', e.target.value)} className="w-full bg-[#141414] border border-white/10 rounded text-sm px-2 py-1.5 text-white" />
                  </div>
                </div>

                <button type="button" onClick={() => removeComponent(i)} className="absolute top-2 right-2 p-1.5 bg-red-500/10 text-red-400 rounded opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500/20">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {formData.components.length === 0 && <div className="text-center py-6 text-gray-500 text-sm border border-dashed border-white/10 rounded-xl">No pricing components defined. Product will show as ₹0.</div>}
          </div>
        </div>

        <div className="flex justify-end space-x-4">
          <button type="button" onClick={() => navigate('/products')} className="px-6 py-3 rounded-xl text-gray-400 font-medium hover:text-white transition">Cancel</button>
          <button type="submit" disabled={saving} className="px-8 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition flex items-center space-x-2 disabled:opacity-50">
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            <span>Save Product</span>
          </button>
        </div>

      </form>
    </div>
  );
}
