import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  DollarSign,
  Download,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShoppingBasket,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { ASSETS } from '../../lib/assets';
import {
  ADMIN_ROLES,
  ORDER_STATUSES,
  ORDER_STATUS_META,
  formatBDT,
  type AdminRole,
  type AdminUserPublic,
  type ContactInquiry,
  type CustomerSummary,
  type Order,
  type ServiceArea,
  type ServicePackage,
} from '../../shared/types';
import { AdminAuthScreen } from './AdminAuthScreen';
import { DynamicPriceManager } from './DynamicPriceManager';
import { OrderDetailWorkspace } from './OrderDetailWorkspace';

interface AdminDashboardPageProps {
  adminUser: AdminUserPublic | null;
  adminToken: string | null;
  onAuthChange: (user: AdminUserPublic | null, token: string | null) => void;
  onBackToSite: () => void;
  onConfigMutated: () => void;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'catalog'
  | 'customers'
  | 'pricing'
  | 'areas'
  | 'reports'
  | 'inquiries'
  | 'team';

interface OverviewData {
  summary: {
    totalOrders: number;
    activeOrders: number;
    pendingReview: number;
    awaitingPayment: number;
    paymentsToVerify: number;
    shoppingInProgress: number;
    outForDelivery: number;
    deliveredOrders: number;
    totalCustomers: number;
    activeAreas: number;
    openInquiries: number;
    totalGrocerySpend: number;
    totalFeeRevenue: number;
    pendingRefundAmount: number;
    totalReceipts: number;
  };
  statusCounts: Record<string, number>;
  recentOrders: Order[];
  storageMode: 'postgres' | 'local-file';
}

interface ReportData {
  metrics: {
    totalOrders: number;
    deliveredCount: number;
    cancelledCount: number;
    inProgressCount: number;
    totalAdvanceCollected: number;
    totalActualGrocery: number;
    totalServiceFees: number;
    totalDeliveryFees: number;
    totalRevenue: number;
    totalRefunded: number;
    totalPendingRefunds: number;
  };
  byService: Record<string, { count: number; feeRevenue: number; groceryVolume: number }>;
  byBlock: Record<string, number>;
  orders: Order[];
}

export function AdminDashboardPage({
  adminUser,
  adminToken,
  onAuthChange,
  onBackToSite,
  onConfigMutated,
}: AdminDashboardPageProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Data states
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [customerNotesDraft, setCustomerNotesDraft] = useState<Record<string, string>>({});

  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [newArea, setNewArea] = useState({ name: 'South Banasree', block: '', deliveryFeeOverride: '', notes: '' });

  const [reports, setReports] = useState<ReportData | null>(null);
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');

  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [staffUsers, setStaffUsers] = useState<AdminUserPublic[]>([]);
  const [newStaff, setNewStaff] = useState({
    name: '',
    email: '',
    password: '',
    role: 'SHOPPER' as AdminRole,
  });

  const canManageOps =
    adminUser?.role === 'SUPER_ADMIN' || adminUser?.role === 'OPERATIONS_MANAGER';

  const loadTabData = useCallback(async () => {
    if (!adminToken || !adminUser) return;
    setLoading(true);
    setError(null);
    try {
      if (tab === 'overview') {
        const res = await apiRequest<OverviewData>('/api/admin/overview', { token: adminToken });
        setOverview(res);
      } else if (tab === 'orders') {
        const params = new URLSearchParams();
        if (statusFilter !== 'ALL') params.set('status', statusFilter);
        if (searchQuery.trim()) params.set('search', searchQuery.trim());
        if (dateFilter) params.set('deliveryDate', dateFilter);
        const res = await apiRequest<{ orders: Order[] }>(
          `/api/admin/orders?${params.toString()}`,
          { token: adminToken }
        );
        setOrders(res.orders);
      } else if (tab === 'customers' && canManageOps) {
        const res = await apiRequest<{ customers: CustomerSummary[] }>('/api/admin/customers', {
          token: adminToken,
        });
        setCustomers(res.customers);
        const map: Record<string, string> = {};
        for (const c of res.customers) map[c.phone] = c.notes;
        setCustomerNotesDraft(map);
      } else if (tab === 'pricing' && canManageOps) {
        const res = await apiRequest<{ servicePackages: ServicePackage[] }>('/api/admin/pricing', {
          token: adminToken,
        });
        setPackages(res.servicePackages);
      } else if (tab === 'areas' && canManageOps) {
        const res = await apiRequest<{ serviceAreas: ServiceArea[] }>('/api/admin/areas', {
          token: adminToken,
        });
        setAreas(res.serviceAreas);
      } else if (tab === 'reports' && canManageOps) {
        const params = new URLSearchParams();
        if (reportFrom) params.set('from', reportFrom);
        if (reportTo) params.set('to', reportTo);
        const res = await apiRequest<ReportData>(`/api/admin/reports?${params.toString()}`, {
          token: adminToken,
        });
        setReports(res);
      } else if (tab === 'inquiries' && canManageOps) {
        const res = await apiRequest<{ inquiries: ContactInquiry[] }>('/api/admin/inquiries', {
          token: adminToken,
        });
        setInquiries(res.inquiries);
      } else if (tab === 'team' && adminUser.role === 'SUPER_ADMIN') {
        const res = await apiRequest<{ users: AdminUserPublic[] }>('/api/admin/users', {
          token: adminToken,
        });
        setStaffUsers(res.users);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthChange(null, null);
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [
    adminToken,
    adminUser,
    tab,
    statusFilter,
    searchQuery,
    dateFilter,
    reportFrom,
    reportTo,
    canManageOps,
    onAuthChange,
  ]);

  useEffect(() => {
    if (adminToken && adminUser && !selectedOrder) {
      loadTabData();
    }
  }, [adminToken, adminUser, selectedOrder, loadTabData]);

  if (!adminUser || !adminToken) {
    return (
      <AdminAuthScreen
        onAuthenticated={(user, token) => onAuthChange(user, token)}
        onBackToSite={onBackToSite}
      />
    );
  }

  const handleDeleteOrderFromList = async (orderId: string, orderCode: string) => {
    setDeletingOrderId(orderId);
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/orders/${orderId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              recentOrders: prev.recentOrders.filter((o) => o.id !== orderId),
            }
          : prev
      );
      setConfirmDeleteOrderId(null);
      setFeedback(`Order ${orderCode} deleted permanently.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete order.');
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleSaveCustomerNote = async (phone: string) => {
    try {
      await apiRequest(`/api/admin/customers/${encodeURIComponent(phone)}/notes`, {
        method: 'PATCH',
        token: adminToken,
        body: { notes: customerNotesDraft[phone] || '' },
      });
      setFeedback('Customer note saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save note.');
    }
  };

  const handleUpdatePackage = async (pkg: ServicePackage) => {
    try {
      const res = await apiRequest<{ servicePackage: ServicePackage }>(
        `/api/admin/pricing/${pkg.id}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: {
            serviceFee: pkg.serviceFee,
            deliveryFee: pkg.deliveryFee,
            tagline: pkg.tagline,
            active: pkg.active,
          },
        }
      );
      setPackages((prev) => prev.map((p) => (p.id === pkg.id ? res.servicePackage : p)));
      onConfigMutated();
      setFeedback(`${pkg.nameEn} pricing updated.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update pricing.');
    }
  };

  const handleAddArea = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ serviceArea: ServiceArea }>('/api/admin/areas', {
        method: 'POST',
        token: adminToken,
        body: {
          name: newArea.name,
          block: newArea.block,
          zone: 'South Banasree, Dhaka',
          deliveryFeeOverride: newArea.deliveryFeeOverride ? Number(newArea.deliveryFeeOverride) : null,
          active: true,
          notes: newArea.notes,
        },
      });
      setAreas((prev) => [...prev, res.serviceArea]);
      setNewArea({ name: 'South Banasree', block: '', deliveryFeeOverride: '', notes: '' });
      onConfigMutated();
      setFeedback('Service area added.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add service area.');
    }
  };

  const handleToggleArea = async (area: ServiceArea) => {
    try {
      const res = await apiRequest<{ serviceArea: ServiceArea }>(`/api/admin/areas/${area.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { active: !area.active },
      });
      setAreas((prev) => prev.map((a) => (a.id === area.id ? res.serviceArea : a)));
      onConfigMutated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update area.');
    }
  };

  const handleDeleteArea = async (id: string) => {
    try {
      await apiRequest(`/api/admin/areas/${id}`, { method: 'DELETE', token: adminToken });
      setAreas((prev) => prev.filter((a) => a.id !== id));
      onConfigMutated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete area.');
    }
  };

  const handleResolveInquiry = async (id: string) => {
    try {
      const res = await apiRequest<{ inquiry: ContactInquiry }>(
        `/api/admin/inquiries/${id}/resolve`,
        { method: 'PATCH', token: adminToken }
      );
      setInquiries((prev) => prev.map((i) => (i.id === id ? res.inquiry : i)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update inquiry.');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: AdminUserPublic }>('/api/admin/users', {
        method: 'POST',
        token: adminToken,
        body: newStaff,
      });
      setStaffUsers((prev) => [...prev, res.user]);
      setNewStaff({ name: '', email: '', password: '', role: 'SHOPPER' });
      setFeedback(`Team member ${res.user.name} added (${res.user.role}).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create team account.');
    }
  };

  const handleToggleStaffActive = async (u: AdminUserPublic) => {
    try {
      const res = await apiRequest<{ user: AdminUserPublic }>(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { active: !u.active },
      });
      setStaffUsers((prev) => prev.map((x) => (x.id === u.id ? res.user : x)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update team member.');
    }
  };

  const exportReportsCsv = () => {
    if (!reports) return;
    const headers = [
      'Order Code',
      'Date',
      'Customer',
      'Phone',
      'Block',
      'Service',
      'Status',
      'Estimated Total',
      'Advance Paid',
      'Actual Grocery',
      'Service Fee',
      'Delivery Fee',
      'Actual Total',
      'Refund Due',
      'Refund Status',
    ];
    const rows = reports.orders.map((o) => [
      o.orderCode,
      o.deliveryDate,
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.phone,
      `"${o.address.block}"`,
      o.serviceType,
      o.status,
      o.pricing.estimatedTotal,
      o.payment.verifiedAmount,
      o.pricing.actualGroceryCost,
      o.pricing.serviceFee,
      o.pricing.deliveryFee,
      o.pricing.actualTotal,
      o.pricing.unusedAdvanceRefund,
      o.pricing.refundStatus,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bazarbondhu-orders-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; show: boolean }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, show: true },
    { id: 'orders', label: 'Manage Orders', icon: ClipboardList, show: true },
    { id: 'catalog', label: 'Market Prices', icon: ShoppingBasket, show: canManageOps },
    { id: 'customers', label: 'Customers', icon: Users, show: canManageOps },
    { id: 'pricing', label: 'Service Pricing', icon: DollarSign, show: canManageOps },
    { id: 'areas', label: 'Service Areas', icon: MapPin, show: canManageOps },
    { id: 'reports', label: 'Reports & History', icon: BarChart3, show: canManageOps },
    { id: 'inquiries', label: 'Inquiries', icon: MessageSquare, show: canManageOps },
    { id: 'team', label: 'Team & Roles', icon: Shield, show: adminUser.role === 'SUPER_ADMIN' },
  ];

  return (
    <div className="min-h-screen bg-[#F4FAF2] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-[#064E27] text-white shrink-0 flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center">
              <img
                src={ASSETS.brandLogo}
                alt="BazarBondhu logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight truncate">BazarBondhu</div>
              <p className="text-[11px] text-[#65C41D] mt-0.5">Operations Console</p>
            </div>
          </div>

          <nav aria-label="Admin navigation" className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems
              .filter((n) => n.show)
              .map((item) => {
                const Icon = item.icon;
                const active = tab === item.id && !selectedOrder;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrder(null);
                      setTab(item.id);
                      setFeedback(null);
                    }}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#009A3E] text-white font-semibold'
                        : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2 text-xs">
          <div>
            <p className="font-semibold text-white truncate">{adminUser.name}</p>
            <p className="text-white/60 truncate">
              {adminUser.role.replace(/_/g, ' ')} · {adminUser.email}
            </p>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onBackToSite}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Website
            </button>
            <button
              type="button"
              onClick={() => onAuthChange(null, null)}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-white/10 hover:bg-red-600/80 text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#064E27]/10 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-sm font-semibold text-[#064E27] truncate">
            Admin /{' '}
            {selectedOrder
              ? `Order ${selectedOrder.orderCode}`
              : navItems.find((n) => n.id === tab)?.label}
          </div>
          {!selectedOrder && (
            <button
              type="button"
              onClick={loadTabData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#064E27] border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </header>

        <main className="p-6 max-w-7xl w-full mx-auto space-y-6">
          {error && (
            <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}
          {feedback && (
            <div className="p-3.5 rounded-lg bg-[#009A3E]/10 border border-[#009A3E]/25 text-xs text-[#064E27]">
              {feedback}
            </div>
          )}

          {selectedOrder ? (
            <OrderDetailWorkspace
              order={selectedOrder}
              token={adminToken}
              adminUser={adminUser}
              onOrderUpdated={(updated) => {
                setSelectedOrder(updated);
                setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
              }}
              onOrderDeleted={(deletedId) => {
                setOrders((prev) => prev.filter((o) => o.id !== deletedId));
                setSelectedOrder(null);
                setFeedback('Order deleted permanently.');
                loadTabData();
              }}
              onBack={() => {
                setSelectedOrder(null);
                loadTabData();
              }}
            />
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  {loading && !overview ? (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="h-24 bg-white border border-[#064E27]/10 rounded-xl animate-pulse" />
                      ))}
                    </div>
                  ) : overview ? (
                    <>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                          { label: 'Total Orders', value: overview.summary.totalOrders, sub: `${overview.summary.activeOrders} active` },
                          { label: 'Pending Review', value: overview.summary.pendingReview, sub: `${overview.summary.paymentsToVerify} payments to verify` },
                          { label: 'Delivered Orders', value: overview.summary.deliveredOrders, sub: `${overview.summary.totalCustomers} unique customers` },
                          { label: 'Fee Revenue Earned', value: formatBDT(overview.summary.totalFeeRevenue), sub: `Pending refunds: ${formatBDT(overview.summary.pendingRefundAmount)}` },
                        ].map((kpi) => (
                          <div key={kpi.label} className="bg-white border border-[#064E27]/10 rounded-xl p-5">
                            <p className="text-xs text-[#064E27]/65">{kpi.label}</p>
                            <p className="font-mono text-2xl font-bold text-[#064E27] mt-1 tabular-nums">
                              {kpi.value}
                            </p>
                            <p className="text-xs text-[#009A3E] mt-1 tabular-nums">{kpi.sub}</p>
                          </div>
                        ))}
                      </div>

                      <div className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden">
                        <div className="px-6 py-4 border-b border-[#064E27]/10 flex items-center justify-between">
                          <h2 className="text-base font-bold text-[#064E27]">Recent Orders</h2>
                          <button
                            type="button"
                            onClick={() => setTab('orders')}
                            className="text-xs font-semibold text-[#009A3E] hover:underline cursor-pointer"
                          >
                            View all orders
                          </button>
                        </div>
                        {overview.recentOrders.length === 0 ? (
                          <div className="p-10 text-center text-sm text-[#064E27]/65">
                            <p className="font-semibold text-[#064E27]">No customer orders yet</p>
                            <p className="mt-1 text-xs">
                              Orders submitted from the customer website will appear here in real time.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-sm">
                              <thead>
                                <tr className="bg-[#F4FAF2] border-b border-[#064E27]/10 text-xs text-[#064E27]/70">
                                  <th className="py-3 px-4">Order ID</th>
                                  <th className="py-3 px-3">Customer</th>
                                  <th className="py-3 px-3">Block</th>
                                  <th className="py-3 px-3">Status</th>
                                  <th className="py-3 px-4 text-right">Estimate / Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#064E27]/10">
                                {overview.recentOrders.map((o) => (
                                  <tr
                                    key={o.id}
                                    onClick={() => setSelectedOrder(o)}
                                    className="hover:bg-[#F4FAF2] cursor-pointer"
                                  >
                                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#009A3E]">
                                      {o.orderCode}
                                    </td>
                                    <td className="py-3 px-3">
                                      <p className="font-medium text-[#064E27]">{o.customerName}</p>
                                      <p className="text-xs font-mono text-[#064E27]/60">{o.phone}</p>
                                    </td>
                                    <td className="py-3 px-3 text-xs text-[#064E27]/75">
                                      {o.address.block}
                                    </td>
                                    <td className="py-3 px-3 text-xs font-medium text-[#064E27]">
                                      {ORDER_STATUS_META[o.status].labelEn}
                                    </td>
                                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                                      {formatBDT(o.pricing.estimatedTotal)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </>
                  ) : null}
                </div>
              )}

              {/* ORDERS TAB */}
              {tab === 'orders' && (
                <div className="space-y-4">
                  <div className="bg-white border border-[#064E27]/10 rounded-xl p-4 flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-4 h-4 text-[#064E27]/45 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search Order ID, name, phone, or block..."
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                    >
                      <option value="ALL">All Statuses</option>
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {ORDER_STATUS_META[s].labelEn}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="px-3 py-2 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg"
                    />
                    {(statusFilter !== 'ALL' || searchQuery || dateFilter) && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('ALL');
                          setSearchQuery('');
                          setDateFilter('');
                        }}
                        className="px-3 py-2 text-xs font-medium text-[#009A3E] hover:underline cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>

                  <div className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden">
                    {orders.length === 0 ? (
                      <div className="p-10 text-center text-sm text-[#064E27]/65">
                        No orders match the current filter.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="bg-[#F4FAF2] border-b border-[#064E27]/10 text-xs text-[#064E27]/70">
                              <th className="py-3 px-4">Order ID</th>
                              <th className="py-3 px-3">Customer</th>
                              <th className="py-3 px-3">Delivery</th>
                              <th className="py-3 px-3">Items</th>
                              <th className="py-3 px-3">Workflow Status</th>
                              <th className="py-3 px-3">Payment</th>
                              <th className="py-3 px-4 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#064E27]/10">
                            {orders.map((o) => (
                              <tr key={o.id} className="hover:bg-[#F4FAF2]/70">
                                <td className="py-3 px-4 font-mono text-xs font-bold text-[#064E27]">
                                  {o.orderCode}
                                </td>
                                <td className="py-3 px-3">
                                  <p className="font-medium text-[#064E27]">{o.customerName}</p>
                                  <p className="text-xs font-mono text-[#064E27]/60">
                                    {o.phone} · {o.address.block}
                                  </p>
                                </td>
                                <td className="py-3 px-3 text-xs text-[#064E27]/75 whitespace-nowrap">
                                  <div className="font-mono">{o.deliveryDate}</div>
                                  <div>{o.eveningSlot}</div>
                                </td>
                                <td className="py-3 px-3 font-mono text-xs tabular-nums">
                                  {o.items.length}
                                </td>
                                <td className="py-3 px-3 text-xs font-semibold text-[#009A3E]">
                                  {ORDER_STATUS_META[o.status].labelEn}
                                </td>
                                <td className="py-3 px-3 text-xs font-mono tabular-nums">
                                  <div>
                                    {o.paymentPreference === 'CASH_ON_DELIVERY'
                                      ? 'COD (+৳50)'
                                      : o.payment.status}
                                    {o.payment.verifiedAmount > 0 &&
                                      ` (${formatBDT(o.payment.verifiedAmount)})`}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedOrder(o)}
                                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#064E27] hover:bg-[#009A3E] rounded-lg cursor-pointer"
                                    >
                                      Manage
                                    </button>
                                    {canManageOps && (
                                      confirmDeleteOrderId === o.id ? (
                                        <span className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                                          <button
                                            type="button"
                                            disabled={deletingOrderId === o.id}
                                            onClick={() =>
                                              handleDeleteOrderFromList(o.id, o.orderCode)
                                            }
                                            className="px-1.5 py-0.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                                          >
                                            {deletingOrderId === o.id ? '...' : 'Confirm'}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteOrderId(null)}
                                            className="px-1 text-[11px] font-medium text-[#064E27] hover:underline cursor-pointer"
                                          >
                                            No
                                          </button>
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          aria-label={`Delete order ${o.orderCode}`}
                                          onClick={() => setConfirmDeleteOrderId(o.id)}
                                          className="p-1.5 text-red-700 hover:bg-red-50 border border-red-200 rounded-lg cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* CUSTOMERS TAB */}
              {tab === 'customers' && (
                <div className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#064E27]/10">
                    <h2 className="text-base font-bold text-[#064E27]">
                      Real Customers ({customers.length})
                    </h2>
                    <p className="text-xs text-[#064E27]/65 mt-0.5">
                      Automatically built from submitted orders—add shopping preference notes per customer.
                    </p>
                  </div>
                  {customers.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#064E27]/65">
                      No customer records yet. Customers are created automatically when real orders are placed.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#064E27]/10">
                      {customers.map((c) => (
                        <div key={c.id} className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                          <div className="lg:col-span-4">
                            <p className="font-bold text-[#064E27]">{c.name}</p>
                            <p className="text-xs font-mono text-[#064E27]/70 mt-0.5">
                              Phone: {c.phone} · WA: {c.whatsapp}
                            </p>
                            <p className="text-xs text-[#064E27]/65 mt-1">
                              {c.latestAddress.block}, Road {c.latestAddress.road}, {c.latestAddress.building}
                            </p>
                          </div>
                          <div className="lg:col-span-3 text-xs space-y-1 font-mono tabular-nums">
                            <p>Orders: {c.orderCount} ({c.completedOrders} delivered)</p>
                            <p className="text-[#009A3E] font-semibold">
                              Delivered Spend: {formatBDT(c.totalSpent)}
                            </p>
                          </div>
                          <div className="lg:col-span-5 flex items-center gap-2">
                            <input
                              type="text"
                              value={customerNotesDraft[c.phone] ?? ''}
                              onChange={(e) =>
                                setCustomerNotesDraft((prev) => ({ ...prev, [c.phone]: e.target.value }))
                              }
                              placeholder="Internal preference note (e.g. prefers deshi fish)"
                              className="flex-1 px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveCustomerNote(c.phone)}
                              className="px-3 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SERVICE PRICING TAB */}
              {tab === 'pricing' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {packages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#064E27]">{pkg.nameEn}</h3>
                          <p className="font-bn text-xs text-[#009A3E]">{pkg.nameBn}</p>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pkg.active}
                            onChange={(e) =>
                              setPackages((prev) =>
                                prev.map((p) =>
                                  p.id === pkg.id ? { ...p, active: e.target.checked } : p
                                )
                              )
                            }
                            className="accent-[#009A3E]"
                          />
                          Active
                        </label>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#064E27]/75 mb-1">
                          Tagline
                        </label>
                        <input
                          type="text"
                          value={pkg.tagline}
                          onChange={(e) =>
                            setPackages((prev) =>
                              prev.map((p) =>
                                p.id === pkg.id ? { ...p, tagline: e.target.value } : p
                              )
                            )
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#064E27]/75 mb-1">
                            Service Fee (BDT)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={pkg.serviceFee}
                            onChange={(e) =>
                              setPackages((prev) =>
                                prev.map((p) =>
                                  p.id === pkg.id
                                    ? { ...p, serviceFee: Number(e.target.value) || 0 }
                                    : p
                                )
                              )
                            }
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#064E27]/75 mb-1">
                            Delivery Fee (BDT)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={pkg.deliveryFee}
                            onChange={(e) =>
                              setPackages((prev) =>
                                prev.map((p) =>
                                  p.id === pkg.id
                                    ? { ...p, deliveryFee: Number(e.target.value) || 0 }
                                    : p
                                )
                              )
                            }
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleUpdatePackage(pkg)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                      >
                        Save Pricing
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* SERVICE AREAS TAB */}
              {tab === 'areas' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleAddArea}
                    className="bg-white border border-[#064E27]/10 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                  >
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Area Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newArea.name}
                        onChange={(e) => setNewArea((p) => ({ ...p, name: e.target.value }))}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Block / Sector *
                      </label>
                      <input
                        type="text"
                        required
                        value={newArea.block}
                        onChange={(e) => setNewArea((p) => ({ ...p, block: e.target.value }))}
                        placeholder="e.g. Block N"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Delivery Override (BDT)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newArea.deliveryFeeOverride}
                        onChange={(e) =>
                          setNewArea((p) => ({ ...p, deliveryFeeOverride: e.target.value }))
                        }
                        placeholder="Optional"
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Notes
                      </label>
                      <input
                        type="text"
                        value={newArea.notes}
                        onChange={(e) => setNewArea((p) => ({ ...p, notes: e.target.value }))}
                        placeholder="Evening slot"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-1 py-2 px-3 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Area
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#F4FAF2] border-b border-[#064E27]/10 text-xs text-[#064E27]/70">
                          <th className="py-3 px-4">Area & Block</th>
                          <th className="py-3 px-3">Delivery Fee Override</th>
                          <th className="py-3 px-3">Notes</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#064E27]/10">
                        {areas.map((a) => (
                          <tr key={a.id}>
                            <td className="py-3 px-4 font-medium text-[#064E27]">
                              {a.name} — {a.block}
                            </td>
                            <td className="py-3 px-3 font-mono text-xs tabular-nums">
                              {typeof a.deliveryFeeOverride === 'number'
                                ? formatBDT(a.deliveryFeeOverride)
                                : 'Default package fee'}
                            </td>
                            <td className="py-3 px-3 text-xs text-[#064E27]/70">{a.notes}</td>
                            <td className="py-3 px-3 text-xs font-semibold">
                              {a.active ? (
                                <span className="text-[#009A3E]">Active</span>
                              ) : (
                                <span className="text-[#064E27]/45">Paused</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleToggleArea(a)}
                                className="px-2.5 py-1 text-xs font-medium border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] cursor-pointer"
                              >
                                {a.active ? 'Pause' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${a.block}`}
                                onClick={() => handleDeleteArea(a.id)}
                                className="p-1.5 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer align-middle"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* REPORTS & HISTORY TAB */}
              {tab === 'reports' && (
                <div className="space-y-6">
                  <div className="bg-white border border-[#064E27]/10 rounded-xl p-4 flex flex-wrap items-end justify-between gap-4">
                    <div className="flex flex-wrap items-end gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#064E27]/75 mb-1">
                          From Date
                        </label>
                        <input
                          type="date"
                          value={reportFrom}
                          onChange={(e) => setReportFrom(e.target.value)}
                          className="px-3 py-2 text-xs font-mono bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#064E27]/75 mb-1">
                          To Date
                        </label>
                        <input
                          type="date"
                          value={reportTo}
                          onChange={(e) => setReportTo(e.target.value)}
                          className="px-3 py-2 text-xs font-mono bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!reports || reports.orders.length === 0}
                      onClick={exportReportsCsv}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#064E27] hover:bg-[#009A3E] disabled:opacity-45 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download CSV Report
                    </button>
                  </div>

                  {reports && (
                    <>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                          { label: 'Total Advance Collected', val: formatBDT(reports.metrics.totalAdvanceCollected) },
                          { label: 'Actual Grocery Volume', val: formatBDT(reports.metrics.totalActualGrocery) },
                          { label: 'Service + Delivery Revenue', val: formatBDT(reports.metrics.totalRevenue) },
                          { label: 'Refunded / Pending Refunds', val: `${formatBDT(reports.metrics.totalRefunded)} / ${formatBDT(reports.metrics.totalPendingRefunds)}` },
                        ].map((m) => (
                          <div key={m.label} className="bg-white border border-[#064E27]/10 rounded-xl p-5">
                            <p className="text-xs text-[#064E27]/65">{m.label}</p>
                            <p className="font-mono text-xl font-bold text-[#064E27] mt-1 tabular-nums">
                              {m.val}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="bg-white border border-[#064E27]/10 rounded-xl p-6">
                          <h3 className="text-sm font-bold text-[#064E27] mb-3">
                            Breakdown by Service Type
                          </h3>
                          {Object.keys(reports.byService).length === 0 ? (
                            <p className="text-xs text-[#064E27]/60">No orders in selected range.</p>
                          ) : (
                            <div className="divide-y divide-[#064E27]/10 text-xs">
                              {Object.entries(reports.byService).map(([svc, data]) => (
                                <div key={svc} className="py-2.5 flex justify-between">
                                  <span className="font-medium text-[#064E27]">
                                    {svc.replace(/_/g, ' ')} ({data.count} orders)
                                  </span>
                                  <span className="font-mono tabular-nums text-[#009A3E]">
                                    Fees {formatBDT(data.feeRevenue)} · Groceries{' '}
                                    {formatBDT(data.groceryVolume)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="bg-white border border-[#064E27]/10 rounded-xl p-6">
                          <h3 className="text-sm font-bold text-[#064E27] mb-3">
                            Orders by South Banasree Block
                          </h3>
                          {Object.keys(reports.byBlock).length === 0 ? (
                            <p className="text-xs text-[#064E27]/60">No orders in selected range.</p>
                          ) : (
                            <div className="divide-y divide-[#064E27]/10 text-xs">
                              {Object.entries(reports.byBlock).map(([blk, count]) => (
                                <div key={blk} className="py-2.5 flex justify-between">
                                  <span className="font-medium text-[#064E27]">{blk}</span>
                                  <span className="font-mono tabular-nums">{count} order(s)</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* INQUIRIES TAB */}
              {tab === 'inquiries' && (
                <div className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#064E27]/10">
                    <h2 className="text-base font-bold text-[#064E27]">
                      Customer Contact Messages ({inquiries.length})
                    </h2>
                  </div>
                  {inquiries.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#064E27]/65">
                      No contact inquiries submitted yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#064E27]/10">
                      {inquiries.map((inq) => (
                        <div key={inq.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="text-sm">
                            <p className="font-bold text-[#064E27]">
                              {inq.subject}{' '}
                              <span className="text-xs font-normal text-[#064E27]/60">
                                · {inq.name} ({inq.phone})
                              </span>
                            </p>
                            <p className="text-xs text-[#064E27]/80 mt-1.5 leading-relaxed">
                              {inq.message}
                            </p>
                            <p className="text-[11px] font-mono text-[#064E27]/55 mt-1">
                              {new Date(inq.createdAt).toLocaleString()} · {inq.status}
                            </p>
                          </div>
                          {inq.status === 'NEW' && (
                            <button
                              type="button"
                              onClick={() => handleResolveInquiry(inq.id)}
                              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg shrink-0 cursor-pointer"
                            >
                              Mark Resolved
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TEAM & ROLES TAB (SUPER_ADMIN ONLY) */}
              {tab === 'team' && adminUser.role === 'SUPER_ADMIN' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleCreateStaff}
                    className="bg-white border border-[#064E27]/10 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                  >
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Staff Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newStaff.name}
                        onChange={(e) => setNewStaff((p) => ({ ...p, name: e.target.value }))}
                        placeholder="e.g. Tariq Hasan"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Email *
                      </label>
                      <input
                        type="email"
                        required
                        value={newStaff.email}
                        onChange={(e) => setNewStaff((p) => ({ ...p, email: e.target.value }))}
                        placeholder="shopper@bazarbondhu.com"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Password (6+) *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newStaff.password}
                        onChange={(e) => setNewStaff((p) => ({ ...p, password: e.target.value }))}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                        Role *
                      </label>
                      <select
                        value={newStaff.role}
                        onChange={(e) =>
                          setNewStaff((p) => ({ ...p, role: e.target.value as AdminRole }))
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                      >
                        {ADMIN_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                      >
                        Add Team Member
                      </button>
                    </div>
                  </form>

                  <div className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-[#F4FAF2] border-b border-[#064E27]/10 text-xs text-[#064E27]/70">
                          <th className="py-3 px-4">Name</th>
                          <th className="py-3 px-3">Email</th>
                          <th className="py-3 px-3">Role</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#064E27]/10">
                        {staffUsers.map((u) => (
                          <tr key={u.id}>
                            <td className="py-3 px-4 font-medium text-[#064E27]">{u.name}</td>
                            <td className="py-3 px-3 text-xs font-mono text-[#064E27]/75">
                              {u.email}
                            </td>
                            <td className="py-3 px-3 text-xs font-semibold text-[#009A3E]">
                              {u.role.replace(/_/g, ' ')}
                            </td>
                            <td className="py-3 px-3 text-xs">
                              {u.active ? 'Active' : 'Disabled'}
                            </td>
                            <td className="py-3 px-4 text-right">
                              {u.id !== adminUser.id && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleStaffActive(u)}
                                  className="px-3 py-1 text-xs border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] cursor-pointer"
                                >
                                  {u.active ? 'Disable' : 'Activate'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {/* DYNAMIC MARKET PRICES */}
              {tab === 'catalog' && canManageOps && adminToken && (
                <DynamicPriceManager adminToken={adminToken} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
