import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  FileText,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { PhotoApprovalImage } from '../components/PhotoApprovalImage';
import { PosThermalReceiptModal } from '../components/PosThermalReceiptModal';
import { ReceiptViewerModal } from '../components/ReceiptViewer';
import { apiRequest, ApiError } from '../lib/api';
import { buildWhatsAppUrl } from '../lib/assets';
import {
  ACTIVE_WORKFLOW_STEPS,
  COD_EXTRA_FEE,
  ORDER_STATUS_META,
  formatBDT,
  submitPaymentSchema,
  trackOrderSchema,
  type Order,
  type ShoppingReceipt,
} from '../shared/types';

interface TrackOrderPageProps {
  activeOrder: Order | null;
  customerToken: string | null;
  onSessionUpdate: (
    order: Order | null,
    token: string | null,
    portalToken?: string | null
  ) => void;
  onReorderOrder?: (order: Order) => Promise<void> | void;
}

export function TrackOrderPage({
  activeOrder,
  customerToken,
  onSessionUpdate,
  onReorderOrder,
}: TrackOrderPageProps) {
  const [orderCodeInput, setOrderCodeInput] = useState(activeOrder?.orderCode || '');
  const [phoneInput, setPhoneInput] = useState(activeOrder?.phone || '');
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Payment submission state
  const [payMethod, setPayMethod] = useState<'bKash' | 'Nagad' | 'Rocket' | 'Bank Transfer' | 'Cash Advance'>('bKash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [submittedAmount, setSubmittedAmount] = useState('');

  const [previewReceipt, setPreviewReceipt] = useState<ShoppingReceipt | null>(null);
  const [showPosModal, setShowPosModal] = useState(false);
  const [photoNotes, setPhotoNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (activeOrder) {
      setSubmittedAmount(String(activeOrder.pricing.estimatedTotal || ''));
      setSenderNumber((prev) => prev || activeOrder.phone);
    }
  }, [activeOrder]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const parsed = trackOrderSchema.safeParse({
      orderCode: orderCodeInput,
      phone: phoneInput,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Enter both Order ID and phone number.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        order: Order;
        customerToken: string;
        portalToken?: string;
      }>('/api/orders/track', {
        method: 'POST',
        body: parsed.data,
      });
      onSessionUpdate(res.order, res.customerToken, res.portalToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to find order.');
    } finally {
      setLoading(false);
    }
  };

  const refreshOrder = async () => {
    if (!customerToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: Order }>('/api/orders/mine', {
        token: customerToken,
      });
      onSessionUpdate(res.order, customerToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to refresh order.');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveEstimate = async () => {
    if (!customerToken) return;
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ order: Order }>('/api/orders/mine/approve-estimate', {
        method: 'POST',
        token: customerToken,
      });
      onSessionUpdate(res.order, customerToken);
      setNotice('Estimate approved! Please submit your full advance payment below so shopping can begin.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to approve estimate.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!customerToken) return;
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ order: Order }>('/api/orders/mine/cancel', {
        method: 'POST',
        token: customerToken,
        body: { reason: 'Cancelled by customer from tracking portal' },
      });
      onSessionUpdate(res.order, customerToken);
      setNotice('Your order has been cancelled.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel order.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerToken) return;
    setError(null);
    setNotice(null);

    const parsed = submitPaymentSchema.safeParse({
      method: payMethod,
      senderNumber,
      transactionId,
      submittedAmount: Number(submittedAmount),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your payment reference fields.');
      return;
    }

    setActionLoading(true);
    try {
      const res = await apiRequest<{ order: Order }>('/api/orders/mine/submit-payment', {
        method: 'POST',
        token: customerToken,
        body: parsed.data,
      });
      onSessionUpdate(res.order, customerToken);
      setTransactionId('');
      setNotice('Advance payment reference submitted! Our team will verify it shortly.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit payment.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubstitutionDecision = async (itemId: string, decision: 'APPROVE' | 'REJECT') => {
    if (!customerToken) return;
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ order: Order }>('/api/orders/mine/substitution-decision', {
        method: 'POST',
        token: customerToken,
        body: { itemId, decision },
      });
      onSessionUpdate(res.order, customerToken);
      setNotice(
        decision === 'APPROVE'
          ? 'Substitution approved and communicated to your shopper.'
          : 'Substitution declined. Item will be skipped and unused advance refunded.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save decision.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBudgetDecision = async (decision: 'APPROVE' | 'REJECT') => {
    if (!customerToken) return;
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ order: Order }>('/api/orders/mine/budget-decision', {
        method: 'POST',
        token: customerToken,
        body: { decision },
      });
      onSessionUpdate(res.order, customerToken);
      setNotice(
        decision === 'APPROVE'
          ? 'Updated budget cap approved.'
          : 'Budget increase declined. Original approved budget cap remains active.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save budget decision.');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePhotoDecision = async (photoId: string, decision: 'APPROVED' | 'REJECTED') => {
    if (!customerToken) return;
    setActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ order: Order }>('/api/orders/mine/photo-decision', {
        method: 'POST',
        token: customerToken,
        body: {
          photoId,
          decision,
          customerNote: photoNotes[photoId] || '',
        },
      });
      onSessionUpdate(res.order, customerToken);
      setNotice(
        decision === 'APPROVED'
          ? 'Freshness photo approved! Your shopper will finalize this item.'
          : 'Replacement requested! Your shopper will pick a fresher alternative.'
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit photo decision.');
    } finally {
      setActionLoading(false);
    }
  };

  // Lookup Gate (Customer Privacy: Order ID + Matching Phone required)
  if (!activeOrder || !customerToken) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="bg-white border border-[#064E27]/15 rounded-xl p-6 sm:p-8">
          <p className="text-sm font-medium text-[#009A3E]">Private Customer Order Portal</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#064E27] mt-1">
            Track Your Bazar Order
          </h1>
          <p className="text-sm text-[#064E27]/75 mt-2 leading-relaxed">
            Enter your Order ID and the phone number you used when submitting your grocery list.
            To protect your privacy, only matching Order ID and phone pairs can open order details.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLookup} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Order ID *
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
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg transition-colors min-h-[44px] cursor-pointer"
            >
              <Search className="w-4 h-4" />
              {loading ? 'Verifying Order...' : 'View My Order'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const order = activeOrder;
  const statusInfo = ORDER_STATUS_META[order.status];
  const currentStepIdx = ACTIVE_WORKFLOW_STEPS.indexOf(order.status);
  const isCod = order.paymentPreference === 'CASH_ON_DELIVERY';
  const codFee = order.pricing.codFee ?? (isCod ? COD_EXTRA_FEE : 0);
  const photoApprovals = order.photoApprovals || [];
  const pendingSubstitutions = order.items.filter(
    (i) => i.shoppingStatus === 'SUBSTITUTION_PROPOSED' && i.substitutionProposal
  );
  const pendingBudgetReq =
    order.pricing.budgetIncreaseRequest?.status === 'PENDING'
      ? order.pricing.budgetIncreaseRequest
      : null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Order Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#064E27]/15">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#064E27]/65">
            <span className="font-mono font-semibold text-[#064E27]">{order.orderCode}</span>
            <span aria-hidden="true">·</span>
            <span>Delivery {order.deliveryDate} ({order.eveningSlot})</span>
            <span aria-hidden="true">·</span>
            <span>{order.address.block}, South Banasree</span>
            {isCod && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#FF6B00]">
                  Cash on Delivery (+{formatBDT(codFee)})
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#064E27] mt-1">
            {statusInfo.labelEn}{' '}
            <span className="font-bn text-xl font-semibold text-[#009A3E]">
              ({statusInfo.labelBn})
            </span>
          </h1>
          <p className="text-sm text-[#064E27]/75 mt-1">{statusInfo.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {order.posReceipt && (
            <button
              type="button"
              onClick={() => setShowPosModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#D95A00] rounded-lg transition-colors min-h-[40px] cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              POS Receipt
            </button>
          )}
          {onReorderOrder && (
            <button
              type="button"
              onClick={() => onReorderOrder(order)}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#009A3E] bg-[#009A3E]/10 border border-[#009A3E]/25 rounded-lg hover:bg-[#009A3E] hover:text-white transition-colors min-h-[40px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reorder This Bazar
            </button>
          )}
          <button
            type="button"
            onClick={refreshOrder}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#064E27] bg-white border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] min-h-[40px] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href={buildWhatsAppUrl(`Assalamu Alaikum BazarBondhu! Regarding my order ${order.orderCode} (${order.customerName}).`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center px-3.5 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg min-h-[40px]"
          >
            WhatsApp Support
          </a>
          <button
            type="button"
            onClick={() => onSessionUpdate(null, null)}
            className="px-3.5 py-2.5 text-xs font-medium text-[#064E27]/70 hover:text-[#064E27] border border-[#064E27]/15 rounded-lg min-h-[40px] cursor-pointer"
          >
            Track Another
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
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

      {/* Action Panel 1: Estimate Approval */}
      {order.status === 'ESTIMATE_SENT' && (
        <section className="bg-white border-2 border-[#FF6B00] rounded-xl p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold text-[#FF6B00]">Action Required · Estimate Approval</p>
            <h2 className="text-xl font-bold text-[#064E27] mt-1">
              Review and approve your market cost estimate
            </h2>
            <p className="text-sm text-[#064E27]/75 mt-1">
              Shopping will not begin until you approve this estimate and complete full advance
              payment. Any unused advance after shopping is refunded transparently.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-[#F4FAF2] p-4 rounded-lg border border-[#064E27]/10">
            <div>
              <p className="text-xs text-[#064E27]/65">Estimated Groceries</p>
              <p className="font-mono text-lg font-bold text-[#064E27] tabular-nums">
                {formatBDT(order.pricing.estimatedGroceryCost)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#064E27]/65">Service Fee</p>
              <p className="font-mono text-lg font-bold text-[#064E27] tabular-nums">
                {formatBDT(order.pricing.serviceFee)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#064E27]/65">Delivery Fee</p>
              <p className="font-mono text-lg font-bold text-[#064E27] tabular-nums">
                {formatBDT(order.pricing.deliveryFee)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#009A3E] font-medium">Total Advance Due</p>
              <p className="font-mono text-lg font-bold text-[#009A3E] tabular-nums">
                {formatBDT(order.pricing.estimatedTotal)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleApproveEstimate}
              className="px-6 py-3 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[44px] cursor-pointer"
            >
              {actionLoading ? 'Approving...' : 'Approve Estimate & Proceed to Payment'}
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleCancelOrder}
              className="px-4 py-3 text-sm font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg min-h-[44px] cursor-pointer"
            >
              Cancel Order
            </button>
          </div>
        </section>
      )}

      {/* Action Panel 2: Full Advance Payment Submission */}
      {order.status === 'AWAITING_PAYMENT' && (
        <section className="bg-white border-2 border-[#009A3E] rounded-xl p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold text-[#009A3E]">Action Required · Full Advance Payment</p>
            <h2 className="text-xl font-bold text-[#064E27] mt-1">
              Submit advance payment of {formatBDT(order.pricing.estimatedTotal)}
            </h2>
            <p className="text-sm text-[#064E27]/75 mt-1">
              Full advance payment is required before shopping begins. Send via bKash, Nagad, Rocket,
              or Bank Transfer and submit your transaction reference below for verification.
            </p>
          </div>

          {order.payment.status === 'SUBMITTED' ? (
            <div className="p-4 rounded-lg bg-[#F4FAF2] border border-[#009A3E]/25 text-sm">
              <p className="font-semibold text-[#009A3E]">
                Payment submitted — awaiting admin verification
              </p>
              <p className="text-xs text-[#064E27]/75 mt-1 font-mono tabular-nums">
                {order.payment.method} · Amount {formatBDT(order.payment.submittedAmount || 0)} ·
                Sender {order.payment.senderNumber} · TrxID {order.payment.transactionId}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitPayment} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {order.payment.status === 'REJECTED' && (
                <div className="sm:col-span-2 lg:col-span-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  Previous payment verification failed: {order.payment.verificationNote || 'Please re-enter accurate TrxID.'}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">Method *</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                >
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                  <option value="Rocket">Rocket</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash Advance">Cash Advance</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Sender Number / Account *
                </label>
                <input
                  type="text"
                  required
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Transaction ID (TrxID) *
                </label>
                <input
                  type="text"
                  required
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g. BK9X2841AA"
                  className="w-full px-3 py-2.5 text-sm font-mono uppercase bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Amount Sent (BDT) *
                </label>
                <input
                  type="number"
                  required
                  min={order.pricing.estimatedTotal}
                  value={submittedAmount}
                  onChange={(e) => setSubmittedAmount(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-6 py-3 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[44px] cursor-pointer"
                >
                  {actionLoading ? 'Submitting Payment...' : 'Submit Advance Payment Reference'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Action Panel 3: Pending Substitution Approvals */}
      {pendingSubstitutions.length > 0 && (
        <section className="bg-white border-2 border-[#FF6B00] rounded-xl p-6 space-y-4">
          <p className="text-xs font-semibold text-[#FF6B00]">Action Required · Substitution Permission</p>
          <h2 className="text-lg font-bold text-[#064E27]">
            Your shopper proposed an alternative for unavailable item(s)
          </h2>
          <div className="space-y-3">
            {pendingSubstitutions.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="text-sm">
                  <p className="font-semibold text-[#064E27]">
                    Original: {item.name} ({item.quantity} {item.unit})
                  </p>
                  <p className="text-[#009A3E] font-medium mt-1">
                    Proposed: {item.substitutionProposal!.proposedItem} (
                    {item.substitutionProposal!.proposedQuantity}{' '}
                    {item.substitutionProposal!.proposedUnit}) —{' '}
                    <span className="font-mono tabular-nums">
                      {formatBDT(item.substitutionProposal!.proposedPrice)}
                    </span>
                  </p>
                  <p className="text-xs text-[#064E27]/70 mt-1">
                    Reason: {item.substitutionProposal!.reason}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleSubstitutionDecision(item.id, 'APPROVE')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg min-h-[38px] cursor-pointer"
                  >
                    Approve Substitute
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleSubstitutionDecision(item.id, 'REJECT')}
                    className="px-4 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg min-h-[38px] cursor-pointer"
                  >
                    Skip & Refund
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Action Panel 4: Budget Increase Request */}
      {pendingBudgetReq && (
        <section className="bg-white border-2 border-[#FF6B00] rounded-xl p-6 space-y-3">
          <p className="text-xs font-semibold text-[#FF6B00]">Action Required · Budget Approval</p>
          <h2 className="text-lg font-bold text-[#064E27]">
            Shopper requested +{formatBDT(pendingBudgetReq.additionalAmount)} budget increase
          </h2>
          <p className="text-sm text-[#064E27]/80">Reason: {pendingBudgetReq.reason}</p>
          <p className="text-xs text-[#064E27]/70 font-mono tabular-nums">
            Current approved cap: {formatBDT(order.pricing.approvedBudget)} → Proposed cap:{' '}
            {formatBDT(order.pricing.approvedBudget + pendingBudgetReq.additionalAmount)}
          </p>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleBudgetDecision('APPROVE')}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
            >
              Approve Budget Increase
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleBudgetDecision('REJECT')}
              className="px-4 py-2.5 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
            >
              Keep Original Cap
            </button>
          </div>
        </section>
      )}

      {/* Action Panel 5: Phase 3 Live Market Photo Approvals */}
      {photoApprovals.length > 0 && (
        <section className="bg-white border border-[#064E27]/15 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#009A3E] inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                Live Market Photo Approvals ({photoApprovals.length})
              </p>
              <h2 className="text-lg font-bold text-[#064E27] mt-0.5">
                Verify freshness directly from the market
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {photoApprovals.map((photo) => (
              <div
                key={photo.id}
                className="border border-[#064E27]/12 rounded-xl overflow-hidden bg-[#F4FAF2]/60 flex flex-col"
              >
                <div className="aspect-[16/10] bg-white overflow-hidden">
                  <PhotoApprovalImage
                    filename={photo.filename}
                    token={customerToken}
                    alt={photo.itemName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#064E27]">{photo.itemName}</p>
                      {(photo.weightLabel || photo.priceNote) && (
                        <p className="font-mono text-[#064E27]/75 mt-0.5">
                          {[photo.weightLabel, photo.priceNote].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <span
                      className={`font-mono font-bold text-[11px] shrink-0 ${
                        photo.status === 'APPROVED'
                          ? 'text-[#009A3E]'
                          : photo.status === 'REJECTED'
                            ? 'text-red-700'
                            : 'text-[#FF6B00]'
                      }`}
                    >
                      {photo.status}
                    </span>
                  </div>
                  {photo.caption && <p className="text-[#064E27]/80">{photo.caption}</p>}

                  {photo.status === 'PENDING' ? (
                    <div className="space-y-2 pt-2 border-t border-[#064E27]/10">
                      <input
                        type="text"
                        value={photoNotes[photo.id] || ''}
                        onChange={(e) =>
                          setPhotoNotes((prev) => ({ ...prev, [photo.id]: e.target.value }))
                        }
                        placeholder="Optional note (e.g. Please cut into medium curry pieces)"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handlePhotoDecision(photo.id, 'APPROVED')}
                          className="flex-1 py-2 px-3 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                        >
                          Approve Photo
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handlePhotoDecision(photo.id, 'REJECTED')}
                          className="py-2 px-3 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          Request Replacement
                        </button>
                      </div>
                    </div>
                  ) : (
                    photo.customerNote && (
                      <p className="p-2 rounded bg-white border border-[#064E27]/10 text-[#064E27]">
                        Your note: {photo.customerNote}
                      </p>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 10-Stage Workflow Progress */}
      {order.status !== 'CANCELLED' && (
        <section className="bg-white border border-[#064E27]/10 rounded-xl p-6">
          <h2 className="text-sm font-bold text-[#064E27] mb-4">Order Progress</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {ACTIVE_WORKFLOW_STEPS.map((step, idx) => {
              const done = idx < currentStepIdx;
              const current = idx === currentStepIdx;
              const meta = ORDER_STATUS_META[step];
              return (
                <div
                  key={step}
                  className={`p-3 rounded-lg border text-xs ${
                    current
                      ? 'border-[#009A3E] bg-[#009A3E]/8 text-[#064E27]'
                      : done
                        ? 'border-[#009A3E]/25 bg-[#F4FAF2] text-[#064E27]'
                        : 'border-[#064E27]/10 bg-white text-[#064E27]/45'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {done && <Check className="w-3.5 h-3.5 text-[#009A3E]" />}
                  </div>
                  <p className="font-semibold mt-1 leading-snug">{meta.labelEn}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Transparent Financial Summary & Grocery List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-white border border-[#064E27]/10 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#064E27]/10 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#064E27]">
                Grocery Items ({order.items.length})
              </h2>
              <span className="text-xs text-[#064E27]/65">
                Substitution rule: {order.substitutionPermission.replace(/_/g, ' ')}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#064E27]/10 bg-[#F4FAF2] text-xs text-[#064E27]/70">
                    <th className="py-3 px-4 font-semibold">Item & Preference</th>
                    <th className="py-3 px-3 font-semibold">Requested</th>
                    <th className="py-3 px-3 font-semibold text-right">Estimate</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#064E27]/10">
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#064E27]">{item.name}</p>
                        <p className="text-xs text-[#064E27]/60">
                          {item.category}
                          {item.preference ? ` · ${item.preference}` : ''}
                        </p>
                        {item.shopperNote && (
                          <p className="text-xs text-[#009A3E] mt-0.5">
                            Shopper note: {item.shopperNote}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-right tabular-nums">
                        {item.estimatedPrice > 0 ? formatBDT(item.estimatedPrice) : '—'}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-medium whitespace-nowrap">
                        {item.shoppingStatus === 'PURCHASED' && (
                          <span className="text-[#009A3E]">Purchased</span>
                        )}
                        {item.shoppingStatus === 'PENDING' && (
                          <span className="text-[#064E27]/60">Pending</span>
                        )}
                        {item.shoppingStatus === 'UNAVAILABLE' && (
                          <span className="text-red-700">Unavailable</span>
                        )}
                        {item.shoppingStatus === 'SUBSTITUTION_PROPOSED' && (
                          <span className="text-[#FF6B00]">Awaiting Approval</span>
                        )}
                        {item.shoppingStatus === 'SUBSTITUTION_APPROVED' && (
                          <span className="text-[#009A3E]">Substituted</span>
                        )}
                        {item.shoppingStatus === 'SUBSTITUTION_REJECTED' && (
                          <span className="text-[#064E27]/60">Skipped</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums whitespace-nowrap">
                        {typeof item.actualPrice === 'number' && item.actualPrice > 0 ? (
                          <div>
                            <div className="font-semibold text-[#064E27]">
                              {formatBDT(item.actualPrice)}
                            </div>
                            <div className="text-[11px] text-[#064E27]/60">
                              {item.actualQuantity} {item.actualUnit}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Market Receipts */}
          <section className="bg-white border border-[#064E27]/10 rounded-xl p-6">
            <h2 className="text-base font-bold text-[#064E27]">
              Market Shopping Receipts ({order.receipts.length})
            </h2>
            <p className="text-xs text-[#064E27]/65 mt-1">
              Every uploaded market receipt is stored transparently for your review.
            </p>
            {order.receipts.length === 0 ? (
              <p className="text-sm text-[#064E27]/60 mt-4">
                Receipts will appear here once our shopper completes your market purchases.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#064E27]/10 border border-[#064E27]/10 rounded-lg">
                {order.receipts.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-4 h-4 text-[#009A3E] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-[#064E27] truncate">{r.marketName}</p>
                        <p className="text-xs text-[#064E27]/60 font-mono tabular-nums">
                          {formatBDT(r.receiptAmount)} · {new Date(r.uploadedAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewReceipt(r)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#009A3E] border border-[#009A3E]/25 rounded-lg hover:bg-[#009A3E] hover:text-white transition-colors shrink-0 cursor-pointer"
                    >
                      View Receipt
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Transparent Financial Accounting & Timeline */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white border border-[#064E27]/15 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#064E27]">Transparent Bill</h2>
              {order.invoice?.finalized && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#009A3E] hover:underline cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Invoice
                </button>
              )}
            </div>

            {order.invoice?.finalized && (
              <p className="text-xs font-mono text-[#009A3E]">
                Invoice {order.invoice.invoiceNumber} · Finalized
              </p>
            )}

            <div className="space-y-2.5 text-sm border-t border-[#064E27]/10 pt-3">
              <div className="flex justify-between">
                <span className="text-[#064E27]/75">Estimated Groceries</span>
                <span className="font-mono tabular-nums">
                  {formatBDT(order.pricing.estimatedGroceryCost)}
                </span>
              </div>
              {order.pricing.approvedBudget > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#064E27]/75">Approved Grocery Cap</span>
                  <span className="font-mono font-semibold text-[#009A3E] tabular-nums">
                    {formatBDT(order.pricing.approvedBudget)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#064E27]/75">Service Fee</span>
                <span className="font-mono tabular-nums">{formatBDT(order.pricing.serviceFee)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#064E27]/75">Delivery Fee</span>
                <span className="font-mono tabular-nums">{formatBDT(order.pricing.deliveryFee)}</span>
              </div>
              {codFee > 0 && (
                <div className="flex justify-between text-[#FF6B00] font-medium">
                  <span>Cash on Delivery Charge</span>
                  <span className="font-mono tabular-nums">+{formatBDT(codFee)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold pt-2 border-t border-[#064E27]/10">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums">
                  {formatBDT(order.pricing.estimatedTotal)}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm border-t border-[#064E27]/10 pt-3">
              <div className="flex justify-between">
                <span className="text-[#064E27]/75">Advance Verified</span>
                <span className="font-mono font-semibold text-[#009A3E] tabular-nums">
                  {formatBDT(order.payment.verifiedAmount)}
                </span>
              </div>
              {order.pricing.actualGroceryCost > 0 && (
                <>
                  <div className="flex justify-between">
                    <span className="text-[#064E27]/75">Actual Grocery Cost</span>
                    <span className="font-mono tabular-nums">
                      {formatBDT(order.pricing.actualGroceryCost)}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold text-[#064E27]">
                    <span>Final Actual Total</span>
                    <span className="font-mono tabular-nums">
                      {formatBDT(order.pricing.actualTotal)}
                    </span>
                  </div>
                </>
              )}

              {order.pricing.unusedAdvanceRefund > 0 && (
                <div className="mt-3 p-3 rounded-lg bg-[#009A3E]/8 border border-[#009A3E]/20">
                  <div className="flex justify-between font-semibold text-[#009A3E]">
                    <span>Unused Advance Refund</span>
                    <span className="font-mono tabular-nums">
                      {formatBDT(order.pricing.unusedAdvanceRefund)}
                    </span>
                  </div>
                  <p className="text-xs text-[#064E27]/75 mt-1">
                    {order.pricing.refundStatus === 'REFUNDED'
                      ? `Refunded via ${order.pricing.refundMethod} (Ref: ${order.pricing.refundReference})`
                      : 'Pending transparent refund settlement'}
                  </p>
                </div>
              )}
            </div>
          </section>

          <section className="bg-white border border-[#064E27]/10 rounded-xl p-6">
            <h2 className="text-base font-bold text-[#064E27] mb-4">Activity Timeline</h2>
            <ol className="space-y-4">
              {[...order.timeline].reverse().map((entry, i) => (
                <li key={`${entry.timestamp}-${i}`} className="text-xs pb-3 border-b border-[#064E27]/10 last:border-b-0 last:pb-0">
                  <p className="font-semibold text-[#064E27]">
                    {ORDER_STATUS_META[entry.status]?.labelEn || entry.status}
                  </p>
                  <p className="text-[#064E27]/80 mt-0.5 leading-relaxed">{entry.note}</p>
                  <p className="text-[#064E27]/55 mt-1 font-mono tabular-nums">
                    {new Date(entry.timestamp).toLocaleString()} · {entry.actor}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <ReceiptViewerModal
        receipt={previewReceipt}
        token={customerToken}
        onClose={() => setPreviewReceipt(null)}
      />

      {showPosModal && (
        <PosThermalReceiptModal
          order={order}
          onClose={() => setShowPosModal(false)}
        />
      )}
    </div>
  );
}
