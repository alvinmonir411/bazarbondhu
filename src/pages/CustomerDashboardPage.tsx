import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CalendarClock,
  Camera,
  CheckCircle2,
  FileText,
  KeyRound,
  LogOut,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShoppingBasket,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PhotoApprovalImage } from '../components/PhotoApprovalImage';
import { PosThermalReceiptModal } from '../components/PosThermalReceiptModal';
import { ReceiptViewerModal } from '../components/ReceiptViewer';
import { apiRequest, ApiError } from '../lib/api';
import { buildWhatsAppUrl } from '../lib/assets';
import {
  COD_EXTRA_FEE,
  DAYS_OF_WEEK,
  DEFAULT_CUSTOMER_PREFERENCES,
  EVENING_SLOTS,
  ORDER_STATUS_META,
  QUALITY_PREFERENCES,
  RECURRING_FREQUENCIES,
  formatBDT,
  type CatalogProduct,
  type CustomerPreferences,
  type DayOfWeek,
  type EveningSlot,
  type MarketListItem,
  type Order,
  type OrderPhotoApproval,
  type QualityPreference,
  type RecurringFrequency,
  type RecurringOrderPlan,
  type SavedMarketList,
  type ServiceArea,
  type ServicePackage,
  type ServiceType,
  type ShoppingReceipt,
  type SmartSuggestionItem,
  type SubstitutionPermission,
} from '../shared/types';

interface DashboardPayload {
  phone: string;
  hasPin: boolean;
  preferences: CustomerPreferences;
  orders: Order[];
  savedLists: SavedMarketList[];
  recurringOrders: RecurringOrderPlan[];
  photoApprovals: Array<{
    orderId: string;
    orderCode: string;
    deliveryDate: string;
    photo: OrderPhotoApproval;
  }>;
  suggestions: SmartSuggestionItem[];
}

interface CustomerDashboardPageProps {
  portalToken: string | null;
  portalPhone: string | null;
  servicePackages: ServicePackage[];
  serviceAreas: ServiceArea[];
  currentMarketList: MarketListItem[];
  onPortalAuth: (token: string | null, phone: string | null, customerName?: string) => void;
  onPreferencesLoaded: (prefs: CustomerPreferences | null, customerName?: string, phone?: string) => void;
  onOpenOrderTracker: (order: Order, customerToken?: string) => void;
  onReorderOrder: (order: Order) => Promise<void> | void;
  onLoadItemsToCatalog: (items: MarketListItem[]) => void;
  onAddSuggestionToList: (product: CatalogProduct) => void;
  onGoToCatalog: () => void;
}

type DashboardTab = 'orders' | 'photos' | 'preferences' | 'recurring' | 'suggestions';

const FREQ_LABELS: Record<RecurringFrequency, string> = {
  WEEKLY: 'Every Week',
  BIWEEKLY: 'Every 2 Weeks',
  TWICE_WEEKLY: 'Twice a Week',
};

export function CustomerDashboardPage({
  portalToken,
  portalPhone,
  servicePackages,
  serviceAreas,
  currentMarketList,
  onPortalAuth,
  onPreferencesLoaded,
  onOpenOrderTracker,
  onReorderOrder,
  onLoadItemsToCatalog,
  onAddSuggestionToList,
  onGoToCatalog,
}: CustomerDashboardPageProps) {
  const [authMode, setAuthMode] = useState<'order' | 'pin'>('order');
  const [orderCodeInput, setOrderCodeInput] = useState('');
  const [phoneInput, setPhoneInput] = useState(portalPhone || '');
  const [pinInput, setPinInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('orders');

  // Modals
  const [posOrder, setPosOrder] = useState<Order | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<ShoppingReceipt | null>(null);

  // Quick PIN setup
  const [newPin, setNewPin] = useState('');

  // Photo approval customer notes
  const [photoNotes, setPhotoNotes] = useState<Record<string, string>>({});

  // Preferences form state
  const [prefsForm, setPrefsForm] = useState<CustomerPreferences>(DEFAULT_CUSTOMER_PREFERENCES);

  // Recurring order creator state
  const [showRecurringForm, setShowRecurringForm] = useState(false);
  const [recTitle, setRecTitle] = useState('Weekly Family Fresh Bazar');
  const [recServiceType, setRecServiceType] = useState<ServiceType>('FAMILY_FULL');
  const [recFrequency, setRecFrequency] = useState<RecurringFrequency>('WEEKLY');
  const [recDay, setRecDay] = useState<DayOfWeek>('Friday');
  const [recSlot, setRecSlot] = useState<EveningSlot>(EVENING_SLOTS[0]);
  const [recSource, setRecSource] = useState<string>('current');

  const loadDashboard = useCallback(async () => {
    if (!portalToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardPayload>('/api/customer/dashboard', {
        token: portalToken,
      });
      setData(res);
      const mergedPrefs: CustomerPreferences = {
        ...DEFAULT_CUSTOMER_PREFERENCES,
        ...res.preferences,
        defaultAddress: {
          area: res.preferences.defaultAddress?.area || 'South Banasree',
          block: res.preferences.defaultAddress?.block || serviceAreas[0]?.block || 'Block A',
          road: res.preferences.defaultAddress?.road || '',
          building: res.preferences.defaultAddress?.building || '',
          floor: res.preferences.defaultAddress?.floor || '',
          fullAddress: res.preferences.defaultAddress?.fullAddress || '',
        },
      };
      setPrefsForm(mergedPrefs);
      onPreferencesLoaded(mergedPrefs, mergedPrefs.customerName, res.phone);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onPortalAuth(null, null);
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Unable to load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, [portalToken, serviceAreas, onPortalAuth, onPreferencesLoaded]);

  useEffect(() => {
    if (portalToken) {
      loadDashboard();
    } else {
      setData(null);
    }
  }, [portalToken, loadDashboard]);

  const handleOrderLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        portalToken: string;
        phone: string;
        customerName: string;
      }>('/api/customer/auth/order-login', {
        method: 'POST',
        body: { orderCode: orderCodeInput, phone: phoneInput },
      });
      onPortalAuth(res.portalToken, res.phone, res.customerName);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to verify Order ID and phone.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        portalToken: string;
        phone: string;
        customerName: string;
        created: boolean;
      }>('/api/customer/auth/pin-login', {
        method: 'POST',
        body: { phone: phoneInput, pin: pinInput, customerName: nameInput },
      });
      onPortalAuth(res.portalToken, res.phone, res.customerName);
      if (res.created) {
        setNotice('Personal household profile created! Save your preferences below.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in with PIN.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalToken) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/customer/auth/set-pin', {
        method: 'POST',
        token: portalToken,
        body: { pin: newPin },
      });
      setNewPin('');
      setNotice('Quick PIN saved! Next time you can sign in with just your phone and PIN.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save quick PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalToken) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ preferences: CustomerPreferences }>(
        '/api/customer/preferences',
        {
          method: 'PUT',
          token: portalToken,
          body: prefsForm,
        }
      );
      setPrefsForm(res.preferences);
      onPreferencesLoaded(res.preferences, res.preferences.customerName, data?.phone);
      setNotice(
        'Saved! Your cutting instructions, quality choices & South Banasree address will now auto-fill every new order.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save preferences.');
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoDecision = async (
    orderId: string,
    photoId: string,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    if (!portalToken) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest<{ order: Order }>(`/api/customer/orders/${orderId}/photo-decision`, {
        method: 'POST',
        token: portalToken,
        body: {
          photoId,
          decision,
          customerNote: photoNotes[photoId] || '',
        },
      });
      setNotice(
        decision === 'APPROVED'
          ? 'Market photo approved! Your shopper has been notified.'
          : 'Replacement requested! Your shopper will pick a fresher option.'
      );
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit photo decision.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalToken || !data) return;

    let items: MarketListItem[] = [];
    if (recSource === 'current') {
      items = currentMarketList;
    } else {
      const matchedList = data.savedLists.find((l) => l.id === recSource);
      if (matchedList) items = matchedList.items;
    }

    if (items.length === 0) {
      setError('Add items to your Market List in Catalog (or select a Saved List) first.');
      return;
    }

    const addr = prefsForm.defaultAddress;
    if (!addr?.road?.trim() || !addr?.building?.trim() || !addr?.floor?.trim()) {
      setError(
        'Please complete your South Banasree road, house/building, and floor in the Saved Preferences tab first.'
      );
      setActiveTab('preferences');
      return;
    }

    const subtotal = Math.max(
      200,
      Math.round(items.reduce((s, it) => s + it.unitEstimatedPrice * it.quantity, 0))
    );

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/customer/recurring', {
        method: 'POST',
        token: portalToken,
        body: {
          title: recTitle.trim(),
          serviceType: recServiceType,
          frequency: recFrequency,
          deliveryDayOfWeek: recDay,
          eveningSlot: recSlot,
          estimatedBudget: subtotal,
          items,
          address: {
            area: addr.area || 'South Banasree',
            block: addr.block || 'Block A',
            road: addr.road,
            building: addr.building,
            floor: addr.floor,
            fullAddress:
              addr.fullAddress?.trim() ||
              `${addr.building}, ${addr.floor}, ${addr.road}, ${addr.block}, South Banasree, Dhaka`,
          },
          customerName: prefsForm.customerName.trim() || 'BazarBondhu Household',
          whatsapp: data.phone,
          substitutionPermission: prefsForm.defaultSubstitutionRule,
        },
      });
      setShowRecurringForm(false);
      setNotice(`Recurring schedule "${recTitle}" created!`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save recurring order schedule.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRecurring = async (plan: RecurringOrderPlan) => {
    if (!portalToken) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/customer/recurring/${plan.id}`, {
        method: 'PATCH',
        token: portalToken,
        body: { active: !plan.active },
      });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update schedule.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRecurring = async (planId: string) => {
    if (!portalToken) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/customer/recurring/${planId}`, {
        method: 'DELETE',
        token: portalToken,
      });
      setNotice('Recurring bazar schedule deleted.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete schedule.');
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerRecurringNow = async (plan: RecurringOrderPlan) => {
    if (!portalToken) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: Order; customerToken: string }>(
        `/api/customer/recurring/${plan.id}/trigger`,
        {
          method: 'POST',
          token: portalToken,
        }
      );
      onOpenOrderTracker(res.order, res.customerToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not trigger recurring order.');
    } finally {
      setBusy(false);
    }
  };

  // Sign-in Gate
  if (!portalToken) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="bg-white border border-[#064E27]/15 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-sm font-medium text-[#009A3E]">
              Personal BazarBondhu Account · <span className="font-bn">আমার ড্যাশবোর্ড</span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#064E27] mt-1">
              Customer Dashboard
            </h1>
            <p className="text-sm text-[#064E27]/75 mt-1.5 leading-relaxed">
              View all orders & POS receipts, approve live fresh market photos, save cutting &
              delivery preferences, and automate weekly recurring bazar schedules.
            </p>
          </div>

          <div className="flex p-1 bg-[#F4FAF2] rounded-lg border border-[#064E27]/10">
            <button
              type="button"
              onClick={() => {
                setAuthMode('order');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                authMode === 'order'
                  ? 'bg-[#064E27] text-white'
                  : 'text-[#064E27]/70 hover:text-[#064E27]'
              }`}
            >
              Sign In with Order ID
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('pin');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                authMode === 'pin'
                  ? 'bg-[#064E27] text-white'
                  : 'text-[#064E27]/70 hover:text-[#064E27]'
              }`}
            >
              Sign In / Create with PIN
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {authMode === 'order' ? (
            <form onSubmit={handleOrderLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Any Past or Active Order ID *
                </label>
                <input
                  type="text"
                  required
                  value={orderCodeInput}
                  onChange={(e) => setOrderCodeInput(e.target.value)}
                  placeholder="BB-2026-123456"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Registered Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 px-5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[44px] cursor-pointer"
              >
                {authLoading ? 'Opening Dashboard...' : 'Open My Dashboard'}
              </button>
            </form>
          ) : (
            <form onSubmit={handlePinLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Phone Number (Bangladesh) *
                </label>
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Personal 4–8 Digit PIN *
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  maxLength={16}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Choose or enter your PIN"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Your Name (For new household profiles)
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g. Nusrat Jahan"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 px-5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[44px] cursor-pointer"
              >
                {authLoading ? 'Signing In...' : 'Sign In / Create Household Profile'}
              </button>
              <p className="text-[11px] text-[#064E27]/65 leading-relaxed">
                New customers can create a profile instantly to save preferences and recurring lists.
                If you already placed an order, verify once with your Order ID first.
              </p>
            </form>
          )}
        </div>
      </div>
    );
  }

  const pendingPhotosCount = (data?.photoApprovals || []).filter(
    (p) => p.photo.status === 'PENDING'
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#064E27]/12">
        <div>
          <p className="text-xs font-medium text-[#009A3E]">
            BazarBondhu Customer Portal ·{' '}
            <span className="font-mono">{data?.phone || portalPhone}</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#064E27] mt-1">
            Welcome{prefsForm.customerName ? `, ${prefsForm.customerName}` : ''}
          </h1>
          <p className="text-sm text-[#064E27]/70 mt-0.5">
            Manage your orders, market photo approvals, saved preferences, and recurring bazar plans.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onGoToCatalog}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg min-h-[38px] cursor-pointer"
          >
            <ShoppingBasket className="w-3.5 h-3.5" />
            Shop Catalog
          </button>
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#064E27] bg-white border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] min-h-[38px] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              onPortalAuth(null, null);
              onPreferencesLoaded(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#064E27]/75 hover:text-red-700 border border-[#064E27]/15 rounded-lg min-h-[38px] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Quick PIN Setup Banner if user signed in via Order ID and hasn't set PIN */}
      {data && !data.hasPin && (
        <form
          onSubmit={handleSetPin}
          className="bg-white border border-[#009A3E]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-[#064E27]">
            <KeyRound className="w-4 h-4 text-[#009A3E] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Set a 4–8 digit Quick PIN for faster sign-in</p>
              <p className="text-[#064E27]/70">
                Next time you visit My Dashboard, sign in using your phone + PIN without needing an
                Order ID.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="password"
              required
              minLength={4}
              maxLength={16}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="New PIN"
              className="w-32 px-3 py-2 text-xs font-mono bg-[#F4FAF2] border border-[#064E27]/15 rounded-lg"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
            >
              Save PIN
            </button>
          </div>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-4 rounded-xl bg-[#009A3E]/10 border border-[#009A3E]/25 text-sm text-[#064E27] flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#009A3E]" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-4">
          <p className="text-xs text-[#064E27]/65">Total Bazar Orders</p>
          <p className="font-mono text-2xl font-bold text-[#064E27] mt-1 tabular-nums">
            {data?.orders.length ?? 0}
          </p>
        </div>
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-4">
          <p className="text-xs text-[#064E27]/65">Pending Photo Approvals</p>
          <p
            className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
              pendingPhotosCount > 0 ? 'text-[#FF6B00]' : 'text-[#009A3E]'
            }`}
          >
            {pendingPhotosCount}
          </p>
        </div>
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-4">
          <p className="text-xs text-[#064E27]/65">Recurring Schedules</p>
          <p className="font-mono text-2xl font-bold text-[#064E27] mt-1 tabular-nums">
            {data?.recurringOrders.filter((r) => r.active).length ?? 0}
          </p>
        </div>
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-4">
          <p className="text-xs text-[#064E27]/65">Saved Market Lists</p>
          <p className="font-mono text-2xl font-bold text-[#064E27] mt-1 tabular-nums">
            {data?.savedLists.length ?? 0}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#064E27]/12 rounded-xl w-fit">
        {[
          { id: 'orders' as const, label: `Orders & Receipts (${data?.orders.length ?? 0})` },
          {
            id: 'photos' as const,
            label: `Photo Approvals${pendingPhotosCount > 0 ? ` (${pendingPhotosCount} pending)` : ''}`,
          },
          { id: 'preferences' as const, label: 'Saved Preferences' },
          {
            id: 'recurring' as const,
            label: `Recurring Orders (${data?.recurringOrders.length ?? 0})`,
          },
          { id: 'suggestions' as const, label: 'Smart Picks & Lists' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === t.id
                ? 'bg-[#064E27] text-white'
                : 'text-[#064E27]/70 hover:text-[#064E27] hover:bg-[#F4FAF2]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: ORDERS & RECEIPTS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {!data || data.orders.length === 0 ? (
            <div className="bg-white border border-[#064E27]/10 rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-bold text-[#064E27]">No orders under this phone yet</p>
              <p className="text-sm text-[#064E27]/70">
                Browse today’s live Dhaka market prices and submit your first grocery list.
              </p>
              <button
                type="button"
                onClick={onGoToCatalog}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
              >
                Explore Market Catalog
              </button>
            </div>
          ) : (
            data.orders.map((order) => {
              const isCod = order.paymentPreference === 'CASH_ON_DELIVERY';
              const codFee = order.pricing.codFee ?? (isCod ? COD_EXTRA_FEE : 0);
              return (
                <div
                  key={order.id}
                  className="bg-white border border-[#064E27]/12 rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-bold text-[#064E27] tabular-nums">
                          {order.orderCode}
                        </span>
                        <span className="text-xs font-semibold text-[#009A3E]">
                          · {ORDER_STATUS_META[order.status].labelEn}
                        </span>
                        {isCod && (
                          <span className="text-xs font-semibold text-[#FF6B00]">
                            · Cash on Delivery (+{formatBDT(codFee)})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#064E27]/70 mt-1">
                        {order.items.length} item(s) · Delivery {order.deliveryDate} (
                        {order.eveningSlot}) · {order.address.block}, South Banasree
                      </p>
                    </div>

                    <div className="text-left md:text-right font-mono tabular-nums">
                      <p className="text-xs text-[#064E27]/60">
                        {order.pricing.actualTotal > 0 ? 'Final Actual Total' : 'Estimated Total'}
                      </p>
                      <p className="text-lg font-bold text-[#064E27]">
                        {formatBDT(
                          order.pricing.actualTotal > 0
                            ? order.pricing.actualTotal
                            : order.pricing.estimatedTotal
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#064E27]/10">
                    <button
                      type="button"
                      onClick={() => onOpenOrderTracker(order)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#064E27] hover:bg-[#009A3E] rounded-lg cursor-pointer"
                    >
                      Open Live Tracker
                    </button>
                    <button
                      type="button"
                      onClick={() => setPosOrder(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#064E27] bg-[#F4FAF2] hover:bg-[#009A3E] hover:text-white border border-[#064E27]/15 rounded-lg transition-colors cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      POS Thermal Receipt
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderOrder(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#009A3E] bg-white border border-[#009A3E]/30 hover:bg-[#009A3E]/10 rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      1-Click Reorder
                    </button>
                    {order.receipts.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setPreviewReceipt(r)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#064E27] border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#009A3E]" />
                        {r.marketName}
                      </button>
                    ))}
                    <a
                      href={buildWhatsAppUrl(
                        `Assalamu Alaikum BazarBondhu! Checking update on my order ${order.orderCode}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#009A3E] hover:underline ml-auto"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: PHOTO APPROVALS */}
      {activeTab === 'photos' && (
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#009A3E]" />
            <div>
              <h2 className="text-base font-bold text-[#064E27]">
                Live Market Photo Approvals
              </h2>
              <p className="text-xs text-[#064E27]/65">
                Inspect fresh fish, meat, and produce photographed at the market before purchase is
                finalized.
              </p>
            </div>
          </div>

          {!data || data.photoApprovals.length === 0 ? (
            <p className="text-sm text-[#064E27]/65 py-6">
              No shopper market photos uploaded yet. When your personal shopper sends live photos
              from the bazar, they will appear right here for instant approval.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.photoApprovals.map((entry) => (
                <div
                  key={entry.photo.id}
                  className="border border-[#064E27]/12 rounded-xl overflow-hidden bg-[#F4FAF2]/50 flex flex-col"
                >
                  <div className="aspect-[4/3] bg-white overflow-hidden">
                    <PhotoApprovalImage
                      filename={entry.photo.filename}
                      token={portalToken}
                      alt={entry.photo.itemName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 space-y-2 text-xs flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-[11px] text-[#064E27]/60">
                            {entry.orderCode} · {entry.deliveryDate}
                          </p>
                          <p className="text-sm font-bold text-[#064E27]">
                            {entry.photo.itemName}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-bold text-[11px] shrink-0 ${
                            entry.photo.status === 'APPROVED'
                              ? 'text-[#009A3E]'
                              : entry.photo.status === 'REJECTED'
                                ? 'text-red-700'
                                : 'text-[#FF6B00]'
                          }`}
                        >
                          {entry.photo.status}
                        </span>
                      </div>
                      {(entry.photo.weightLabel || entry.photo.priceNote) && (
                        <p className="font-mono text-[#064E27]/80">
                          {[entry.photo.weightLabel, entry.photo.priceNote]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      {entry.photo.caption && (
                        <p className="text-[#064E27]/75">{entry.photo.caption}</p>
                      )}
                    </div>

                    {entry.photo.status === 'PENDING' ? (
                      <div className="space-y-2 pt-3 border-t border-[#064E27]/10">
                        <input
                          type="text"
                          value={photoNotes[entry.photo.id] || ''}
                          onChange={(e) =>
                            setPhotoNotes((prev) => ({
                              ...prev,
                              [entry.photo.id]: e.target.value,
                            }))
                          }
                          placeholder="Cutting or freshness note (optional)"
                          className="w-full px-2.5 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handlePhotoDecision(entry.orderId, entry.photo.id, 'APPROVED')
                            }
                            className="flex-1 py-2 px-3 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handlePhotoDecision(entry.orderId, entry.photo.id, 'REJECTED')
                            }
                            className="py-2 px-3 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                          >
                            Replace
                          </button>
                        </div>
                      </div>
                    ) : (
                      entry.photo.customerNote && (
                        <p className="p-2 rounded bg-white border border-[#064E27]/10 text-[#064E27]">
                          Your note: {entry.photo.customerNote}
                        </p>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SAVED PREFERENCES */}
      {activeTab === 'preferences' && (
        <form
          onSubmit={handleSavePreferences}
          className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-6"
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-[#009A3E]" />
            <div>
              <h2 className="text-base font-bold text-[#064E27]">
                Saved Household Shopping Preferences
              </h2>
              <p className="text-xs text-[#064E27]/65">
                Saved once and automatically applied to every future order & recurring bazar.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Household / Customer Name
              </label>
              <input
                type="text"
                value={prefsForm.customerName}
                onChange={(e) => setPrefsForm((p) => ({ ...p, customerName: e.target.value }))}
                placeholder="e.g. Farhana Rahman"
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Default Produce Quality
              </label>
              <select
                value={prefsForm.defaultQuality}
                onChange={(e) =>
                  setPrefsForm((p) => ({
                    ...p,
                    defaultQuality: e.target.value as QualityPreference,
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              >
                {QUALITY_PREFERENCES.map((qp) => (
                  <option key={qp} value={qp}>
                    {qp}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Preferred Evening Delivery Slot
              </label>
              <select
                value={prefsForm.defaultEveningSlot}
                onChange={(e) =>
                  setPrefsForm((p) => ({
                    ...p,
                    defaultEveningSlot: e.target.value as EveningSlot,
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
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
                Default Substitution Rule
              </label>
              <select
                value={prefsForm.defaultSubstitutionRule}
                onChange={(e) =>
                  setPrefsForm((p) => ({
                    ...p,
                    defaultSubstitutionRule: e.target.value as SubstitutionPermission,
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              >
                <option value="CALL_BEFORE_SUBSTITUTION">Ask Me First</option>
                <option value="NO_SUBSTITUTION">No Substitutions</option>
                <option value="ALLOW_SIMILAR">Allow Similar Quality</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#064E27]/10">
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Fish Cutting & Cleaning Preference
              </label>
              <input
                type="text"
                value={prefsForm.fishCuttingStyle}
                onChange={(e) => setPrefsForm((p) => ({ ...p, fishCuttingStyle: e.target.value }))}
                placeholder="e.g. Scaled, cleaned, cut into medium curry pieces, keep head whole"
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Meat / Poultry Cutting Preference
              </label>
              <input
                type="text"
                value={prefsForm.meatPreference}
                onChange={(e) =>
                  setPrefsForm((p) => ({ ...p, meatPreference: e.target.value }))
                }
                placeholder="e.g. Less fat beef curry cut, skinless broiler chicken"
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Vegetable & Fruit Preference
              </label>
              <input
                type="text"
                value={prefsForm.vegetablePreference}
                onChange={(e) =>
                  setPrefsForm((p) => ({ ...p, vegetablePreference: e.target.value }))
                }
                placeholder="e.g. Prefer deshi variety over hybrid, tender okra & medium potatoes"
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Packaging & Hygiene Note
              </label>
              <input
                type="text"
                value={prefsForm.packagingNote}
                onChange={(e) => setPrefsForm((p) => ({ ...p, packagingNote: e.target.value }))}
                placeholder="e.g. Pack fish & meat separately from leafy greens"
                className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
          </div>

          {/* Default South Banasree Address */}
          <div className="pt-4 border-t border-[#064E27]/10 space-y-3">
            <h3 className="text-sm font-bold text-[#064E27]">
              Default South Banasree Delivery Address
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Block</label>
                <select
                  value={prefsForm.defaultAddress?.block || 'Block A'}
                  onChange={(e) =>
                    setPrefsForm((p) => ({
                      ...p,
                      defaultAddress: {
                        area: 'South Banasree',
                        road: p.defaultAddress?.road || '',
                        building: p.defaultAddress?.building || '',
                        floor: p.defaultAddress?.floor || '',
                        fullAddress: p.defaultAddress?.fullAddress || '',
                        block: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                >
                  {serviceAreas.map((a) => (
                    <option key={a.id} value={a.block}>
                      {a.block}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Road</label>
                <input
                  type="text"
                  value={prefsForm.defaultAddress?.road || ''}
                  onChange={(e) =>
                    setPrefsForm((p) => ({
                      ...p,
                      defaultAddress: {
                        area: 'South Banasree',
                        block: p.defaultAddress?.block || 'Block A',
                        building: p.defaultAddress?.building || '',
                        floor: p.defaultAddress?.floor || '',
                        fullAddress: p.defaultAddress?.fullAddress || '',
                        road: e.target.value,
                      },
                    }))
                  }
                  placeholder="Road 10"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  House / Building
                </label>
                <input
                  type="text"
                  value={prefsForm.defaultAddress?.building || ''}
                  onChange={(e) =>
                    setPrefsForm((p) => ({
                      ...p,
                      defaultAddress: {
                        area: 'South Banasree',
                        block: p.defaultAddress?.block || 'Block A',
                        road: p.defaultAddress?.road || '',
                        floor: p.defaultAddress?.floor || '',
                        fullAddress: p.defaultAddress?.fullAddress || '',
                        building: e.target.value,
                      },
                    }))
                  }
                  placeholder="House 24, Green View"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Floor / Flat
                </label>
                <input
                  type="text"
                  value={prefsForm.defaultAddress?.floor || ''}
                  onChange={(e) =>
                    setPrefsForm((p) => ({
                      ...p,
                      defaultAddress: {
                        area: 'South Banasree',
                        block: p.defaultAddress?.block || 'Block A',
                        road: p.defaultAddress?.road || '',
                        building: p.defaultAddress?.building || '',
                        fullAddress: p.defaultAddress?.fullAddress || '',
                        floor: e.target.value,
                      },
                    }))
                  }
                  placeholder="4th Floor, 4B"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Full Landmark Address
                </label>
                <input
                  type="text"
                  value={prefsForm.defaultAddress?.fullAddress || ''}
                  onChange={(e) =>
                    setPrefsForm((p) => ({
                      ...p,
                      defaultAddress: {
                        area: 'South Banasree',
                        block: p.defaultAddress?.block || 'Block A',
                        road: p.defaultAddress?.road || '',
                        building: p.defaultAddress?.building || '',
                        floor: p.defaultAddress?.floor || '',
                        fullAddress: e.target.value,
                      },
                    }))
                  }
                  placeholder="Opposite Baitul Aman Mosque, South Banasree, Dhaka"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#064E27]/10">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#064E27] cursor-pointer">
              <input
                type="checkbox"
                checked={prefsForm.whatsappUpdatesEnabled}
                onChange={(e) =>
                  setPrefsForm((p) => ({ ...p, whatsappUpdatesEnabled: e.target.checked }))
                }
                className="accent-[#009A3E]"
              />
              Receive WhatsApp status & market photo alerts
            </label>
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[42px] cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save Household Preferences'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: RECURRING ORDERS */}
      {activeTab === 'recurring' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#064E27]">
                Recurring Bazar Schedules <span className="font-bn text-[#009A3E]">(সাপ্তাহিক নিয়মিত বাজার)</span>
              </h2>
              <p className="text-xs text-[#064E27]/65 mt-0.5">
                Automate your weekly or biweekly family market list and trigger orders in one click
                updated with today’s fresh Dhaka prices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRecurringForm((s) => !s)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {showRecurringForm ? 'Close Form' : 'New Recurring Plan'}
            </button>
          </div>

          {showRecurringForm && (
            <form
              onSubmit={handleCreateRecurring}
              className="bg-white border border-[#009A3E]/35 rounded-xl p-6 space-y-4"
            >
              <h3 className="text-sm font-bold text-[#064E27]">Create Recurring Bazar Schedule</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Schedule Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={recTitle}
                    onChange={(e) => setRecTitle(e.target.value)}
                    placeholder="e.g. Friday Family Fresh Bazar"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Grocery List Source *
                  </label>
                  <select
                    value={recSource}
                    onChange={(e) => setRecSource(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  >
                    <option value="current">
                      Current Market List ({currentMarketList.length} items)
                    </option>
                    {(data?.savedLists || []).map((l) => (
                      <option key={l.id} value={l.id}>
                        Saved List: {l.name} ({l.items.length} items)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Service Package
                  </label>
                  <select
                    value={recServiceType}
                    onChange={(e) => setRecServiceType(e.target.value as ServiceType)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  >
                    {servicePackages.map((p) => (
                      <option key={p.id} value={p.code}>
                        {p.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Frequency
                  </label>
                  <select
                    value={recFrequency}
                    onChange={(e) => setRecFrequency(e.target.value as RecurringFrequency)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  >
                    {RECURRING_FREQUENCIES.map((f) => (
                      <option key={f} value={f}>
                        {FREQ_LABELS[f]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Preferred Market Day
                  </label>
                  <select
                    value={recDay}
                    onChange={(e) => setRecDay(e.target.value as DayOfWeek)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Evening Delivery Slot
                  </label>
                  <select
                    value={recSlot}
                    onChange={(e) => setRecSlot(e.target.value as EveningSlot)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  >
                    {EVENING_SLOTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                Save Recurring Schedule
              </button>
            </form>
          )}

          {!data || data.recurringOrders.length === 0 ? (
            <div className="bg-white border border-[#064E27]/10 rounded-xl p-10 text-center space-y-2">
              <CalendarClock className="w-8 h-8 text-[#009A3E] mx-auto" />
              <p className="text-base font-bold text-[#064E27]">No recurring bazar plans yet</p>
              <p className="text-xs text-[#064E27]/65 max-w-md mx-auto">
                Build your weekly grocery list in the Catalog, save your default South Banasree
                address in Preferences, and turn it into a 1-click weekly recurring plan.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.recurringOrders.map((plan) => (
                <div
                  key={plan.id}
                  className="bg-white border border-[#064E27]/12 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#064E27]">{plan.title}</h3>
                      <p className="text-xs text-[#009A3E] font-medium">
                        {FREQ_LABELS[plan.frequency]} · Every {plan.deliveryDayOfWeek} (
                        {plan.eveningSlot})
                      </p>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        plan.active ? 'text-[#009A3E]' : 'text-[#064E27]/45'
                      }`}
                    >
                      {plan.active ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </div>

                  <p className="text-xs text-[#064E27]/75 font-mono tabular-nums">
                    {plan.items.length} item(s) · Est. {formatBDT(plan.estimatedBudget)} · Next run:{' '}
                    {plan.nextRunDate}
                  </p>
                  <p className="text-xs text-[#064E27]/65 truncate">
                    {plan.items.map((i) => `${i.name} (${i.quantity} ${i.unit})`).join(', ')}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#064E27]/10">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTriggerRecurringNow(plan)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#D95A00] rounded-lg cursor-pointer"
                    >
                      Place Order Now
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleRecurring(plan)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#064E27] border border-[#064E27]/15 hover:bg-[#F4FAF2] rounded-lg cursor-pointer"
                    >
                      {plan.active ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          Resume
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteRecurring(plan.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-lg ml-auto cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SMART SUGGESTIONS & SAVED LISTS */}
      {activeTab === 'suggestions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#FF6B00]" />
              <div>
                <h2 className="text-base font-bold text-[#064E27]">
                  Smart Bazar Suggestions for Your Kitchen
                </h2>
                <p className="text-xs text-[#064E27]/65">
                  Based on your past orders and today’s fresh market price drops.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(data?.suggestions || []).map((sug) => (
                <div
                  key={sug.product.id}
                  className="p-3.5 rounded-xl bg-[#F4FAF2] border border-[#064E27]/10 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <p className="text-[11px] font-semibold text-[#009A3E]">{sug.reasonLabel}</p>
                    <p className="text-sm font-bold text-[#064E27] mt-0.5">{sug.product.nameEn}</p>
                    <p className="font-bn text-xs text-[#064E27]/70">{sug.product.nameBn}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#064E27]/10">
                    <span className="font-mono text-xs font-bold text-[#064E27] tabular-nums">
                      {formatBDT(sug.product.estimatedPrice)} / {sug.product.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onAddSuggestionToList(sug.product);
                        setNotice(`Added "${sug.product.nameEn}" to your Market List.`);
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Bookmark className="w-5 h-5 text-[#009A3E]" />
              <h2 className="text-base font-bold text-[#064E27]">
                Saved Market Lists ({data?.savedLists.length ?? 0})
              </h2>
            </div>

            {!data || data.savedLists.length === 0 ? (
              <p className="text-xs text-[#064E27]/65">
                No cloud-saved lists found yet. Save your weekly grocery list inside the Market
                Catalog using your phone number.
              </p>
            ) : (
              <div className="space-y-3">
                {data.savedLists.map((list) => (
                  <div
                    key={list.id}
                    className="p-3.5 rounded-xl bg-[#F4FAF2] border border-[#064E27]/10 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#064E27] truncate">{list.name}</p>
                      <p className="text-xs font-mono text-[#064E27]/65 tabular-nums">
                        {list.items.length} items · Est. {formatBDT(list.estimatedSubtotal)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLoadItemsToCatalog(list.items)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg shrink-0 cursor-pointer"
                    >
                      Load List
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      {posOrder && (
        <PosThermalReceiptModal
          order={posOrder}
          onClose={() => setPosOrder(null)}
        />
      )}
      <ReceiptViewerModal
        receipt={previewReceipt}
        token={portalToken}
        onClose={() => setPreviewReceipt(null)}
      />
    </div>
  );
}
