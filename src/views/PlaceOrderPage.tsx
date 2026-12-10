import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, Trash2, ArrowRight, AlertCircle, ShoppingBasket } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { buildWhatsAppUrl } from '../lib/assets';
import {
  COD_EXTRA_FEE,
  EVENING_SLOTS,
  GROCERY_CATEGORIES,
  GROCERY_UNITS,
  createOrderSchema,
  formatBDT,
  mapCatalogUnitToOrderItem,
  type CustomerPreferences,
  type EveningSlot,
  type GroceryCategory,
  type GroceryUnit,
  type MarketListItem,
  type Order,
  type PaymentPreference,
  type ServiceArea,
  type ServicePackage,
  type ServiceType,
  type SubstitutionPermission,
} from '../shared/types';

interface PlaceOrderPageProps {
  servicePackages: ServicePackage[];
  serviceAreas: ServiceArea[];
  initialServiceType: ServiceType;
  prefilledMarketList?: MarketListItem[];
  prefilledBudget?: number | null;
  initialPaymentPreference?: PaymentPreference;
  savedPreferences?: CustomerPreferences | null;
  savedCustomerName?: string;
  savedCustomerPhone?: string;
  onBrowseCatalog?: () => void;
  onOrderSubmitted?: (order: Order, customerToken: string, portalToken?: string) => void;
  onOrderCreated: (order: Order, customerToken: string, portalToken?: string) => void;
}

interface DraftItem {
  key: string;
  name: string;
  category: GroceryCategory;
  quantity: string;
  unit: GroceryUnit;
  preference: string;
  estimatedPrice: number;
}

function getDefaultDeliveryDate(): string {
  const now = new Date();
  if (now.getHours() >= 14) {
    now.setDate(now.getDate() + 1);
  }
  return now.toISOString().slice(0, 10);
}

function makeEmptyItem(): DraftItem {
  return {
    key: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    category: 'Vegetables',
    quantity: '1',
    unit: 'kg',
    preference: '',
    estimatedPrice: 0,
  };
}

function buildInitialItems(marketList?: MarketListItem[]): DraftItem[] {
  if (!marketList || marketList.length === 0) {
    return [makeEmptyItem()];
  }
  return marketList.map((m, idx) => {
    const mapped = mapCatalogUnitToOrderItem(m.unit, m.quantity);
    const prefParts = [m.qualityPreference, m.customNote?.trim()].filter(Boolean);
    return {
      key: `catalog-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: m.nameBn && !m.name.includes(m.nameBn) ? `${m.name} (${m.nameBn})` : m.name,
      category: m.category,
      quantity: String(mapped.quantity),
      unit: mapped.unit,
      preference: prefParts.join(' · '),
      estimatedPrice: Math.max(0, Math.round(m.unitEstimatedPrice * m.quantity)),
    };
  });
}

function composeSavedPreferencesNote(prefs?: CustomerPreferences | null): string {
  if (!prefs) return '';
  const parts: string[] = [];
  if (prefs.defaultQuality) parts.push(`Quality: ${prefs.defaultQuality}`);
  if (prefs.fishCuttingStyle) parts.push(`Fish: ${prefs.fishCuttingStyle}`);
  if (prefs.meatPreference) parts.push(`Meat: ${prefs.meatPreference}`);
  if (prefs.vegetablePreference) parts.push(`Veg: ${prefs.vegetablePreference}`);
  if (prefs.packagingNote) parts.push(`Pack: ${prefs.packagingNote}`);
  return parts.join(' | ');
}

export function PlaceOrderPage({
  servicePackages,
  serviceAreas,
  initialServiceType,
  prefilledMarketList,
  prefilledBudget,
  initialPaymentPreference = 'ADVANCE',
  savedPreferences,
  savedCustomerName,
  savedCustomerPhone,
  onBrowseCatalog,
  onOrderSubmitted,
  onOrderCreated,
}: PlaceOrderPageProps) {
  const [serviceType, setServiceType] = useState<ServiceType>(initialServiceType);
  const [customerName, setCustomerName] = useState(savedCustomerName || '');
  const [phone, setPhone] = useState(savedCustomerPhone || '');
  const [sameWhatsapp, setSameWhatsapp] = useState(true);
  const [whatsapp, setWhatsapp] = useState('');

  const [selectedAreaId, setSelectedAreaId] = useState(serviceAreas[0]?.id || '');
  const [block, setBlock] = useState(
    savedPreferences?.defaultAddress?.block || serviceAreas[0]?.block || 'Block A'
  );
  const [road, setRoad] = useState(savedPreferences?.defaultAddress?.road || '');
  const [building, setBuilding] = useState(savedPreferences?.defaultAddress?.building || '');
  const [floor, setFloor] = useState(savedPreferences?.defaultAddress?.floor || '');
  const [fullAddress, setFullAddress] = useState(
    savedPreferences?.defaultAddress?.fullAddress || ''
  );

  const [items, setItems] = useState<DraftItem[]>(() => buildInitialItems(prefilledMarketList));
  const [preferences, setPreferences] = useState(() =>
    composeSavedPreferencesNote(savedPreferences)
  );
  const [deliveryDate, setDeliveryDate] = useState(getDefaultDeliveryDate());
  const [eveningSlot, setEveningSlot] = useState<EveningSlot>(
    savedPreferences?.defaultEveningSlot || EVENING_SLOTS[0]
  );
  const [estimatedBudget, setEstimatedBudget] = useState(() =>
    prefilledBudget && prefilledBudget >= 200 ? String(Math.round(prefilledBudget)) : '1500'
  );
  const [substitutionPermission, setSubstitutionPermission] = useState<SubstitutionPermission>(
    savedPreferences?.defaultSubstitutionRule || 'CALL_BEFORE_SUBSTITUTION'
  );
  const [paymentPreference, setPaymentPreference] = useState<PaymentPreference>(
    initialPaymentPreference
  );
  const [additionalNotes, setAdditionalNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    order: Order;
    token: string;
    portalToken?: string;
  } | null>(null);

  useEffect(() => {
    if (!savedPreferences) return;
    if (!customerName && savedCustomerName) setCustomerName(savedCustomerName);
    if (!phone && savedCustomerPhone) setPhone(savedCustomerPhone);
    const addr = savedPreferences.defaultAddress;
    if (addr) {
      if (!road && addr.road) setRoad(addr.road);
      if (!building && addr.building) setBuilding(addr.building);
      if (!floor && addr.floor) setFloor(addr.floor);
      if (!fullAddress && addr.fullAddress) setFullAddress(addr.fullAddress);
      if (addr.block) {
        setBlock(addr.block);
        const matched = serviceAreas.find(
          (a) => a.block.toLowerCase() === addr.block.toLowerCase()
        );
        if (matched) setSelectedAreaId(matched.id);
      }
    }
    if (!preferences) {
      const note = composeSavedPreferencesNote(savedPreferences);
      if (note) setPreferences(note);
    }
  }, [savedPreferences, savedCustomerName, savedCustomerPhone]);

  const selectedPackage = useMemo(
    () => servicePackages.find((p) => p.code === serviceType) || servicePackages[0],
    [servicePackages, serviceType]
  );

  const selectedArea = useMemo(
    () => serviceAreas.find((a) => a.id === selectedAreaId) || serviceAreas[0],
    [serviceAreas, selectedAreaId]
  );

  const serviceFee = selectedPackage?.serviceFee ?? 60;
  const deliveryFee =
    selectedArea && typeof selectedArea.deliveryFeeOverride === 'number'
      ? selectedArea.deliveryFeeOverride
      : selectedPackage?.deliveryFee ?? 40;
  const codFee = paymentPreference === 'CASH_ON_DELIVERY' ? COD_EXTRA_FEE : 0;

  const parsedBudget = Number(estimatedBudget) || 0;
  const indicativeTotal = parsedBudget + serviceFee + deliveryFee + codFee;

  const handleAreaChange = (areaId: string) => {
    setSelectedAreaId(areaId);
    const area = serviceAreas.find((a) => a.id === areaId);
    if (area) {
      setBlock(area.block);
    }
  };

  const updateItem = (key: string, field: keyof DraftItem, value: string) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, [field]: value } : it)));
  };

  const addItem = () => {
    setItems((prev) => [...prev, makeEmptyItem()]);
  };

  const removeItem = (key: string) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((it) => it.key !== key)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const effectiveWhatsapp = sameWhatsapp ? phone : whatsapp;
    const areaLabel = selectedArea ? `${selectedArea.name} — ${selectedArea.block}` : 'South Banasree';

    const payload = {
      serviceType,
      customerName,
      phone,
      whatsapp: effectiveWhatsapp,
      address: {
        area: areaLabel,
        block,
        road,
        building,
        floor,
        fullAddress:
          fullAddress.trim() ||
          `${building}, Floor ${floor}, Road ${road}, ${block}, South Banasree, Dhaka`,
      },
      items: items.map((i) => ({
        name: i.name,
        category: i.category,
        quantity: Number(i.quantity),
        unit: i.unit,
        preference: i.preference,
        estimatedPrice: i.estimatedPrice || 0,
      })),
      preferences,
      deliveryDate,
      eveningSlot,
      estimatedBudget: Number(estimatedBudget),
      substitutionPermission,
      paymentPreference,
      additionalNotes,
    };

    const validated = createOrderSchema.safeParse(payload);
    if (!validated.success) {
      const firstIssue = validated.error.issues[0];
      setError(firstIssue?.message || 'Please review all required fields in the order form.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        order: Order;
        customerToken: string;
        portalToken?: string;
      }>('/api/orders', {
        method: 'POST',
        body: validated.data,
      });
      setCreatedResult({
        order: res.order,
        token: res.customerToken,
        portalToken: res.portalToken,
      });
      onOrderSubmitted?.(res.order, res.customerToken, res.portalToken);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to submit your order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdResult) {
    const { order, token, portalToken } = createdResult;
    const whatsappText = `Assalamu Alaikum BazarBondhu! I just submitted Order ${order.orderCode} (${order.items.length} items) for ${order.deliveryDate} (${order.eveningSlot}).`;
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white border border-[#064E27]/15 rounded-xl p-6 sm:p-10">
          <div className="flex items-center gap-3 text-[#009A3E]">
            <CheckCircle2 className="w-7 h-7 shrink-0" />
            <div>
              <p className="text-xs font-medium text-[#009A3E]">Order Submitted · Pending Review</p>
              <h1 className="text-2xl font-bold text-[#064E27]">
                Thank you, {order.customerName}!
              </h1>
            </div>
          </div>

          <p className="font-bn text-base text-[#064E27]/80 mt-4">
            আপনার বাজারের তালিকা আমরা পেয়েছি। আমাদের টিম বাজারদর যাচাই করে সম্ভাব্য বিল পাঠাবে।
          </p>

          <div className="mt-6 bg-[#F4FAF2] border border-[#064E27]/10 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-[#064E27]/60">Order ID (Save this)</p>
              <p className="font-mono text-lg font-bold text-[#064E27] mt-0.5 tabular-nums">
                {order.orderCode}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#064E27]/60">Registered Phone</p>
              <p className="font-mono text-base font-semibold text-[#064E27] mt-0.5 tabular-nums">
                {order.phone}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#064E27]/60">Delivery Slot</p>
              <p className="text-sm font-semibold text-[#064E27] mt-1">
                {order.deliveryDate} · {order.eveningSlot}
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-2 text-sm text-[#064E27]/80">
            <p className="font-semibold text-[#064E27]">What happens next:</p>
            <p>1. Our South Banasree team reviews your {order.items.length} item(s) and calculates current market estimates.</p>
            <p>2. You review and approve the estimate on your Order Tracking page before sending advance payment.</p>
            <p>3. Once advance payment is verified, we shop fresh and deliver to your door with market receipts.</p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOrderCreated(order, token, portalToken)}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg transition-colors whitespace-nowrap min-h-[44px] cursor-pointer"
            >
              Open Live Order Tracker
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href={buildWhatsAppUrl(whatsappText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center px-5 py-3 text-sm font-semibold text-[#064E27] bg-[#F4FAF2] hover:bg-[#064E27]/5 border border-[#064E27]/15 rounded-lg transition-colors whitespace-nowrap min-h-[44px]"
            >
              Notify Team on WhatsApp
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="max-w-3xl mb-8">
        <p className="text-sm font-medium text-[#009A3E]">Submit Your Personal Shopping List</p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#064E27] mt-1">
          Place a BazarBondhu Order
        </h1>
        <p className="text-sm text-[#064E27]/75 mt-2 leading-relaxed">
          List the groceries you want us to buy fresh from local markets. No payment is required
          now—we will send an itemized estimate for your approval first.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Service Type */}
          <section className="bg-white border border-[#064E27]/10 rounded-xl p-6">
            <h2 className="text-base font-bold text-[#064E27]">01. Select Bazar Service Type</h2>
            <p className="text-xs text-[#064E27]/65 mt-1">
              Fee rates are fixed and shown transparently before you approve your order.
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {servicePackages.map((pkg) => {
                const active = serviceType === pkg.code;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setServiceType(pkg.code)}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#009A3E] bg-[#009A3E]/5'
                        : 'border-[#064E27]/12 hover:border-[#064E27]/30 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#064E27]">{pkg.nameEn}</span>
                      <span className="font-mono text-xs font-semibold text-[#009A3E] tabular-nums">
                        {formatBDT(pkg.serviceFee + pkg.deliveryFee)} fees
                      </span>
                    </div>
                    <p className="font-bn text-xs text-[#064E27]/70 mt-0.5">{pkg.nameBn}</p>
                    <p className="text-xs text-[#064E27]/65 mt-1.5">{pkg.tagline}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 2: Dynamic Grocery List */}
          <section className="bg-white border border-[#064E27]/10 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#064E27]">
                  02. Your Grocery List ({items.length} {items.length === 1 ? 'item' : 'items'})
                </h2>
                <p className="text-xs text-[#064E27]/65 mt-1">
                  Add exact product names in English or Bengali along with quantity, unit, and quality preference.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onBrowseCatalog && (
                  <button
                    type="button"
                    onClick={onBrowseCatalog}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#064E27] bg-white hover:bg-[#F4FAF2] border border-[#064E27]/15 rounded-lg transition-colors whitespace-nowrap min-h-[38px] cursor-pointer"
                  >
                    <ShoppingBasket className="w-4 h-4 text-[#009A3E]" />
                    Pick from Market Catalog
                  </button>
                )}
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#009A3E] bg-[#F4FAF2] hover:bg-[#009A3E] hover:text-white border border-[#009A3E]/25 rounded-lg transition-colors whitespace-nowrap min-h-[38px] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Grocery Item
                </button>
              </div>
            </div>

            {prefilledMarketList && prefilledMarketList.length > 0 && (
              <div className="mt-4 p-3.5 rounded-lg bg-[#009A3E]/8 border border-[#009A3E]/20 text-xs text-[#064E27] flex items-center justify-between gap-3">
                <span>
                  Loaded <strong>{prefilledMarketList.length} item(s)</strong> and estimated budget
                  from your Smart Market List. You can edit any quantity or preference below before
                  submitting.
                </span>
              </div>
            )}

            <div className="mt-5 space-y-4">
              {items.map((item, idx) => (
                <div
                  key={item.key}
                  className="p-4 rounded-xl bg-[#F4FAF2] border border-[#064E27]/10 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#064E27]/60">
                      Item #{idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.key)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-900 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Product Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={item.name}
                        onChange={(e) => updateItem(item.key, 'name', e.target.value)}
                        placeholder="e.g. Deshi Onion / দেশি পেঁয়াজ, Rui Fish"
                        className="w-full px-3 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Category *
                      </label>
                      <select
                        value={item.category}
                        onChange={(e) => updateItem(item.key, 'category', e.target.value)}
                        className="w-full px-3 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                      >
                        {GROCERY_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Qty *
                      </label>
                      <input
                        type="number"
                        required
                        min="0.1"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => updateItem(item.key, 'quantity', e.target.value)}
                        className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Unit *
                      </label>
                      <select
                        value={item.unit}
                        onChange={(e) => updateItem(item.key, 'unit', e.target.value)}
                        className="w-full px-3 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                      >
                        {GROCERY_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                      Item Preference / Cutting Instruction (Optional)
                    </label>
                    <input
                      type="text"
                      value={item.preference}
                      onChange={(e) => updateItem(item.key, 'preference', e.target.value)}
                      placeholder="e.g. Medium size, firm & fresh, cleaned and cut into curry pieces"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                    />
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addItem}
              className="mt-4 w-full py-2.5 text-sm font-semibold text-[#009A3E] border border-dashed border-[#009A3E]/40 rounded-lg hover:bg-[#009A3E]/5 transition-colors cursor-pointer"
            >
              + Add Another Grocery Item
            </button>
          </section>

          {/* Section 3: Customer & Delivery Details */}
          <section className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#064E27]">03. Customer & South Banasree Address</h2>
              <p className="text-xs text-[#064E27]/65 mt-1">
                Your phone number is also used to securely verify and track your order.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Customer Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Farhana Rahman"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Phone Number (Bangladesh) *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#064E27]/80">
                    WhatsApp Number *
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#009A3E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sameWhatsapp}
                      onChange={(e) => setSameWhatsapp(e.target.checked)}
                      className="accent-[#009A3E]"
                    />
                    Same as phone
                  </label>
                </div>
                <input
                  type="tel"
                  required
                  disabled={sameWhatsapp}
                  value={sameWhatsapp ? phone : whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E] disabled:bg-[#F4FAF2] disabled:text-[#064E27]/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-[#064E27]/10">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Service Area (South Banasree) *
                </label>
                <select
                  value={selectedAreaId}
                  onChange={(e) => handleAreaChange(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                >
                  {serviceAreas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name} — {area.block}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Block / Sector *
                </label>
                <input
                  type="text"
                  required
                  value={block}
                  onChange={(e) => setBlock(e.target.value)}
                  placeholder="Block E"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Road Number / Name *
                </label>
                <input
                  type="text"
                  required
                  value={road}
                  onChange={(e) => setRoad(e.target.value)}
                  placeholder="Road 10"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  House / Building Name *
                </label>
                <input
                  type="text"
                  required
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                  placeholder="House 24, Green View"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Floor & Apartment *
                </label>
                <input
                  type="text"
                  required
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                  placeholder="4th Floor, Flat 4B"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Full Delivery Address & Landmark *
                </label>
                <textarea
                  rows={2}
                  required
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  placeholder="Full address with nearby landmark (e.g. Opposite Baitul Aman Mosque, South Banasree)"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
            </div>
          </section>

          {/* Section 4: Schedule, Budget & Preferences */}
          <section className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-5">
            <h2 className="text-base font-bold text-[#064E27]">
              04. Evening Delivery, Budget & Substitution Rules
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Delivery Date *
                </label>
                <input
                  type="date"
                  required
                  min={new Date().toISOString().slice(0, 10)}
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Evening Delivery Slot *
                </label>
                <select
                  value={eveningSlot}
                  onChange={(e) => setEveningSlot(e.target.value as EveningSlot)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                >
                  {EVENING_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Estimated Grocery Budget (BDT) *
                </label>
                <input
                  type="number"
                  required
                  min={200}
                  max={200000}
                  value={estimatedBudget}
                  onChange={(e) => setEstimatedBudget(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#064E27]/80 mb-2">
                Payment Method Preference (পেমেন্ট পদ্ধতি) *
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    paymentPreference === 'ADVANCE'
                      ? 'border-[#009A3E] bg-[#009A3E]/5'
                      : 'border-[#064E27]/12 bg-white hover:border-[#064E27]/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="paymentPreference"
                        value="ADVANCE"
                        checked={paymentPreference === 'ADVANCE'}
                        onChange={() => setPaymentPreference('ADVANCE')}
                        className="accent-[#009A3E]"
                      />
                      <span className="text-sm font-semibold text-[#064E27]">
                        Advance Payment (bKash / Nagad / Bank)
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#009A3E]">+৳0</span>
                  </div>
                  <p className="text-xs text-[#064E27]/65 mt-1 pl-5">
                    Pay after approving estimate. Zero extra charge & instant unused balance refund.
                  </p>
                </label>

                <label
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    paymentPreference === 'CASH_ON_DELIVERY'
                      ? 'border-[#FF6B00] bg-[#FF6B00]/8'
                      : 'border-[#064E27]/12 bg-white hover:border-[#064E27]/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="paymentPreference"
                        value="CASH_ON_DELIVERY"
                        checked={paymentPreference === 'CASH_ON_DELIVERY'}
                        onChange={() => setPaymentPreference('CASH_ON_DELIVERY')}
                        className="accent-[#FF6B00]"
                      />
                      <span className="text-sm font-semibold text-[#064E27]">
                        Cash on Delivery (ক্যাশ অন ডেলিভারি)
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#FF6B00]">
                      +{formatBDT(COD_EXTRA_FEE)}
                    </span>
                  </div>
                  <p className="text-xs text-[#064E27]/65 mt-1 pl-5 font-bn">
                    ডেলিভারির সময় নগদ পরিশোধ করলে অতিরিক্ত {formatBDT(COD_EXTRA_FEE)} চার্জ প্রযোজ্য।
                  </p>
                </label>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#064E27]/80 mb-2">
                If an item is unavailable at the market, what should our shopper do? *
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    value: 'CALL_BEFORE_SUBSTITUTION' as SubstitutionPermission,
                    title: 'Ask Me First',
                    desc: 'Propose an alternative for my approval before buying.',
                  },
                  {
                    value: 'NO_SUBSTITUTION' as SubstitutionPermission,
                    title: 'No Substitutions',
                    desc: 'Skip unavailable items and refund that unused amount.',
                  },
                  {
                    value: 'ALLOW_SIMILAR' as SubstitutionPermission,
                    title: 'Allow Similar Quality',
                    desc: 'Buy closest fresh equivalent within my approved budget.',
                  },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      substitutionPermission === opt.value
                        ? 'border-[#009A3E] bg-[#009A3E]/5'
                        : 'border-[#064E27]/12 bg-white hover:border-[#064E27]/25'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="substitutionPermission"
                        value={opt.value}
                        checked={substitutionPermission === opt.value}
                        onChange={() => setSubstitutionPermission(opt.value)}
                        className="accent-[#009A3E]"
                      />
                      <span className="text-sm font-semibold text-[#064E27]">{opt.title}</span>
                    </div>
                    <p className="text-xs text-[#064E27]/65 mt-1 pl-5">{opt.desc}</p>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Shopping Preferences & Special Instructions
                </label>
                <textarea
                  rows={3}
                  value={preferences}
                  onChange={(e) => setPreferences(e.target.value)}
                  placeholder="e.g. Prefer deshi vegetables over hybrid, pack fish and vegetables separately"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Additional Delivery Notes
                </label>
                <textarea
                  rows={3}
                  value={additionalNotes}
                  onChange={(e) => setAdditionalNotes(e.target.value)}
                  placeholder="e.g. Call 10 minutes before reaching gate, leave with security if busy"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Order Summary Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white border border-[#064E27]/15 rounded-xl p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-[#009A3E]">Transparent Order Summary</p>
            <h3 className="text-lg font-bold text-[#064E27] mt-0.5">
              {selectedPackage?.nameEn || 'Personal Bazar'}
            </h3>
            <p className="text-xs text-[#064E27]/65 mt-0.5">
              {items.filter((i) => i.name.trim()).length} named item(s) · {deliveryDate}
            </p>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-[#064E27]/10 text-sm">
            <div className="flex justify-between text-[#064E27]/80">
              <span>Your target grocery budget</span>
              <span className="font-mono font-medium tabular-nums">{formatBDT(parsedBudget)}</span>
            </div>
            <div className="flex justify-between text-[#064E27]/80">
              <span>Personal shopping fee</span>
              <span className="font-mono font-medium tabular-nums">{formatBDT(serviceFee)}</span>
            </div>
            <div className="flex justify-between text-[#064E27]/80">
              <span>South Banasree delivery</span>
              <span className="font-mono font-medium tabular-nums">{formatBDT(deliveryFee)}</span>
            </div>
            {codFee > 0 && (
              <div className="flex justify-between text-[#FF6B00] font-medium">
                <span>Cash on Delivery charge</span>
                <span className="font-mono tabular-nums">+{formatBDT(codFee)}</span>
              </div>
            )}
            <div className="flex justify-between pt-3 border-t border-[#064E27]/10 font-bold text-[#064E27]">
              <span>Indicative Total</span>
              <span className="font-mono text-base tabular-nums">{formatBDT(indicativeTotal)}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10 text-xs text-[#064E27]/80 space-y-1.5 leading-relaxed">
            <p className="font-semibold text-[#064E27]">No payment taken on this step.</p>
            <p>
              {paymentPreference === 'CASH_ON_DELIVERY'
                ? `You selected Cash on Delivery (+${formatBDT(COD_EXTRA_FEE)} extra charge). Our team will confirm your order and share your POS receipt on WhatsApp.`
                : 'Our team will review your list and send an official market estimate. Shopping begins only after you approve the estimate and complete advance payment.'}
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg transition-colors min-h-[46px] cursor-pointer"
          >
            {submitting ? 'Submitting Your Bazar List...' : 'Submit Order for Review'}
          </button>
        </aside>
      </form>
    </div>
  );
}
