'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Footer } from './components/Footer';
import { Navbar, type AppRoute } from './components/Navbar';
import { apiRequest } from './lib/api';
import { AboutPage } from './views/AboutPage';
import { CatalogPage } from './views/CatalogPage';
import { ContactPage } from './views/ContactPage';
import { CustomerDashboardPage } from './views/CustomerDashboardPage';
import { FaqPage } from './views/FaqPage';
import { HomePage } from './views/HomePage';
import { PlaceOrderPage } from './views/PlaceOrderPage';
import { ServicesPage } from './views/ServicesPage';
import { TrackOrderPage } from './views/TrackOrderPage';
import { AdminDashboardPage } from './views/admin/AdminDashboardPage';
import {
  QUALITY_PREFERENCES,
  mapOrderUnitToCatalogUnit,
  type AdminUserPublic,
  type CatalogProduct,
  type CustomerPreferences,
  type MarketListItem,
  type Order,
  type PaymentPreference,
  type ServiceArea,
  type ServicePackage,
  type ServiceType,
} from './shared/types';

const VALID_ROUTES: AppRoute[] = [
  '/',
  '/catalog',
  '/dashboard',
  '/services',
  '/order',
  '/track',
  '/about',
  '/faq',
  '/contact',
  '/admin',
];

function resolveRoute(pathname: string | null): AppRoute {
  const cleaned = (pathname || '/').replace(/\/+$/, '') || '/';
  return (VALID_ROUTES.includes(cleaned as AppRoute) ? cleaned : '/') as AppRoute;
}

export default function App() {
  const pathname = usePathname();
  const router = useRouter();
  const route = resolveRoute(pathname);

  const [servicePackages, setServicePackages] = useState<ServicePackage[]>([]);
  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [selectedServiceType, setSelectedServiceType] = useState<ServiceType>('DAILY_FRESH');
  const [marketList, setMarketList] = useState<MarketListItem[]>([]);
  const [prefilledBudget, setPrefilledBudget] = useState<number | null>(null);
  const [preferredPaymentMode, setPreferredPaymentMode] = useState<PaymentPreference>('ADVANCE');

  // Strictly in-memory session tokens (never persisted in localStorage/sessionStorage)
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);

  const [customerPortalToken, setCustomerPortalToken] = useState<string | null>(null);
  const [customerPortalPhone, setCustomerPortalPhone] = useState<string | null>(null);
  const [customerPortalName, setCustomerPortalName] = useState<string>('');
  const [customerPreferences, setCustomerPreferences] = useState<CustomerPreferences | null>(null);

  const [adminUser, setAdminUser] = useState<AdminUserPublic | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const loadPublicConfig = useCallback(async () => {
    try {
      const res = await apiRequest<{
        servicePackages: ServicePackage[];
        serviceAreas: ServiceArea[];
      }>('/api/public/config');
      setServicePackages(res.servicePackages);
      setServiceAreas(res.serviceAreas);
    } catch {
      // Handled gracefully by empty state
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    loadPublicConfig();
  }, [loadPublicConfig]);

  const navigate = useCallback(
    (next: AppRoute) => {
      if (pathname !== next) {
        router.push(next);
      }
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [pathname, router]
  );

  const handleJumpToHowItWorks = useCallback(() => {
    if (route !== '/') {
      router.push('/');
      setTimeout(() => {
        document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    } else {
      document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [route, router]);

  const handleStartOrderWithService = useCallback(
    (svc: ServiceType) => {
      setSelectedServiceType(svc);
      navigate('/order');
    },
    [navigate]
  );

  const handleProceedFromCatalog = useCallback(
    (
      items: MarketListItem[],
      serviceType: ServiceType,
      estimatedBudget: number,
      paymentMode: PaymentPreference
    ) => {
      setMarketList(items);
      setSelectedServiceType(serviceType);
      setPrefilledBudget(estimatedBudget);
      setPreferredPaymentMode(paymentMode);
      navigate('/order');
    },
    [navigate]
  );

  const handleOrderSubmitted = useCallback(
    (order: Order, token: string, portalToken?: string) => {
      setTrackedOrder(order);
      setCustomerToken(token);
      if (portalToken) {
        setCustomerPortalToken(portalToken);
        setCustomerPortalPhone(order.phone);
        setCustomerPortalName(order.customerName);
      }
      setMarketList([]);
      setPrefilledBudget(null);
      setPreferredPaymentMode('ADVANCE');
    },
    []
  );

  const handleOrderCreated = useCallback(
    (order: Order, token: string, portalToken?: string) => {
      handleOrderSubmitted(order, token, portalToken);
      navigate('/track');
    },
    [handleOrderSubmitted, navigate]
  );

  const handleOpenOrderFromDashboard = useCallback(
    async (order: Order, explicitToken?: string) => {
      if (explicitToken) {
        setTrackedOrder(order);
        setCustomerToken(explicitToken);
        navigate('/track');
        return;
      }
      try {
        const res = await apiRequest<{ order: Order; customerToken: string }>('/api/orders/track', {
          method: 'POST',
          body: { orderCode: order.orderCode, phone: order.phone },
        });
        setTrackedOrder(res.order);
        setCustomerToken(res.customerToken);
      } catch {
        setTrackedOrder(order);
      }
      navigate('/track');
    },
    [navigate]
  );

  const handleAddSuggestionToList = useCallback((product: CatalogProduct) => {
    setMarketList((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id);
      if (idx >= 0) {
        return prev.map((it, i) => (i === idx ? { ...it, quantity: it.quantity + 1 } : it));
      }
      return [
        ...prev,
        {
          id: `sug-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          name: product.nameEn,
          nameBn: product.nameBn,
          category: product.category,
          unit: product.unit,
          unitEstimatedPrice: product.estimatedPrice,
          quantity: 1,
          qualityPreference: QUALITY_PREFERENCES[0],
          customNote: '',
          isCustom: false,
        },
      ];
    });
  }, []);

  const handleReorderFromTracked = useCallback(
    async (order: Order) => {
      try {
        const res = await apiRequest<{ items: MarketListItem[] }>('/api/orders/reorder-lookup', {
          method: 'POST',
          body: { orderCode: order.orderCode, phone: order.phone },
        });
        setMarketList(res.items);
      } catch {
        setMarketList(
          order.items.map((it, idx) => ({
            id: `reorder-${idx}-${Date.now()}`,
            name: it.name,
            category: it.category,
            unit: mapOrderUnitToCatalogUnit(it.unit),
            quantity: it.quantity || 1,
            unitEstimatedPrice: it.actualPrice || it.estimatedPrice || 100,
            qualityPreference: QUALITY_PREFERENCES[1],
            customNote: it.preference || '',
            isCustom: true,
          }))
        );
      }
      setSelectedServiceType(order.serviceType);
      navigate('/catalog');
    },
    [navigate]
  );

  if (route === '/admin') {
    return (
      <AdminDashboardPage
        adminUser={adminUser}
        adminToken={adminToken}
        onAuthChange={(user, token) => {
          setAdminUser(user);
          setAdminToken(token);
        }}
        onBackToSite={() => navigate('/')}
        onConfigMutated={loadPublicConfig}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF5] text-[#183B2B]">
      <Navbar
        currentRoute={route}
        marketListCount={marketList.length}
        onNavigate={navigate}
        onJumpToHowItWorks={handleJumpToHowItWorks}
      />

      <main className="flex-1">
        {route === '/' && (
          <HomePage
            servicePackages={servicePackages}
            serviceAreas={serviceAreas}
            loadingConfig={loadingConfig}
            onNavigate={navigate}
            onStartOrderWithService={handleStartOrderWithService}
          />
        )}

        {route === '/catalog' && (
          <CatalogPage
            servicePackages={servicePackages}
            marketList={marketList}
            portalToken={customerPortalToken}
            onMarketListChange={setMarketList}
            onProceedToOrder={handleProceedFromCatalog}
          />
        )}

        {route === '/dashboard' && (
          <CustomerDashboardPage
            portalToken={customerPortalToken}
            portalPhone={customerPortalPhone}
            servicePackages={servicePackages}
            serviceAreas={serviceAreas}
            currentMarketList={marketList}
            onPortalAuth={(token, phone, name) => {
              setCustomerPortalToken(token);
              setCustomerPortalPhone(phone);
              if (name !== undefined) setCustomerPortalName(name);
            }}
            onPreferencesLoaded={(prefs, name, phone) => {
              setCustomerPreferences(prefs);
              if (name) setCustomerPortalName(name);
              if (phone) setCustomerPortalPhone(phone);
            }}
            onOpenOrderTracker={handleOpenOrderFromDashboard}
            onReorderOrder={handleReorderFromTracked}
            onLoadItemsToCatalog={(items) => {
              setMarketList(items);
              navigate('/catalog');
            }}
            onAddSuggestionToList={handleAddSuggestionToList}
            onGoToCatalog={() => navigate('/catalog')}
          />
        )}

        {route === '/services' && (
          <ServicesPage
            servicePackages={servicePackages}
            serviceAreas={serviceAreas}
            loading={loadingConfig}
            onStartOrderWithService={handleStartOrderWithService}
          />
        )}

        {route === '/order' && (
          <PlaceOrderPage
            servicePackages={servicePackages}
            serviceAreas={serviceAreas}
            initialServiceType={selectedServiceType}
            prefilledMarketList={marketList}
            prefilledBudget={prefilledBudget}
            initialPaymentPreference={preferredPaymentMode}
            savedPreferences={customerPreferences}
            savedCustomerName={customerPortalName}
            savedCustomerPhone={customerPortalPhone || undefined}
            onBrowseCatalog={() => navigate('/catalog')}
            onOrderSubmitted={handleOrderSubmitted}
            onOrderCreated={handleOrderCreated}
          />
        )}

        {route === '/track' && (
          <TrackOrderPage
            activeOrder={trackedOrder}
            customerToken={customerToken}
            onSessionUpdate={(order, token, portalTok) => {
              setTrackedOrder(order);
              setCustomerToken(token);
              if (portalTok && order) {
                setCustomerPortalToken(portalTok);
                setCustomerPortalPhone(order.phone);
                setCustomerPortalName(order.customerName);
              }
            }}
            onReorderOrder={handleReorderFromTracked}
          />
        )}

        {route === '/about' && <AboutPage onNavigate={navigate} />}

        {route === '/faq' && <FaqPage onNavigate={navigate} />}

        {route === '/contact' && <ContactPage />}
      </main>

      <Footer onNavigate={navigate} onJumpToHowItWorks={handleJumpToHowItWorks} />
    </div>
  );
}
