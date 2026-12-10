import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Percent,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { ResilientImage } from '../../components/ResilientImage';
import { apiRequest, ApiError } from '../../lib/api';
import { CATALOG_IMAGES } from '../../lib/assets';
import {
  CATALOG_UNITS,
  GROCERY_CATEGORIES,
  catalogProductInputSchema,
  formatBDT,
  type CatalogImageKey,
  type CatalogProduct,
  type CatalogUnit,
  type GroceryCategory,
} from '../../shared/types';

interface DynamicPriceManagerProps {
  adminToken: string;
}

interface PriceDraft {
  estimatedPrice: string;
  minMarketPrice: string;
  maxMarketPrice: string;
  active: boolean;
}

const IMAGE_KEY_OPTIONS: { key: CatalogImageKey; label: string }[] = [
  { key: 'vegetables', label: 'Fresh Vegetables' },
  { key: 'fruits', label: 'Seasonal Fruits' },
  { key: 'fish', label: 'River & Local Fish' },
  { key: 'meat', label: 'Beef, Mutton & Chicken' },
  { key: 'dairy_eggs', label: 'Milk, Eggs & Dairy' },
  { key: 'spices_pantry', label: 'Spices, Oil & Rice' },
];

export function DynamicPriceManager({ adminToken }: DynamicPriceManagerProps) {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [drafts, setDrafts] = useState<Record<string, PriceDraft>>({});
  const [loading, setLoading] = useState(true);
  const [savingBulk, setSavingBulk] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Quick morning % adjuster
  const [adjustCategory, setAdjustCategory] = useState<string>('ALL');
  const [adjustPercent, setAdjustPercent] = useState<string>('5');

  // Create product form
  const [newItem, setNewItem] = useState({
    nameEn: '',
    nameBn: '',
    category: 'Vegetables' as GroceryCategory,
    unit: 'KG' as CatalogUnit,
    estimatedPrice: '',
    minMarketPrice: '',
    maxMarketPrice: '',
    imageKey: 'vegetables' as CatalogImageKey,
    customImageUrl: '',
    marketNote: '',
  });

  const hydrateDrafts = useCallback((list: CatalogProduct[]) => {
    const next: Record<string, PriceDraft> = {};
    for (const p of list) {
      next[p.id] = {
        estimatedPrice: String(p.estimatedPrice),
        minMarketPrice: p.minMarketPrice !== undefined ? String(p.minMarketPrice) : '',
        maxMarketPrice: p.maxMarketPrice !== undefined ? String(p.maxMarketPrice) : '',
        active: p.active,
      };
    }
    setDrafts(next);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ products: CatalogProduct[] }>('/api/admin/catalog', {
        token: adminToken,
      });
      setProducts(res.products);
      hydrateDrafts(res.products);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dynamic price catalog.');
    } finally {
      setLoading(false);
    }
  }, [adminToken, hydrateDrafts]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (q) {
        const hay = `${p.nameEn} ${p.nameBn} ${p.category} ${p.marketNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, categoryFilter, search]);

  const modifiedIds = useMemo(() => {
    const changed: string[] = [];
    for (const p of products) {
      const d = drafts[p.id];
      if (!d) continue;
      const est = Number(d.estimatedPrice);
      const min = d.minMarketPrice.trim() === '' ? undefined : Number(d.minMarketPrice);
      const max = d.maxMarketPrice.trim() === '' ? undefined : Number(d.maxMarketPrice);
      if (
        est !== p.estimatedPrice ||
        min !== p.minMarketPrice ||
        max !== p.maxMarketPrice ||
        d.active !== p.active
      ) {
        changed.push(p.id);
      }
    }
    return changed;
  }, [products, drafts]);

  const activeCount = useMemo(() => products.filter((p) => p.active).length, [products]);

  const updateDraft = (id: string, patch: Partial<PriceDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { estimatedPrice: '0', minMarketPrice: '', maxMarketPrice: '', active: true }), ...patch },
    }));
  };

  const applyPercentageAdjustment = () => {
    const pct = Number(adjustPercent);
    if (!Number.isFinite(pct) || pct === 0 || pct < -50 || pct > 100) {
      setError('Enter a percentage adjustment between -50% and +100%.');
      return;
    }
    setError(null);
    const factor = 1 + pct / 100;
    let touched = 0;

    setDrafts((prev) => {
      const next = { ...prev };
      for (const p of products) {
        if (adjustCategory !== 'ALL' && p.category !== adjustCategory) continue;
        const current = next[p.id];
        if (!current) continue;
        const baseEst = Number(current.estimatedPrice) || p.estimatedPrice;
        const nextEst = Math.max(5, Math.round((baseEst * factor) / 5) * 5);
        const baseMin = current.minMarketPrice ? Number(current.minMarketPrice) : p.minMarketPrice;
        const baseMax = current.maxMarketPrice ? Number(current.maxMarketPrice) : p.maxMarketPrice;
        next[p.id] = {
          ...current,
          estimatedPrice: String(nextEst),
          minMarketPrice:
            typeof baseMin === 'number' && baseMin > 0
              ? String(Math.max(5, Math.round((baseMin * factor) / 5) * 5))
              : current.minMarketPrice,
          maxMarketPrice:
            typeof baseMax === 'number' && baseMax > 0
              ? String(Math.max(5, Math.round((baseMax * factor) / 5) * 5))
              : current.maxMarketPrice,
        };
        touched += 1;
      }
      return next;
    });

    setFeedback(
      `Previewed ${pct > 0 ? `+${pct}%` : `${pct}%`} on ${touched} item(s). Review the table and click "Save All Modified Prices" to publish.`
    );
  };

  const handleSaveAllModified = async () => {
    if (modifiedIds.length === 0) return;
    setError(null);
    setFeedback(null);

    const updates: {
      id: string;
      estimatedPrice: number;
      minMarketPrice: number | undefined;
      maxMarketPrice: number | undefined;
      active: boolean;
    }[] = [];
    for (const id of modifiedIds) {
      const d = drafts[id];
      const est = Number(d.estimatedPrice);
      if (!Number.isFinite(est) || est <= 0) {
        setError('All estimated prices must be valid positive numbers before saving.');
        return;
      }
      const min = d.minMarketPrice.trim() === '' ? undefined : Number(d.minMarketPrice);
      const max = d.maxMarketPrice.trim() === '' ? undefined : Number(d.maxMarketPrice);
      updates.push({
        id,
        estimatedPrice: est,
        minMarketPrice: min,
        maxMarketPrice: max,
        active: d.active,
      });
    }

    setSavingBulk(true);
    try {
      const res = await apiRequest<{ updatedCount: number; products: CatalogProduct[] }>(
        '/api/admin/catalog/bulk-prices',
        {
          method: 'POST',
          token: adminToken,
          body: { updates },
        }
      );
      const updatedMap = new Map(res.products.map((p) => [p.id, p]));
      const merged = products.map((p) => updatedMap.get(p.id) || p);
      setProducts(merged);
      hydrateDrafts(merged);
      setFeedback(
        `Published ${res.updatedCount} updated market price(s). Previous rates are automatically tracked for customer trend indicators.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save bulk price changes.');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const payload = {
      nameEn: newItem.nameEn,
      nameBn: newItem.nameBn,
      category: newItem.category,
      unit: newItem.unit,
      estimatedPrice: Number(newItem.estimatedPrice),
      minMarketPrice: newItem.minMarketPrice.trim() ? Number(newItem.minMarketPrice) : undefined,
      maxMarketPrice: newItem.maxMarketPrice.trim() ? Number(newItem.maxMarketPrice) : undefined,
      imageKey: newItem.imageKey,
      customImageUrl: newItem.customImageUrl.trim(),
      marketNote: newItem.marketNote.trim(),
      active: true,
    };

    const parsed = catalogProductInputSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check all product fields.');
      return;
    }

    setCreating(true);
    try {
      const res = await apiRequest<{ product: CatalogProduct }>('/api/admin/catalog', {
        method: 'POST',
        token: adminToken,
        body: parsed.data,
      });
      const nextList = [res.product, ...products];
      setProducts(nextList);
      setDrafts((prev) => ({
        ...prev,
        [res.product.id]: {
          estimatedPrice: String(res.product.estimatedPrice),
          minMarketPrice:
            res.product.minMarketPrice !== undefined ? String(res.product.minMarketPrice) : '',
          maxMarketPrice:
            res.product.maxMarketPrice !== undefined ? String(res.product.maxMarketPrice) : '',
          active: res.product.active,
        },
      }));
      setNewItem({
        nameEn: '',
        nameBn: '',
        category: 'Vegetables',
        unit: 'KG',
        estimatedPrice: '',
        minMarketPrice: '',
        maxMarketPrice: '',
        imageKey: 'vegetables',
        customImageUrl: '',
        marketNote: '',
      });
      setShowCreateForm(false);
      setFeedback(`Added "${res.product.nameEn}" to Today's Estimated Market Price Catalog.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add catalog product.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteProduct = async (product: CatalogProduct) => {
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/catalog/${product.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setFeedback(`Removed "${product.nameEn}" from the price catalog.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove product.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#064E27]">Dynamic Market Price Management</h1>
          <p className="text-xs text-[#064E27]/65 mt-0.5">
            Update morning Dhaka market estimated prices, daily price ranges, and seasonal item
            availability in real time. Customers see these estimates immediately in the Smart
            Grocery Catalog.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#064E27] bg-white border border-[#064E27]/15 hover:bg-[#F4FAF2] rounded-lg min-h-[40px] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#009A3E]" />
            {showCreateForm ? 'Close Add Form' : 'Add Catalog Product'}
          </button>
          <button
            type="button"
            onClick={handleSaveAllModified}
            disabled={modifiedIds.length === 0 || savingBulk}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-45 rounded-lg min-h-[40px] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingBulk
              ? 'Publishing Prices...'
              : `Save Modified Prices (${modifiedIds.length})`}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#009A3E]/10 border border-[#009A3E]/25 text-xs text-[#064E27] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#009A3E]" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Horizontal KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-4">
          <p className="text-xs text-[#064E27]/65">Catalog Items</p>
          <p className="font-mono text-2xl font-bold text-[#064E27] mt-1 tabular-nums">
            {products.length}
          </p>
        </div>
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-4">
          <p className="text-xs text-[#064E27]/65">Visible to Customers</p>
          <p className="font-mono text-2xl font-bold text-[#009A3E] mt-1 tabular-nums">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-4">
          <p className="text-xs text-[#064E27]/65">Paused / Seasonal Off</p>
          <p className="font-mono text-2xl font-bold text-[#064E27] mt-1 tabular-nums">
            {products.length - activeCount}
          </p>
        </div>
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-4">
          <p className="text-xs text-[#064E27]/65">Unsaved Price Edits</p>
          <p
            className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
              modifiedIds.length > 0 ? 'text-[#FF6B00]' : 'text-[#064E27]'
            }`}
          >
            {modifiedIds.length}
          </p>
        </div>
      </div>

      {/* Add New Catalog Item Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateProduct}
          className="bg-white border border-[#009A3E]/30 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#064E27]">Add Product to Daily Market Guide</h2>
            <span className="text-xs text-[#064E27]/60">
              Appears immediately in customer catalog with Today&apos;s Estimated Price
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-medium text-[#064E27]/80 mb-1">English Name *</label>
              <input
                type="text"
                required
                value={newItem.nameEn}
                onChange={(e) => setNewItem((p) => ({ ...p, nameEn: e.target.value }))}
                placeholder="e.g. Fresh Hilsha (1 KG)"
                className="w-full px-3 py-2 border border-[#064E27]/15 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-[#064E27]/80 mb-1">Bengali Name *</label>
              <input
                type="text"
                required
                value={newItem.nameBn}
                onChange={(e) => setNewItem((p) => ({ ...p, nameBn: e.target.value }))}
                placeholder="e.g. পদ্মার ইলিশ"
                className="w-full px-3 py-2 font-bn border border-[#064E27]/15 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-[#064E27]/80 mb-1">Category *</label>
              <select
                value={newItem.category}
                onChange={(e) =>
                  setNewItem((p) => ({ ...p, category: e.target.value as GroceryCategory }))
                }
                className="w-full px-3 py-2 border border-[#064E27]/15 rounded-lg bg-white"
              >
                {GROCERY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#064E27]/80 mb-1">Unit *</label>
              <select
                value={newItem.unit}
                onChange={(e) => setNewItem((p) => ({ ...p, unit: e.target.value as CatalogUnit }))}
                className="w-full px-3 py-2 border border-[#064E27]/15 rounded-lg bg-white"
              >
                {CATALOG_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#064E27]/80 mb-1">
                Today&apos;s Est. Price (৳) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={newItem.estimatedPrice}
                onChange={(e) => setNewItem((p) => ({ ...p, estimatedPrice: e.target.value }))}
                placeholder="1650"
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#064E27]/15 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-[#064E27]/80 mb-1">Min Range (৳)</label>
              <input
                type="number"
                min={0}
                value={newItem.minMarketPrice}
                onChange={(e) => setNewItem((p) => ({ ...p, minMarketPrice: e.target.value }))}
                placeholder="1550"
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#064E27]/15 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-[#064E27]/80 mb-1">Max Range (৳)</label>
              <input
                type="number"
                min={0}
                value={newItem.maxMarketPrice}
                onChange={(e) => setNewItem((p) => ({ ...p, maxMarketPrice: e.target.value }))}
                placeholder="1800"
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#064E27]/15 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-[#064E27]/80 mb-1">Category Photo</label>
              <select
                value={newItem.imageKey}
                onChange={(e) =>
                  setNewItem((p) => ({ ...p, imageKey: e.target.value as CatalogImageKey }))
                }
                className="w-full px-3 py-2 border border-[#064E27]/15 rounded-lg bg-white"
              >
                {IMAGE_KEY_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#064E27]/80 mb-1">
                Market Note (Optional)
              </label>
              <input
                type="text"
                value={newItem.marketNote}
                onChange={(e) => setNewItem((p) => ({ ...p, marketNote: e.target.value }))}
                placeholder="e.g. Fresh morning river catch; cleaned & scaled on request"
                className="w-full px-3 py-2 border border-[#064E27]/15 rounded-lg bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#064E27]/80 mb-1">
                Custom Image URL (Optional https://)
              </label>
              <input
                type="url"
                value={newItem.customImageUrl}
                onChange={(e) => setNewItem((p) => ({ ...p, customImageUrl: e.target.value }))}
                placeholder="https://..."
                className="w-full px-3 py-2 border border-[#064E27]/15 rounded-lg bg-white"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 text-xs font-medium text-[#064E27]/75 border border-[#064E27]/15 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {creating ? 'Adding Product...' : 'Add to Catalog'}
            </button>
          </div>
        </form>
      )}

      {/* Search, Filter & Quick Morning % Adjuster */}
      <div className="bg-white border border-[#064E27]/10 rounded-xl p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-4">
          <label className="block text-[11px] font-medium text-[#064E27]/70 mb-1">
            Search Products
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-[#064E27]/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search English or Bengali name..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-[#064E27]/15 rounded-lg bg-white"
            />
          </div>
        </div>

        <div className="lg:col-span-3">
          <label className="block text-[11px] font-medium text-[#064E27]/70 mb-1">
            Filter Category
          </label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-[#064E27]/15 rounded-lg bg-white"
          >
            <option value="ALL">All Categories ({products.length})</option>
            {GROCERY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-5 pt-2 lg:pt-0 lg:pl-3 lg:border-l border-[#064E27]/10">
          <label className="block text-[11px] font-medium text-[#064E27]/70 mb-1">
            Morning Rate Quick Adjust (Preview into drafts)
          </label>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <select
              value={adjustCategory}
              onChange={(e) => setAdjustCategory(e.target.value)}
              className="flex-1 min-w-[120px] px-2.5 py-2 text-xs border border-[#064E27]/15 rounded-lg bg-white"
            >
              <option value="ALL">All Items</option>
              {GROCERY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <div className="relative w-24 shrink-0">
              <input
                type="number"
                min={-50}
                max={100}
                value={adjustPercent}
                onChange={(e) => setAdjustPercent(e.target.value)}
                className="w-full pl-2.5 pr-7 py-2 text-xs font-mono tabular-nums border border-[#064E27]/15 rounded-lg bg-white"
              />
              <Percent className="w-3.5 h-3.5 text-[#064E27]/45 absolute right-2 top-1/2 -translate-y-1/2" />
            </div>
            <button
              type="button"
              onClick={applyPercentageAdjustment}
              className="px-3 py-2 text-xs font-semibold text-[#064E27] bg-[#F4FAF2] hover:bg-[#009A3E] hover:text-white border border-[#064E27]/15 rounded-lg whitespace-nowrap cursor-pointer"
            >
              Apply %
            </button>
          </div>
        </div>
      </div>

      {/* Inline Dynamic Price Table */}
      <div className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#064E27]/10 flex items-center justify-between gap-2 bg-[#F4FAF2]">
          <span className="text-xs font-semibold text-[#064E27]">
            Showing {filteredProducts.length} of {products.length} market price items
          </span>
          <div className="flex items-center gap-2">
            {modifiedIds.length > 0 && (
              <button
                type="button"
                onClick={() => hydrateDrafts(products)}
                className="text-xs font-medium text-[#064E27]/70 hover:text-[#064E27] underline cursor-pointer"
              >
                Discard Edits
              </button>
            )}
            <button
              type="button"
              onClick={loadCatalog}
              disabled={loading}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#064E27] bg-white border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Reload
            </button>
          </div>
        </div>

        {loading && products.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#064E27]/65">
            Loading dynamic market price catalog...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#064E27]/65">
            No catalog products match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#064E27]/10 text-[#064E27]/70 bg-white">
                  <th className="py-3 px-4 font-semibold">Product</th>
                  <th className="py-3 px-3 font-semibold">Unit</th>
                  <th className="py-3 px-3 font-semibold">Today&apos;s Est. (৳)</th>
                  <th className="py-3 px-3 font-semibold">Market Range (৳)</th>
                  <th className="py-3 px-3 font-semibold">Previous / Trend</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#064E27]/10">
                {filteredProducts.map((product) => {
                  const draft = drafts[product.id] || {
                    estimatedPrice: String(product.estimatedPrice),
                    minMarketPrice:
                      product.minMarketPrice !== undefined ? String(product.minMarketPrice) : '',
                    maxMarketPrice:
                      product.maxMarketPrice !== undefined ? String(product.maxMarketPrice) : '',
                    active: product.active,
                  };
                  const isDirty = modifiedIds.includes(product.id);
                  const prevDiff =
                    typeof product.previousPrice === 'number'
                      ? product.estimatedPrice - product.previousPrice
                      : null;
                  const imgSrc = product.customImageUrl || CATALOG_IMAGES[product.imageKey];

                  return (
                    <tr
                      key={product.id}
                      className={isDirty ? 'bg-[#FF6B00]/6' : 'hover:bg-[#F4FAF2]/60'}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[210px]">
                          <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#064E27]/10 shrink-0 bg-[#F4FAF2]">
                            <ResilientImage
                              src={imgSrc}
                              alt={product.nameEn}
                              fallbackTitle={product.nameEn}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#064E27] truncate">
                              {product.nameEn}
                            </p>
                            <p className="font-bn text-[#064E27]/75 truncate">{product.nameBn}</p>
                            <p className="text-[11px] text-[#064E27]/55 truncate">
                              {product.category}
                              {product.marketNote ? ` · ${product.marketNote}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono font-medium text-[#064E27] whitespace-nowrap">
                        {product.unit}
                      </td>

                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={1}
                          value={draft.estimatedPrice}
                          onChange={(e) =>
                            updateDraft(product.id, { estimatedPrice: e.target.value })
                          }
                          aria-label={`Today estimated price for ${product.nameEn}`}
                          className={`w-24 px-2.5 py-1.5 font-mono font-semibold tabular-nums border rounded-lg bg-white ${
                            isDirty ? 'border-[#FF6B00]' : 'border-[#064E27]/20'
                          }`}
                        />
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            value={draft.minMarketPrice}
                            onChange={(e) =>
                              updateDraft(product.id, { minMarketPrice: e.target.value })
                            }
                            placeholder="Min"
                            aria-label={`Minimum market price for ${product.nameEn}`}
                            className="w-20 px-2 py-1.5 font-mono tabular-nums border border-[#064E27]/15 rounded-lg bg-white"
                          />
                          <span className="text-[#064E27]/40">–</span>
                          <input
                            type="number"
                            min={0}
                            value={draft.maxMarketPrice}
                            onChange={(e) =>
                              updateDraft(product.id, { maxMarketPrice: e.target.value })
                            }
                            placeholder="Max"
                            aria-label={`Maximum market price for ${product.nameEn}`}
                            className="w-20 px-2 py-1.5 font-mono tabular-nums border border-[#064E27]/15 rounded-lg bg-white"
                          />
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {prevDiff !== null && prevDiff !== 0 ? (
                          <div
                            className={`inline-flex items-center gap-1 font-mono tabular-nums font-medium ${
                              prevDiff > 0 ? 'text-[#FF6B00]' : 'text-[#009A3E]'
                            }`}
                          >
                            {prevDiff > 0 ? (
                              <TrendingUp className="w-3.5 h-3.5" />
                            ) : (
                              <TrendingDown className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {prevDiff > 0 ? `+${formatBDT(prevDiff)}` : formatBDT(prevDiff)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#064E27]/55">Stable</span>
                        )}
                        <p className="text-[10px] text-[#064E27]/50 font-mono mt-0.5">
                          {new Date(product.priceUpdatedAt).toLocaleDateString()}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.active}
                            onChange={(e) => updateDraft(product.id, { active: e.target.checked })}
                            className="accent-[#009A3E] w-4 h-4"
                          />
                          <span className={draft.active ? 'text-[#009A3E] font-medium' : 'text-[#064E27]/55'}>
                            {draft.active ? 'Active' : 'Paused'}
                          </span>
                        </label>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(product)}
                          aria-label={`Delete ${product.nameEn}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
