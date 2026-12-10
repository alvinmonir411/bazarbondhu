import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  LineChart,
  Mic,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingBasket,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PriceHistoryModal } from '../components/PriceHistoryModal';
import { ResilientImage } from '../components/ResilientImage';
import { VoiceOrderPanel } from '../components/VoiceOrderPanel';
import { apiRequest, ApiError } from '../lib/api';
import { CATALOG_IMAGES } from '../lib/assets';
import {
  CATALOG_UNITS,
  COD_EXTRA_FEE,
  GROCERY_CATEGORIES,
  QUALITY_PREFERENCES,
  formatBDT,
  type CatalogProduct,
  type CatalogUnit,
  type GroceryCategory,
  type MarketListItem,
  type PaymentPreference,
  type QualityPreference,
  type SavedMarketList,
  type ServicePackage,
  type ServiceType,
  type SmartSuggestionItem,
} from '../shared/types';

interface CatalogPageProps {
  servicePackages: ServicePackage[];
  marketList: MarketListItem[];
  portalToken?: string | null;
  onMarketListChange: (items: MarketListItem[]) => void;
  onProceedToOrder: (
    items: MarketListItem[],
    serviceType: ServiceType,
    estimatedBudget: number,
    paymentPreference: PaymentPreference
  ) => void;
}

const LOCAL_SAVED_LISTS_KEY = 'bazarbondhu_saved_market_lists_v1';

function readLocalSavedLists(): SavedMarketList[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_SAVED_LISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedMarketList[]) : [];
  } catch {
    return [];
  }
}

function writeLocalSavedLists(lists: SavedMarketList[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_SAVED_LISTS_KEY, JSON.stringify(lists));
  } catch {
    // Ignore storage quota errors
  }
}

type PricePreset = 'ALL' | 'UNDER_100' | '100_300' | 'OVER_300';

export function CatalogPage({
  servicePackages,
  marketList,
  portalToken,
  onMarketListChange,
  onProceedToOrder,
}: CatalogPageProps) {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Phase 4: Price History Modal & Smart Suggestions
  const [historyProduct, setHistoryProduct] = useState<CatalogProduct | null>(null);
  const [suggestions, setSuggestions] = useState<SmartSuggestionItem[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [pricePreset, setPricePreset] = useState<PricePreset>('ALL');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  // Per-card quantity & quality selection before adding
  const [cardQty, setCardQty] = useState<Record<string, number>>({});
  const [cardQuality, setCardQuality] = useState<Record<string, QualityPreference>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  // Utility panels: Voice Order / Custom Product / Saved Lists / Reorder
  const [activeTool, setActiveTool] = useState<'none' | 'voice' | 'custom' | 'saved' | 'reorder'>('none');

  // Custom product form state
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<GroceryCategory>('Vegetables');
  const [customUnit, setCustomUnit] = useState<CatalogUnit>('KG');
  const [customQty, setCustomQty] = useState('1');
  const [customPrice, setCustomPrice] = useState('100');
  const [customQuality, setCustomQuality] = useState<QualityPreference>(QUALITY_PREFERENCES[0]);
  const [customNote, setCustomNote] = useState('');

  // Budget calculator state
  const [selectedService, setSelectedService] = useState<ServiceType>('DAILY_FRESH');
  const [paymentPreference, setPaymentPreference] = useState<PaymentPreference>('ADVANCE');
  const [targetBudget, setTargetBudget] = useState('');

  // Save Market List state
  const [savedLists, setSavedLists] = useState<SavedMarketList[]>(() => readLocalSavedLists());
  const [listNameInput, setListNameInput] = useState('');
  const [syncPhone, setSyncPhone] = useState('');
  const [savingList, setSavingList] = useState(false);

  // Reorder state
  const [reorderCode, setReorderCode] = useState('');
  const [reorderPhone, setReorderPhone] = useState('');
  const [reordering, setReordering] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ products: CatalogProduct[] }>('/api/catalog')
      .then((res) => setProducts(res.products))
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : 'Unable to load today’s market catalog.')
      )
      .finally(() => setLoading(false));
  }, []);

  const currentItemNamesKey = useMemo(
    () => marketList.map((m) => m.name).sort().join('|'),
    [marketList]
  );

  useEffect(() => {
    let active = true;
    const names = currentItemNamesKey ? currentItemNamesKey.split('|') : [];
    apiRequest<{ suggestions: SmartSuggestionItem[] }>('/api/catalog/suggestions', {
      method: 'POST',
      token: portalToken || undefined,
      body: { currentItemNames: names },
    })
      .then((res) => {
        if (active) setSuggestions(res.suggestions);
      })
      .catch(() => {
        // Non-critical strip
      });
    return () => {
      active = false;
    };
  }, [currentItemNamesKey, portalToken]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minP =
      minPrice !== ''
        ? Number(minPrice)
        : pricePreset === '100_300'
          ? 100
          : pricePreset === 'OVER_300'
            ? 300
            : null;
    const maxP =
      maxPrice !== ''
        ? Number(maxPrice)
        : pricePreset === 'UNDER_100'
          ? 100
          : pricePreset === '100_300'
            ? 300
            : null;

    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (
        q &&
        !p.nameEn.toLowerCase().includes(q) &&
        !p.nameBn.toLowerCase().includes(q) &&
        !p.marketNote.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (minP !== null && Number.isFinite(minP) && p.estimatedPrice < minP) return false;
      if (maxP !== null && Number.isFinite(maxP) && p.estimatedPrice > maxP) return false;
      return true;
    });
  }, [products, search, categoryFilter, pricePreset, minPrice, maxPrice]);

  const activePackage = useMemo(
    () => servicePackages.find((p) => p.code === selectedService) || servicePackages[0],
    [servicePackages, selectedService]
  );

  const groceriesSubtotal = useMemo(
    () => marketList.reduce((sum, item) => sum + item.unitEstimatedPrice * item.quantity, 0),
    [marketList]
  );
  const serviceFee = activePackage?.serviceFee ?? 60;
  const deliveryFee = activePackage?.deliveryFee ?? 40;
  const codFee = paymentPreference === 'CASH_ON_DELIVERY' ? COD_EXTRA_FEE : 0;
  const grandEstimatedTotal =
    groceriesSubtotal + (marketList.length > 0 ? serviceFee + deliveryFee + codFee : 0);

  const parsedTargetBudget = Number(targetBudget) || 0;
  const budgetPct =
    parsedTargetBudget > 0 ? Math.min(100, Math.round((groceriesSubtotal / parsedTargetBudget) * 100)) : 0;
  const overBudgetBy =
    parsedTargetBudget > 0 && groceriesSubtotal > parsedTargetBudget
      ? Math.round(groceriesSubtotal - parsedTargetBudget)
      : 0;

  const getQtyForCard = (id: string) => cardQty[id] ?? 1;
  const getQualityForCard = (id: string) => cardQuality[id] ?? QUALITY_PREFERENCES[0];

  const handleAddProductToList = (product: CatalogProduct) => {
    const qty = getQtyForCard(product.id);
    const quality = getQualityForCard(product.id);
    const existingIdx = marketList.findIndex(
      (i) => i.productId === product.id && i.qualityPreference === quality
    );

    if (existingIdx >= 0) {
      const updated = marketList.map((item, idx) =>
        idx === existingIdx ? { ...item, quantity: item.quantity + qty } : item
      );
      onMarketListChange(updated);
    } else {
      const nextItem: MarketListItem = {
        id: `ml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        name: product.nameEn,
        nameBn: product.nameBn,
        category: product.category,
        unit: product.unit,
        unitEstimatedPrice: product.estimatedPrice,
        quantity: qty,
        qualityPreference: quality,
        customNote: '',
        isCustom: false,
      };
      onMarketListChange([...marketList, nextItem]);
    }

    setJustAddedId(product.id);
    setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1100);
  };

  const handleAddCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (customName.trim().length < 2) {
      setError('Enter a product name (min 2 characters).');
      return;
    }
    const qtyNum = Math.max(0.5, Number(customQty) || 1);
    const priceNum = Math.max(0, Number(customPrice) || 0);
    const nextItem: MarketListItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: customName.trim(),
      category: customCategory,
      unit: customUnit,
      unitEstimatedPrice: priceNum,
      quantity: qtyNum,
      qualityPreference: customQuality,
      customNote: customNote.trim(),
      isCustom: true,
    };
    onMarketListChange([...marketList, nextItem]);
    setCustomName('');
    setCustomQty('1');
    setCustomNote('');
    setError(null);
    setFeedback(`Added custom product "${nextItem.name}" to your Market List.`);
  };

  const updateListItemQty = (id: string, delta: number) => {
    const next = marketList
      .map((item) =>
        item.id === id ? { ...item, quantity: Math.max(0, Number((item.quantity + delta).toFixed(2))) } : item
      )
      .filter((item) => item.quantity > 0);
    onMarketListChange(next);
  };

  const updateListItemField = <K extends keyof MarketListItem>(
    id: string,
    field: K,
    value: MarketListItem[K]
  ) => {
    onMarketListChange(
      marketList.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const removeListItem = (id: string) => {
    onMarketListChange(marketList.filter((i) => i.id !== id));
  };

  const handleSaveCurrentList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (marketList.length === 0) {
      setError('Add at least one item to your Market List before saving.');
      return;
    }
    const cleanName = listNameInput.trim() || `Weekly Bazar (${new Date().toLocaleDateString()})`;
    const now = new Date().toISOString();
    const localRecord: SavedMarketList = {
      id: `local-${Date.now()}`,
      name: cleanName,
      phone: syncPhone.trim() || undefined,
      items: marketList,
      estimatedSubtotal: Math.round(groceriesSubtotal),
      createdAt: now,
      updatedAt: now,
    };

    setSavingList(true);
    setError(null);
    try {
      let savedRecord = localRecord;
      if (syncPhone.trim().length >= 10) {
        const res = await apiRequest<{ list: SavedMarketList }>('/api/saved-lists', {
          method: 'POST',
          body: {
            name: cleanName,
            phone: syncPhone.trim(),
            items: marketList,
          },
        });
        savedRecord = res.list;
      }
      const nextSaved = [savedRecord, ...savedLists.filter((l) => l.id !== savedRecord.id)];
      setSavedLists(nextSaved);
      writeLocalSavedLists(nextSaved);
      setListNameInput('');
      setFeedback(
        syncPhone.trim().length >= 10
          ? `Saved "${savedRecord.name}" to your phone (${savedRecord.phone}) & this browser for next week.`
          : `Saved "${savedRecord.name}" on this device for next week's bazar.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save market list.');
    } finally {
      setSavingList(false);
    }
  };

  const handleLoadPhoneLists = async () => {
    if (syncPhone.trim().length < 10) {
      setError('Enter your Bangladesh phone number to fetch synced lists.');
      return;
    }
    setSavingList(true);
    setError(null);
    try {
      const res = await apiRequest<{ lists: SavedMarketList[] }>('/api/saved-lists/lookup', {
        method: 'POST',
        body: { phone: syncPhone.trim() },
      });
      const merged = [
        ...res.lists,
        ...savedLists.filter((l) => !res.lists.some((r) => r.id === l.id)),
      ];
      setSavedLists(merged);
      writeLocalSavedLists(merged);
      setFeedback(
        res.lists.length > 0
          ? `Loaded ${res.lists.length} saved list(s) linked to ${syncPhone.trim()}.`
          : 'No cloud-saved lists found for that phone number yet.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not fetch saved lists.');
    } finally {
      setSavingList(false);
    }
  };

  const handleApplySavedList = (list: SavedMarketList) => {
    // Refresh prices against today's latest catalog rates
    const refreshed = list.items.map((item) => {
      const match = item.productId ? products.find((p) => p.id === item.productId) : null;
      return match ? { ...item, unitEstimatedPrice: match.estimatedPrice } : item;
    });
    onMarketListChange(refreshed);
    setFeedback(`Loaded "${list.name}" with today’s latest estimated market prices.`);
    setActiveTool('none');
  };

  const handleDeleteSavedList = async (list: SavedMarketList) => {
    const next = savedLists.filter((l) => l.id !== list.id);
    setSavedLists(next);
    writeLocalSavedLists(next);
    if (list.phone && !list.id.startsWith('local-')) {
      try {
        await apiRequest(
          `/api/saved-lists/${encodeURIComponent(list.id)}?phone=${encodeURIComponent(list.phone)}`,
          { method: 'DELETE' }
        );
      } catch {
        // Already removed locally
      }
    }
  };

  const handleReorderLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setReordering(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        orderCode: string;
        serviceType: ServiceType;
        items: MarketListItem[];
      }>('/api/orders/reorder-lookup', {
        method: 'POST',
        body: { orderCode: reorderCode, phone: reorderPhone },
      });
      onMarketListChange(res.items);
      setSelectedService(res.serviceType);
      setFeedback(
        `Loaded ${res.items.length} item(s) from previous order ${res.orderCode} with today’s updated market prices.`
      );
      setActiveTool('none');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load previous order.');
    } finally {
      setReordering(false);
    }
  };

  const lastUpdatedLabel = useMemo(() => {
    if (products.length === 0) return 'Today';
    const latest = products.reduce(
      (max, p) => Math.max(max, new Date(p.priceUpdatedAt).getTime()),
      0
    );
    return latest > 0
      ? new Date(latest).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'Today';
  }, [products]);

  return (
    <div
      className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 lg:py-12 ${
        marketList.length > 0 ? 'pb-28 lg:pb-12' : 'pb-10'
      }`}
    >
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#064E27]/12">
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-[#009A3E]">
            Smart Grocery Catalog · Today’s Dhaka Market Price Guide (Updated {lastUpdatedLabel})
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#064E27] mt-1.5 [text-wrap:balance]">
            Plan your market list with clear estimated prices
          </h1>
          <p className="font-bn text-base text-[#064E27]/75 mt-2">
            আজকের সম্ভাব্য বাজারদর দেখে আপনার বাজারের তালিকা ও বাজেট তৈরি করুন। আমরা স্টক থেকে নয়, আপনার অর্ডার নিশ্চিত হলে সরাসরি বাজার থেকে তাজা পণ্য কিনে আনি।
          </p>
        </div>

        {/* Smart Action Triggers */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'voice' ? 'none' : 'voice'))}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap min-h-[42px] cursor-pointer ${
              activeTool === 'voice'
                ? 'bg-[#009A3E] text-white border-[#009A3E]'
                : 'bg-white text-[#064E27] border-[#009A3E]/35 hover:bg-[#F4FAF2]'
            }`}
          >
            <Mic className={`w-4 h-4 ${activeTool === 'voice' ? 'text-white' : 'text-[#009A3E]'}`} />
            Voice Order
          </button>
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'custom' ? 'none' : 'custom'))}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap min-h-[42px] cursor-pointer ${
              activeTool === 'custom'
                ? 'bg-[#064E27] text-white border-[#064E27]'
                : 'bg-white text-[#064E27] border-[#064E27]/15 hover:bg-[#F4FAF2]'
            }`}
          >
            <Plus className="w-4 h-4" />
            Add Custom Product
          </button>
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'saved' ? 'none' : 'saved'))}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap min-h-[42px] cursor-pointer ${
              activeTool === 'saved'
                ? 'bg-[#064E27] text-white border-[#064E27]'
                : 'bg-white text-[#064E27] border-[#064E27]/15 hover:bg-[#F4FAF2]'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            Saved Lists ({savedLists.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'reorder' ? 'none' : 'reorder'))}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap min-h-[42px] cursor-pointer ${
              activeTool === 'reorder'
                ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                : 'bg-white text-[#064E27] border-[#064E27]/15 hover:bg-[#F4FAF2]'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            Reorder Previous Bazar
          </button>
        </div>
      </div>

      {/* Feedback & Error Notices */}
      {error && (
        <div role="alert" className="mt-6 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div className="mt-6 p-4 rounded-xl bg-[#009A3E]/10 border border-[#009A3E]/25 flex items-start gap-2.5 text-sm text-[#064E27]">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#009A3E]" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Expandable Tool Panels: Voice Order / Custom Product / Saved Lists / Reorder */}
      {activeTool === 'voice' && (
        <VoiceOrderPanel
          products={products}
          onAddParsedItems={(parsed) => {
            onMarketListChange([...marketList, ...parsed]);
            setFeedback(`Added ${parsed.length} voice-dictated item(s) to your Market List.`);
            setActiveTool('none');
          }}
        />
      )}

      {activeTool === 'custom' && (
        <form
          onSubmit={handleAddCustomProduct}
          className="mt-6 bg-white border border-[#009A3E]/35 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#064E27]">
                Add Custom Product <span className="font-bn text-sm font-medium text-[#009A3E]">(তালিকায় নেই এমন পণ্য যোগ করুন)</span>
              </h2>
              <p className="text-xs text-[#064E27]/65 mt-0.5">
                Can’t find a specific vegetable, fish, or household item in the catalog? Add it directly to your Market List.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Koi Fish / কৈ মাছ"
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Category</label>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as GroceryCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              >
                {GROCERY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Unit</label>
              <select
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value as CatalogUnit)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              >
                {CATALOG_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-1">
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Qty</label>
              <input
                type="number"
                step="any"
                min="0.5"
                required
                value={customQty}
                onChange={(e) => setCustomQty(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Est. Price / Unit (৳)</label>
              <input
                type="number"
                min="0"
                required
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Quality</label>
              <select
                value={customQuality}
                onChange={(e) => setCustomQuality(e.target.value as QualityPreference)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg h-[38px]"
              >
                {QUALITY_PREFERENCES.map((qp) => (
                  <option key={qp} value={qp}>{qp}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-9">
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Optional instruction (e.g. Live deshi variety, cleaned & medium size)"
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg min-h-[40px] cursor-pointer"
              >
                Add Custom Item to List
              </button>
            </div>
          </div>
        </form>
      )}

      {activeTool === 'saved' && (
        <div className="mt-6 bg-white border border-[#064E27]/15 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleSaveCurrentList} className="lg:col-span-6 space-y-3">
              <h2 className="text-base font-bold text-[#064E27]">
                Save Current Market List <span className="font-bn text-sm font-medium text-[#009A3E]">(পরবর্তী সপ্তাহে ব্যবহারের জন্য)</span>
              </h2>
              <p className="text-xs text-[#064E27]/65">
                Save your current {marketList.length} item(s) to reuse next week. Optionally enter your phone to sync lists in the database.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={listNameInput}
                  onChange={(e) => setListNameInput(e.target.value)}
                  placeholder="List name (e.g. Weekly Family Bazar)"
                  className="px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                />
                <input
                  type="tel"
                  value={syncPhone}
                  onChange={(e) => setSyncPhone(e.target.value)}
                  placeholder="Optional phone to sync (017XXXXXXXX)"
                  className="px-3 py-2 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={savingList || marketList.length === 0}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {savingList ? 'Saving...' : 'Save Current List'}
                </button>
                <button
                  type="button"
                  disabled={savingList}
                  onClick={handleLoadPhoneLists}
                  className="px-4 py-2 text-xs font-semibold text-[#064E27] border border-[#064E27]/15 hover:bg-[#F4FAF2] rounded-lg cursor-pointer"
                >
                  Fetch Lists by Phone
                </button>
              </div>
            </form>

            <div className="lg:col-span-6 lg:border-l lg:border-[#064E27]/10 lg:pl-6">
              <h3 className="text-sm font-bold text-[#064E27] mb-2">Your Saved Market Lists</h3>
              {savedLists.length === 0 ? (
                <p className="text-xs text-[#064E27]/60">
                  No saved lists yet. Build your weekly bazar list and save it for one-click reuse.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-56 overflow-auto pr-1">
                  {savedLists.map((list) => (
                    <div
                      key={list.id}
                      className="p-3 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#064E27] truncate">{list.name}</p>
                        <p className="text-xs text-[#064E27]/65 font-mono tabular-nums">
                          {list.items.length} item(s) · Est. {formatBDT(list.estimatedSubtotal)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleApplySavedList(list)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                        >
                          Load List
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${list.name}`}
                          onClick={() => handleDeleteSavedList(list)}
                          className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTool === 'reorder' && (
        <form
          onSubmit={handleReorderLookup}
          className="mt-6 bg-white border border-[#FF6B00]/45 rounded-xl p-6 space-y-4"
        >
          <div>
            <h2 className="text-base font-bold text-[#064E27]">
              Reorder Previous Bazar <span className="font-bn text-sm font-medium text-[#FF6B00]">(আগের বাজার আবার অর্ডার করুন)</span>
            </h2>
            <p className="text-xs text-[#064E27]/70 mt-0.5">
              Enter your previous Order ID and phone number. We will load your exact past grocery items into your Market List updated with today’s latest market prices.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Previous Order ID *</label>
              <input
                type="text"
                required
                value={reorderCode}
                onChange={(e) => setReorderCode(e.target.value)}
                placeholder="BB-2026-123456"
                className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Registered Phone *</label>
              <input
                type="tel"
                required
                value={reorderPhone}
                onChange={(e) => setReorderPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={reordering}
              className="py-2.5 px-5 text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#D95A00] disabled:opacity-60 rounded-lg min-h-[40px] cursor-pointer"
            >
              {reordering ? 'Loading Previous List...' : 'Load Items for Reorder'}
            </button>
          </div>
        </form>
      )}

      {/* Main Layout: Catalog Grid (Left 8 cols) + Sticky Smart Market List & Budget Calculator (Right 4 cols) */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT: Smart Suggestions + Filters + Product Catalog */}
        <div className="lg:col-span-8 space-y-6">
          {/* Phase 4: Smart Suggestions Strip */}
          {suggestions.length > 0 && (
            <section className="bg-white border border-[#064E27]/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#064E27] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" />
                  Smart Suggestions for Today’s Bazar
                </p>
                <span className="text-[11px] text-[#064E27]/60">
                  Price drops & Dhaka kitchen pairings
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {suggestions.slice(0, 3).map((sug) => (
                  <div
                    key={sug.product.id}
                    className="p-3 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10 flex flex-col justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#009A3E] truncate">
                        {sug.reasonLabel}
                      </p>
                      <p className="text-xs font-bold text-[#064E27] truncate mt-0.5">
                        {sug.product.nameEn}{' '}
                        <span className="font-bn font-normal text-[#064E27]/70">
                          ({sug.product.nameBn})
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#064E27] tabular-nums">
                        {formatBDT(sug.product.estimatedPrice)}/{sug.product.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddProductToList(sug.product)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Search & Price Range Filter Bar */}
          <div className="bg-white border border-[#064E27]/10 rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6 relative">
                <Search className="w-4 h-4 text-[#064E27]/45 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by English or বাংলা name (e.g. Onion, রুই মাছ)..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div className="sm:col-span-3">
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => {
                    setMinPrice(e.target.value);
                    setPricePreset('ALL');
                  }}
                  placeholder="Min Price (৳)"
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div className="sm:col-span-3">
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => {
                    setMaxPrice(e.target.value);
                    setPricePreset('ALL');
                  }}
                  placeholder="Max Price (৳)"
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#064E27]/10">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F4FAF2] rounded-lg">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('ALL')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === 'ALL'
                      ? 'bg-[#064E27] text-white'
                      : 'text-[#064E27]/70 hover:text-[#064E27]'
                  }`}
                >
                  All ({products.length})
                </button>
                {GROCERY_CATEGORIES.filter((c) => c !== 'Other').map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-[#009A3E] text-white font-semibold'
                        : 'text-[#064E27]/70 hover:text-[#064E27]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Price Range Quick Presets */}
              <div className="flex items-center gap-1 text-xs">
                {(
                  [
                    { id: 'ALL', label: 'Any ৳' },
                    { id: 'UNDER_100', label: '≤ ৳100' },
                    { id: '100_300', label: '৳100–300' },
                    { id: 'OVER_300', label: '৳300+' },
                  ] as { id: PricePreset; label: string }[]
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setPricePreset(preset.id);
                      setMinPrice('');
                      setMaxPrice('');
                    }}
                    className={`px-2.5 py-1.5 rounded-md font-mono font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      pricePreset === preset.id && !minPrice && !maxPrice
                        ? 'bg-[#064E27] text-white'
                        : 'text-[#064E27]/70 hover:bg-[#F4FAF2]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-96 bg-white border border-[#064E27]/10 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#064E27]/10 rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-bold text-[#064E27]">
                No catalog products match your filter
              </p>
              <p className="text-sm text-[#064E27]/70">
                Try clearing filters, or add any custom grocery item directly to your Market List.
              </p>
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('ALL');
                    setPricePreset('ALL');
                    setMinPrice('');
                    setMaxPrice('');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-[#064E27] border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] cursor-pointer"
                >
                  Clear Filters
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTool('custom')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                >
                  Add Custom Product
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredProducts.map((product) => {
                const qty = getQtyForCard(product.id);
                const quality = getQualityForCard(product.id);
                const inListCount = marketList
                  .filter((m) => m.productId === product.id)
                  .reduce((s, m) => s + m.quantity, 0);
                const priceDiff =
                  typeof product.previousPrice === 'number'
                    ? product.estimatedPrice - product.previousPrice
                    : 0;
                const imgSrc = product.customImageUrl || CATALOG_IMAGES[product.imageKey];

                return (
                  <article
                    key={product.id}
                    className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
                  >
                    <div>
                      <div className="aspect-[4/3] bg-[#F4FAF2] overflow-hidden">
                        <ResilientImage
                          src={imgSrc}
                          alt={`${product.nameEn} (${product.nameBn})`}
                          fallbackTitle={product.nameEn}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="p-4 space-y-2.5">
                        {/* Quiet unboxed metadata line */}
                        <div className="flex items-center justify-between gap-2 text-xs text-[#064E27]/60">
                          <span className="truncate">{product.category}</span>
                          <span className="font-mono font-semibold text-[#064E27] shrink-0">
                            {product.unit}
                          </span>
                        </div>

                        <div>
                          <h3 className="text-base font-bold text-[#064E27] leading-snug">
                            {product.nameEn}
                          </h3>
                          <p className="font-bn text-sm text-[#009A3E] font-medium">
                            {product.nameBn}
                          </p>
                        </div>

                        {/* Clear Price Display System + Price History Trigger */}
                        <div className="pt-2 border-t border-[#064E27]/10">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] text-[#064E27]/60">
                              Today’s Estimated Market Price
                            </p>
                            <button
                              type="button"
                              onClick={() => setHistoryProduct(product)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#009A3E] hover:underline cursor-pointer"
                            >
                              <LineChart className="w-3 h-3" />
                              History
                            </button>
                          </div>
                          <div className="flex items-baseline justify-between gap-2 mt-0.5">
                            <p className="font-mono text-lg font-bold text-[#064E27] tabular-nums">
                              {formatBDT(product.estimatedPrice)}{' '}
                              <span className="text-xs font-normal text-[#064E27]/65">
                                / {product.unit}
                              </span>
                            </p>
                            {priceDiff !== 0 && (
                              <span
                                className={`font-mono text-[11px] font-semibold tabular-nums ${
                                  priceDiff > 0 ? 'text-[#FF6B00]' : 'text-[#009A3E]'
                                }`}
                              >
                                {priceDiff > 0 ? `↑ +৳${priceDiff}` : `↓ -৳${Math.abs(priceDiff)}`}
                              </span>
                            )}
                          </div>
                          {typeof product.minMarketPrice === 'number' &&
                            typeof product.maxMarketPrice === 'number' &&
                            product.maxMarketPrice > product.minMarketPrice && (
                              <p className="text-[11px] text-[#064E27]/55 font-mono tabular-nums mt-0.5">
                                Market range {formatBDT(product.minMarketPrice)} –{' '}
                                {formatBDT(product.maxMarketPrice)}
                              </p>
                            )}
                        </div>

                        {/* Quality Preference Selector */}
                        <div>
                          <label className="sr-only">Quality Preference for {product.nameEn}</label>
                          <select
                            value={quality}
                            onChange={(e) =>
                              setCardQuality((prev) => ({
                                ...prev,
                                [product.id]: e.target.value as QualityPreference,
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-[#F4FAF2] border border-[#064E27]/12 rounded-lg text-[#064E27]"
                          >
                            {QUALITY_PREFERENCES.map((qp) => (
                              <option key={qp} value={qp}>
                                {qp}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Quantity Selector + Add to My Market List */}
                    <div className="px-4 pb-4 pt-1 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#064E27]/15 rounded-lg bg-white">
                          <button
                            type="button"
                            aria-label={`Decrease quantity for ${product.nameEn}`}
                            onClick={() =>
                              setCardQty((prev) => ({
                                ...prev,
                                [product.id]: Math.max(1, getQtyForCard(product.id) - 1),
                              }))
                            }
                            className="w-9 h-9 inline-flex items-center justify-center text-[#064E27] hover:bg-[#F4FAF2] rounded-l-lg cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-9 text-center font-mono text-xs font-bold text-[#064E27] tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity for ${product.nameEn}`}
                            onClick={() =>
                              setCardQty((prev) => ({
                                ...prev,
                                [product.id]: Math.min(50, getQtyForCard(product.id) + 1),
                              }))
                            }
                            className="w-9 h-9 inline-flex items-center justify-center text-[#064E27] hover:bg-[#F4FAF2] rounded-r-lg cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="font-mono text-xs font-semibold text-[#064E27]/75 tabular-nums">
                          {formatBDT(product.estimatedPrice * qty)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddProductToList(product)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold rounded-lg transition-colors min-h-[40px] cursor-pointer ${
                          justAddedId === product.id
                            ? 'bg-[#064E27] text-white'
                            : 'bg-[#009A3E] hover:bg-[#007B32] text-white'
                        }`}
                      >
                        {justAddedId === product.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Added to Market List
                          </>
                        ) : (
                          <>
                            Add to My Market List
                            {inListCount > 0 ? ` (${inListCount})` : ''}
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: Sticky Smart Market List & Budget Calculator */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-5.5rem)] flex flex-col bg-white border border-[#064E27]/15 rounded-xl overflow-hidden shadow-sm">
          {/* Pinned Header */}
          <div className="shrink-0 px-4 py-3 bg-[#064E27] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShoppingBasket className="w-4 h-4 text-[#FF6B00] shrink-0" />
              <h2 className="text-sm font-bold truncate">My Market List & Budget Calculator</h2>
            </div>
            <span className="font-mono text-xs text-white/85 tabular-nums shrink-0">
              {marketList.length} item(s)
            </span>
          </div>

          {/* Scrollable Middle: Target Budget & Market List Items */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
            {/* Target Budget Cap Input & Progress */}
            <div className="p-2.5 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#064E27]">
                  Target Budget (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={targetBudget}
                  onChange={(e) => setTargetBudget(e.target.value)}
                  placeholder="e.g. 2000"
                  className="w-24 px-2 py-1 text-xs font-mono text-right tabular-nums bg-white border border-[#064E27]/15 rounded-md"
                />
              </div>
              {parsedTargetBudget > 0 && (
                <div>
                  <div className="h-1.5 w-full bg-[#064E27]/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        overBudgetBy > 0 ? 'bg-[#FF6B00]' : 'bg-[#009A3E]'
                      }`}
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums mt-1 text-[#064E27]/75">
                    {overBudgetBy > 0
                      ? `Over target by ${formatBDT(overBudgetBy)}`
                      : `${formatBDT(parsedTargetBudget - groceriesSubtotal)} remaining under target`}
                  </p>
                </div>
              )}
            </div>

            {/* Active Market List Items */}
            {marketList.length === 0 ? (
              <div className="py-7 text-center space-y-1.5 border border-dashed border-[#064E27]/15 rounded-lg px-4">
                <p className="text-sm font-semibold text-[#064E27]">Your Market List is empty</p>
                <p className="text-xs text-[#064E27]/65">
                  Select fresh items from the catalog, add a custom product, or load a saved weekly list.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {marketList.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#064E27] truncate">
                          {item.name}
                          {item.nameBn ? (
                            <span className="font-bn font-normal text-[#009A3E]"> · {item.nameBn}</span>
                          ) : null}
                        </p>
                        <p className="text-[11px] text-[#064E27]/60 font-mono tabular-nums">
                          {formatBDT(item.unitEstimatedPrice)} / {item.unit}
                          {item.isCustom ? ' · Custom' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeListItem(item.id)}
                        className="p-1 text-red-700 hover:bg-red-50 rounded cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-[#064E27]/15 rounded bg-white">
                        <button
                          type="button"
                          onClick={() => updateListItemQty(item.id, -1)}
                          className="w-7 h-7 inline-flex items-center justify-center hover:bg-[#F4FAF2] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 font-mono text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateListItemQty(item.id, 1)}
                          className="w-7 h-7 inline-flex items-center justify-center hover:bg-[#F4FAF2] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="font-mono text-xs font-bold text-[#064E27] tabular-nums">
                        {formatBDT(item.unitEstimatedPrice * item.quantity)}
                      </span>
                    </div>

                    <select
                      value={item.qualityPreference}
                      onChange={(e) =>
                        updateListItemField(
                          item.id,
                          'qualityPreference',
                          e.target.value as QualityPreference
                        )
                      }
                      className="w-full px-2 py-1 text-[11px] bg-white border border-[#064E27]/12 rounded"
                    >
                      {QUALITY_PREFERENCES.map((qp) => (
                        <option key={qp} value={qp}>{qp}</option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={item.customNote}
                      onChange={(e) => updateListItemField(item.id, 'customNote', e.target.value)}
                      placeholder="Specific note (e.g. curry cut, ripe, deshi)..."
                      className="w-full px-2 py-1 text-[11px] bg-white border border-[#064E27]/12 rounded"
                    />
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-[#064E27]/65 leading-relaxed">
              Prices are today’s market estimates. Final bill is calculated strictly from original market receipts, and unused advance is refunded.
            </p>
          </div>

          {/* Pinned Checkout Footer (Always Visible Without Page Scroll) */}
          <div className="shrink-0 px-4 py-3 border-t border-[#064E27]/12 bg-white space-y-2.5">
            <div className="space-y-2">
              <select
                aria-label="Bazar Service Package"
                value={selectedService}
                onChange={(e) => setSelectedService(e.target.value as ServiceType)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#064E27]/15 rounded-lg"
              >
                {servicePackages.map((pkg) => (
                  <option key={pkg.id} value={pkg.code}>
                    {pkg.nameEn} (Service {formatBDT(pkg.serviceFee)} + Delivery {formatBDT(pkg.deliveryFee)})
                  </option>
                ))}
              </select>

              <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F4FAF2] border border-[#064E27]/12 text-xs cursor-pointer">
                <span className="inline-flex items-center gap-2 font-medium text-[#064E27]">
                  <input
                    type="checkbox"
                    checked={paymentPreference === 'CASH_ON_DELIVERY'}
                    onChange={(e) =>
                      setPaymentPreference(e.target.checked ? 'CASH_ON_DELIVERY' : 'ADVANCE')
                    }
                    className="accent-[#FF6B00]"
                  />
                  Cash on Delivery (COD)
                </span>
                <span className="font-mono font-bold text-[#FF6B00] tabular-nums">
                  +{formatBDT(COD_EXTRA_FEE)}
                </span>
              </label>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-[#064E27]/80">
                <span>Groceries + Service &amp; Delivery</span>
                <span className="font-mono font-medium tabular-nums">
                  {formatBDT(groceriesSubtotal)} + {marketList.length > 0 ? formatBDT(serviceFee + deliveryFee) : '৳0'}
                </span>
              </div>
              {codFee > 0 && marketList.length > 0 && (
                <div className="flex justify-between text-[#FF6B00] font-medium">
                  <span>Cash on Delivery Charge</span>
                  <span className="font-mono tabular-nums">+{formatBDT(codFee)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-[#064E27]/12 text-sm font-bold text-[#064E27]">
                <span>Estimated Total</span>
                <span className="font-mono text-base text-[#009A3E] tabular-nums">
                  {formatBDT(grandEstimatedTotal)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={marketList.length === 0}
              onClick={() =>
                onProceedToOrder(
                  marketList,
                  selectedService,
                  Math.max(200, Math.round(groceriesSubtotal)),
                  paymentPreference
                )
              }
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-45 rounded-lg transition-colors min-h-[42px] cursor-pointer"
            >
              Proceed to Place Order
              <ArrowRight className="w-4 h-4" />
            </button>

            {marketList.length > 0 && (
              <div className="flex items-center justify-between text-xs pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTool('saved')}
                  className="font-medium text-[#009A3E] hover:underline cursor-pointer"
                >
                  Save list for next week
                </button>
                <button
                  type="button"
                  onClick={() => onMarketListChange([])}
                  className="font-medium text-red-700 hover:underline cursor-pointer"
                >
                  Clear list
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile & Tablet Fixed Bottom Checkout Bar */}
      {marketList.length > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#064E27]/15 px-4 py-3 shadow-lg">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#064E27]/70">
                {marketList.length} item(s) · Est. Total
              </p>
              <p className="font-mono text-base font-bold text-[#009A3E] tabular-nums">
                {formatBDT(grandEstimatedTotal)}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onProceedToOrder(
                  marketList,
                  selectedService,
                  Math.max(200, Math.round(groceriesSubtotal)),
                  paymentPreference
                )
              }
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg transition-colors min-h-[44px] shrink-0 cursor-pointer"
            >
              Proceed to Place Order
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Phase 4 Price History Chart Modal */}
      <PriceHistoryModal
        product={historyProduct}
        onClose={() => setHistoryProduct(null)}
        onAddProduct={(p) => handleAddProductToList(p)}
      />
    </div>
  );
}
