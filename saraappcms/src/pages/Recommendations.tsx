import { useState, useEffect, useMemo } from 'react';
import { 
  Sparkles, 
  Search, 
  Settings2, 
  ArrowUp, 
  ArrowDown, 
  Trash2, 
  Plus, 
  Check, 
  AlertCircle, 
  Loader2, 
  Layers, 
  HelpCircle,
  X
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { API_BASE } from '../utils/api';
import { notify } from '../utils/notify';

interface CategoryTarget {
  id: string;
  target_category_id: string;
  sort_order: number;
  target_category?: {
    id: string;
    name: string;
    slug: string;
  };
}

interface RecommendationRule {
  id?: string;
  category_id?: string;
  is_enabled: boolean;
  max_products: number;
  targets: CategoryTarget[];
}

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  status: string;
  sort_order: number;
  recommendation_rule?: RecommendationRule | null;
  _count?: {
    products: number;
  };
}

export default function Recommendations() {
  const { token } = useAuthStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  
  // Selected category for configuration modal
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Form state
  const [isEnabled, setIsEnabled] = useState(true);
  const [maxProducts, setMaxProducts] = useState(8);
  const [targetCategoryIds, setTargetCategoryIds] = useState<string[]>([]);
  const [selectedToAdd, setSelectedToAdd] = useState('');

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/categories`);
      if (!res.ok) throw new Error('Failed to fetch categories');
      const data = await res.json();
      setCategories(data.data || data || []);
    } catch (err: any) {
      setError(err.message || 'Error loading categories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const openConfigModal = (category: Category) => {
    setSelectedCategory(category);
    const rule = category.recommendation_rule;
    setIsEnabled(rule ? rule.is_enabled : true);
    setMaxProducts(rule?.max_products ?? 8);
    
    // Ordered target IDs
    const orderedTargets = rule?.targets
      ? [...rule.targets].sort((a, b) => a.sort_order - b.sort_order).map(t => t.target_category_id)
      : [];
    setTargetCategoryIds(orderedTargets);
    setSelectedToAdd('');
    setSaveSuccess(false);
    setIsModalOpen(true);
  };

  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    setTargetCategoryIds(prev => {
      const copy = [...prev];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  };

  const handleMoveDown = (index: number) => {
    if (index >= targetCategoryIds.length - 1) return;
    setTargetCategoryIds(prev => {
      const copy = [...prev];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  };

  const handleRemoveTarget = (idToRemove: string) => {
    setTargetCategoryIds(prev => prev.filter(id => id !== idToRemove));
  };

  const handleAddTarget = () => {
    if (!selectedToAdd) return;
    if (!targetCategoryIds.includes(selectedToAdd)) {
      setTargetCategoryIds(prev => [...prev, selectedToAdd]);
    }
    setSelectedToAdd('');
  };

  const handleSave = async () => {
    if (!selectedCategory) return;
    if (!token) {
      notify.check('Please enter your Admin Token in the top header first.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        is_enabled: isEnabled,
        max_products: Number(maxProducts) || 8,
        targets: targetCategoryIds,
      };

      const res = await fetch(`${API_BASE}/admin/categories/${selectedCategory.id}/recommendations`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to update recommendation rules');
      }

      setSaveSuccess(true);
      await fetchCategories();
      setTimeout(() => {
        setIsModalOpen(false);
        setSaveSuccess(false);
      }, 700);
    } catch (err: any) {
      notify.error(err, 'Error updating rules');
    } finally {
      setSaving(false);
    }
  };

  const filteredCategories = useMemo(() => {
    if (!search.trim()) return categories;
    const q = search.toLowerCase();
    return categories.filter(c => c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q));
  }, [categories, search]);

  // Available categories for dropdown (excluding self and already chosen)
  const availableToAdd = useMemo(() => {
    if (!selectedCategory) return [];
    return categories.filter(c => c.id !== selectedCategory.id && !targetCategoryIds.includes(c.id));
  }, [categories, selectedCategory, targetCategoryIds]);

  // Quick stats
  const totalWithRules = useMemo(() => {
    return categories.filter(c => c.recommendation_rule && (c.recommendation_rule.targets?.length || 0) > 0).length;
  }, [categories]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach(c => map.set(c.id, c));
    return map;
  }, [categories]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-info-500/10 border border-info-500/20 text-info-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-[20px] font-semibold text-heading tracking-tight">Recommendations Engine</h2>
              <p className="text-sm text-ink-400">
                Configure dynamic "You May Also Like" cross-category relationships and priority rules
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-surface border border-fg/5 flex items-center space-x-4">
          <div className="p-3 rounded-xl bg-info-500/10 text-info-400">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-heading">{categories.length}</div>
            <div className="text-xs text-ink-400">Total Categories</div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-fg/5 flex items-center space-x-4">
          <div className="p-3 rounded-xl bg-success-500/10 text-success-400">
            <Check className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-heading">{totalWithRules}</div>
            <div className="text-xs text-ink-400">Rules Configured</div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-fg/5 flex items-center space-x-4">
          <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-heading">Automated</div>
            <div className="text-xs text-ink-400">Smart Fallback System</div>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
        <input
          type="text"
          placeholder="Search categories..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full h-10 pl-10 pr-3 bg-surface border border-fg/5 rounded-lg text-[14px] text-heading placeholder-ink-500 focus:outline-none focus:border-info-500/50 transition-colors"
        />
      </div>

      {/* Content / Categories Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-ink-400">
          <Loader2 className="w-8 h-8 animate-spin text-info-400 mr-3" />
          <span>Loading recommendation rules...</span>
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-danger-500/10 border border-danger-500/20 text-danger-400 flex items-center space-x-3">
          <AlertCircle className="w-6 h-6 flex-shrink-0" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCategories.map((category) => {
            const rule = category.recommendation_rule;
            const isRuleEnabled = rule ? rule.is_enabled : true;
            const targets = rule?.targets || [];
            const maxCount = rule?.max_products ?? 8;

            return (
              <div 
                key={category.id} 
                className="p-5 rounded-2xl bg-surface border border-fg/5 hover:border-fg/10 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="text-lg font-semibold text-heading">{category.name}</h3>
                      <span className="text-xs text-ink-500">
                        {category._count?.products ?? 0} Products
                      </span>
                    </div>
                    <span className={`px-2.5 py-1 text-xs rounded-full font-medium ${
                      isRuleEnabled 
                        ? 'bg-success-500/10 text-success-400 border border-success-500/20' 
                        : 'bg-ink-500/10 text-ink-400 border border-ink-500/20'
                    }`}>
                      {isRuleEnabled ? 'Active' : 'Disabled'}
                    </span>
                  </div>

                  <div className="mb-4">
                    <div className="text-xs font-semibold text-ink-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                      <span>Priority Targets</span>
                      <span className="text-ink-500 lowercase">max {maxCount} items</span>
                    </div>

                    {targets.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {targets
                          .slice()
                          .sort((a, b) => a.sort_order - b.sort_order)
                          .map((t, idx) => {
                            const targetName = t.target_category?.name || categoryMap.get(t.target_category_id)?.name || 'Unknown';
                            return (
                              <span 
                                key={t.id || t.target_category_id}
                                className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-info-500/10 border border-info-500/20 text-xs text-info-300 font-medium"
                              >
                                <span className="text-[10px] text-info-400/70 font-mono">#{idx + 1}</span>
                                <span>{targetName}</span>
                              </span>
                            );
                          })}
                      </div>
                    ) : (
                      <div className="text-xs text-ink-500 italic py-2">
                        No custom targets configured (uses automatic fallback)
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => openConfigModal(category)}
                  className="mt-2 w-full flex items-center justify-center space-x-2 px-4 py-2.5 bg-fg/5 hover:bg-fg/10 text-ink-200 text-sm font-medium rounded-xl border border-fg/5 transition-colors"
                >
                  <Settings2 className="w-4 h-4 text-info-400" />
                  <span>Configure Rules</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Configuration Modal */}
      {isModalOpen && selectedCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface border border-fg/10 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="p-6 border-b border-fg/5 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-xl bg-info-500/10 text-info-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-heading">
                    Recommendations for <span className="text-info-400">{selectedCategory.name}</span>
                  </h3>
                  <p className="text-xs text-ink-400">
                    Define which categories to show under "You May Also Like"
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-ink-400 hover:text-heading p-2 rounded-lg hover:bg-fg/5 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1 custom-scrollbar">
              {/* Enabled Toggle & Max Products */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-fg/5 border border-fg/5 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium text-heading">Enable Feature</div>
                    <div className="text-xs text-ink-400">Show "You May Also Like"</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => setIsEnabled(e.target.checked)}
                    className="w-5 h-5 rounded border-fg/10 bg-scrim/40 text-info-500 focus:ring-info-500 focus:ring-offset-0 cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-xl bg-fg/5 border border-fg/5">
                  <div className="text-sm font-medium text-heading mb-1">Max Products</div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={maxProducts}
                      onChange={(e) => setMaxProducts(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-scrim/40 border border-fg/10 rounded-lg text-heading text-sm focus:outline-none focus:border-info-500"
                    />
                    <span className="text-xs text-ink-400">items</span>
                  </div>
                </div>
              </div>

              {/* Priority Targets List */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-semibold text-ink-300">
                    Recommended Categories (Priority Order)
                  </label>
                  <span className="text-xs text-ink-500">
                    {targetCategoryIds.length} categories selected
                  </span>
                </div>

                <p className="text-xs text-ink-400 mb-3">
                  Products will be drawn starting with priority #1. Use the arrows to change recommendation order.
                </p>

                {/* Ordered Items */}
                <div className="space-y-2 mb-4">
                  {targetCategoryIds.length === 0 ? (
                    <div className="p-4 rounded-xl bg-fg/5 border border-fg/5 text-center text-xs text-ink-500 italic">
                      No categories added yet. Add categories below to establish priority.
                    </div>
                  ) : (
                    targetCategoryIds.map((targetId, index) => {
                      const cat = categoryMap.get(targetId);
                      return (
                        <div
                          key={targetId}
                          className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-fg/5 border border-fg/5 hover:border-fg/10 transition-colors"
                        >
                          <div className="flex items-center space-x-3">
                            <span className="w-6 h-6 rounded-md bg-info-500/20 text-info-400 font-mono text-xs font-semibold flex items-center justify-center">
                              #{index + 1}
                            </span>
                            <span className="text-sm font-medium text-heading">
                              {cat ? cat.name : 'Unknown Category'}
                            </span>
                          </div>

                          <div className="flex items-center space-x-1">
                            <button
                              type="button"
                              onClick={() => handleMoveUp(index)}
                              disabled={index === 0}
                              className="p-1 rounded-lg text-ink-400 hover:text-heading hover:bg-fg/10 disabled:opacity-30 disabled:hover:bg-transparent"
                              title="Move Up"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveDown(index)}
                              disabled={index === targetCategoryIds.length - 1}
                              className="p-1 rounded-lg text-ink-400 hover:text-heading hover:bg-fg/10 disabled:opacity-30 disabled:hover:bg-transparent"
                              title="Move Down"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveTarget(targetId)}
                              className="p-1 rounded-lg text-danger-400 hover:text-danger-300 hover:bg-danger-500/10 ml-1"
                              title="Remove"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Add Category Section */}
                <div className="flex items-center space-x-2">
                  <select
                    value={selectedToAdd}
                    onChange={(e) => setSelectedToAdd(e.target.value)}
                    className="flex-1 px-3 py-2 bg-scrim/40 border border-fg/10 rounded-xl text-heading text-sm focus:outline-none focus:border-info-500"
                  >
                    <option value="">Select a category to add...</option>
                    {availableToAdd.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddTarget}
                    disabled={!selectedToAdd}
                    className="px-4 py-2 bg-info-600 hover:bg-info-500 disabled:opacity-40 text-on-color rounded-xl text-sm font-medium flex items-center space-x-1.5 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Informational Box */}
              <div className="p-4 rounded-xl bg-info-500/10 border border-info-500/20 text-xs text-info-300 space-y-1.5">
                <div className="flex items-center space-x-1.5 font-semibold text-info-200">
                  <HelpCircle className="w-4 h-4" />
                  <span>Automatic Multi-Level Fallback</span>
                </div>
                <p className="leading-relaxed text-info-300/80">
                  If the configured categories do not have enough published, active products in stock, the engine will automatically fill remaining slots using related categories and popular products.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-6 border-t border-fg/5 flex items-center justify-between bg-scrim/20">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-sm text-ink-400 hover:text-heading hover:bg-fg/5 transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-info-500 to-purple-600 hover:from-info-600 hover:to-purple-700 text-on-color flex items-center space-x-2 transition-all shadow-lg shadow-info-500/20 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Rules...</span>
                  </>
                ) : saveSuccess ? (
                  <>
                    <Check className="w-4 h-4 text-success-300" />
                    <span>Saved!</span>
                  </>
                ) : (
                  <span>Save Rules</span>
                )}
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
