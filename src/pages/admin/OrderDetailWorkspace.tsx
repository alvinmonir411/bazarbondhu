import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileText,
  MessageCircle,
  Printer,
  Receipt,
  Trash2,
  Upload,
} from 'lucide-react';
import { PhotoApprovalImage } from '../../components/PhotoApprovalImage';
import {
  PosThermalReceiptModal,
  buildPosWhatsAppMessage,
} from '../../components/PosThermalReceiptModal';
import { ReceiptViewerModal } from '../../components/ReceiptViewer';
import { apiRequest, ApiError } from '../../lib/api';
import { buildDirectWhatsAppUrl } from '../../lib/assets';
import {
  ACTIVE_WORKFLOW_STEPS,
  COD_EXTRA_FEE,
  GROCERY_UNITS,
  ORDER_STATUS_META,
  formatBDT,
  type AdminUserPublic,
  type GroceryUnit,
  type Order,
  type OrderStatus,
  type ShoppingReceipt,
} from '../../shared/types';

interface OrderDetailWorkspaceProps {
  order: Order;
  token: string;
  adminUser: AdminUserPublic;
  onOrderUpdated: (updated: Order) => void;
  onOrderDeleted?: (orderId: string) => void;
  onBack: () => void;
}

export function OrderDetailWorkspace({
  order,
  token,
  adminUser,
  onOrderUpdated,
  onOrderDeleted,
  onBack,
}: OrderDetailWorkspaceProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<
    'workflow' | 'estimate' | 'shopping' | 'photos' | 'receipts' | 'invoice'
  >('workflow');

  // POS & Delete states
  const [showPosModal, setShowPosModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [paymentFeedback, setPaymentFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Phase 3 Photo Approval upload state
  const [photoItemId, setPhotoItemId] = useState('');
  const [photoItemName, setPhotoItemName] = useState('');
  const [photoWeightLabel, setPhotoWeightLabel] = useState('');
  const [photoPriceNote, setPhotoPriceNote] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  // Status update state
  const [nextStatus, setNextStatus] = useState<OrderStatus>(order.status);
  const [statusNote, setStatusNote] = useState('');
  const [assignedShopper, setAssignedShopper] = useState(order.assignedShopper || '');
  const [assignedRider, setAssignedRider] = useState(order.assignedRider || '');

  // Estimate builder state
  const [itemEstimates, setItemEstimates] = useState<Record<string, string>>({});
  const [serviceFee, setServiceFee] = useState(String(order.pricing.serviceFee));
  const [deliveryFee, setDeliveryFee] = useState(String(order.pricing.deliveryFee));
  const [estimateNote, setEstimateNote] = useState('');

  // Payment verification state
  const [verifyAmount, setVerifyAmount] = useState(
    String(order.payment.submittedAmount || order.pricing.estimatedTotal)
  );
  const [verifyMethod, setVerifyMethod] = useState<
    'bKash' | 'Nagad' | 'Rocket' | 'Bank Transfer' | 'Cash Advance'
  >(order.payment.method || 'bKash');
  const [verifyTrx, setVerifyTrx] = useState(order.payment.transactionId || '');
  const [verifyNote, setVerifyNote] = useState('');

  // Shopping checklist draft edits per item
  const [itemEdits, setItemEdits] = useState<
    Record<string, { qty: string; unit: GroceryUnit; price: string; note: string }>
  >({});

  // Substitution proposal drawer state
  const [subItemId, setSubItemId] = useState<string | null>(null);
  const [subName, setSubName] = useState('');
  const [subQty, setSubQty] = useState('1');
  const [subUnit, setSubUnit] = useState<GroceryUnit>('kg');
  const [subPrice, setSubPrice] = useState('');
  const [subReason, setSubReason] = useState('');

  // Budget increase request
  const [budgetAdd, setBudgetAdd] = useState('');
  const [budgetReason, setBudgetReason] = useState('');

  // Receipt upload state
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [marketName, setMarketName] = useState('');
  const [receiptAmount, setReceiptAmount] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<ShoppingReceipt | null>(null);

  // Refund settlement state
  const [refundMethod, setRefundMethod] = useState('bKash');
  const [refundRef, setRefundRef] = useState('');

  useEffect(() => {
    setNextStatus(order.status);
    setAssignedShopper(order.assignedShopper || '');
    setAssignedRider(order.assignedRider || '');
    setServiceFee(String(order.pricing.serviceFee));
    setDeliveryFee(String(order.pricing.deliveryFee));
    setVerifyAmount(String(order.payment.submittedAmount || order.pricing.estimatedTotal));
    setVerifyMethod(order.payment.method || 'bKash');
    setVerifyTrx(order.payment.transactionId || '');

    const estMap: Record<string, string> = {};
    const editMap: Record<string, { qty: string; unit: GroceryUnit; price: string; note: string }> = {};
    for (const item of order.items) {
      estMap[item.id] = String(item.estimatedPrice || '');
      editMap[item.id] = {
        qty: String(item.actualQuantity ?? item.quantity),
        unit: item.actualUnit ?? item.unit,
        price: String(item.actualPrice ?? item.estimatedPrice ?? ''),
        note: item.shopperNote || '',
      };
    }
    setItemEstimates(estMap);
    setItemEdits(editMap);
  }, [order]);

  const canManageOps = adminUser.role === 'SUPER_ADMIN' || adminUser.role === 'OPERATIONS_MANAGER';
  const canShop = canManageOps || adminUser.role === 'SHOPPER';

  const calculatedEstimatedGrocery = order.items.reduce(
    (sum, item) => sum + (Number(itemEstimates[item.id]) || 0),
    0
  );

  const runAction = async <T,>(fn: () => Promise<T>, successMsg: string, onSuccess?: (d: T) => void) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await fn();
      onSuccess?.(result);
      setNotice(successMsg);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/status`, {
          method: 'PATCH',
          token,
          body: {
            status: nextStatus,
            note: statusNote,
            assignedShopper,
            assignedRider,
          },
        }),
      `Order moved to ${ORDER_STATUS_META[nextStatus].labelEn}.`,
      (res) => {
        setStatusNote('');
        onOrderUpdated(res.order);
      }
    );
  };

  const handleSendEstimate = (e: React.FormEvent) => {
    e.preventDefault();
    const itemPayload = order.items.map((i) => ({
      itemId: i.id,
      estimatedPrice: Number(itemEstimates[i.id]) || 0,
    }));
    const groceryTotal =
      calculatedEstimatedGrocery > 0 ? calculatedEstimatedGrocery : order.estimatedBudget;

    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/estimate`, {
          method: 'POST',
          token,
          body: {
            itemEstimates: itemPayload,
            estimatedGroceryCost: groceryTotal,
            serviceFee: Number(serviceFee) || 0,
            deliveryFee: Number(deliveryFee) || 0,
            note: estimateNote,
          },
        }),
      'Transparent estimate sent to customer for approval.',
      (res) => {
        setEstimateNote('');
        onOrderUpdated(res.order);
      }
    );
  };

  const handleConfirmAndGeneratePos = () => {
    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/confirm-pos`, {
          method: 'POST',
          token,
          body: { defaultPaperSize: order.posReceipt?.defaultPaperSize || '80mm' },
        }),
      'Order confirmed and POS thermal receipt generated automatically!',
      (res) => {
        onOrderUpdated(res.order);
        setShowPosModal(true);
      }
    );
  };

  const handleDeleteOrder = () => {
    runAction(
      () =>
        apiRequest<{ ok: boolean }>(`/api/admin/orders/${order.id}`, {
          method: 'DELETE',
          token,
        }),
      `Order ${order.orderCode} deleted permanently.`,
      () => {
        setConfirmDelete(false);
        if (onOrderDeleted) {
          onOrderDeleted(order.id);
        } else {
          onBack();
        }
      }
    );
  };

  const handleVerifyPayment = async (decision: 'VERIFY' | 'REJECT') => {
    setBusy(true);
    setError(null);
    setNotice(null);
    setPaymentFeedback(null);
    try {
      const parsedAmount =
        Number(verifyAmount) || order.payment.submittedAmount || order.pricing.estimatedTotal || 0;
      const res = await apiRequest<{ order: Order }>(
        `/api/admin/orders/${order.id}/verify-payment`,
        {
          method: 'POST',
          token,
          body: {
            decision,
            verifiedAmount: decision === 'VERIFY' ? parsedAmount : 0,
            method: verifyMethod,
            transactionId: verifyTrx.trim(),
            verificationNote: verifyNote.trim(),
          },
        }
      );
      setVerifyNote('');
      onOrderUpdated(res.order);
      const msg =
        decision === 'VERIFY'
          ? `Full advance payment verified (${formatBDT(res.order.payment.verifiedAmount)}). Order is now ready for shopping & POS receipt generated.`
          : 'Payment reference marked as rejected. Customer has been prompted to resubmit.';
      setNotice(msg);
      setPaymentFeedback({ type: 'success', text: msg });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Payment action failed.';
      setError(msg);
      setPaymentFeedback({ type: 'error', text: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoFile) {
      setError('Select a fresh market photo (JPG, PNG, or WEBP) first.');
      return;
    }
    const chosenItem = order.items.find((i) => i.id === photoItemId);
    const resolvedName = (photoItemName.trim() || chosenItem?.name || '').trim();
    if (!resolvedName) {
      setError('Select an order item or enter the product name.');
      return;
    }
    const fd = new FormData();
    fd.append('file', photoFile);
    if (chosenItem) fd.append('itemId', chosenItem.id);
    fd.append('itemName', resolvedName);
    fd.append('weightLabel', photoWeightLabel.trim());
    fd.append('priceNote', photoPriceNote.trim());
    fd.append('caption', photoCaption.trim());

    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/photos`, {
          method: 'POST',
          token,
          body: fd,
          isFormData: true,
        }),
      'Live market photo uploaded for customer approval.',
      (res) => {
        setPhotoFile(null);
        setPhotoItemId('');
        setPhotoItemName('');
        setPhotoWeightLabel('');
        setPhotoPriceNote('');
        setPhotoCaption('');
        onOrderUpdated(res.order);
      }
    );
  };

  const handleSaveItemPurchase = (
    itemId: string,
    shoppingStatus: 'PENDING' | 'PURCHASED' | 'UNAVAILABLE' | 'SUBSTITUTION_APPROVED'
  ) => {
    const draft = itemEdits[itemId];
    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/items/${itemId}`, {
          method: 'PATCH',
          token,
          body: {
            shoppingStatus,
            actualQuantity: Number(draft?.qty) || 0,
            actualUnit: draft?.unit || 'kg',
            actualPrice: shoppingStatus === 'UNAVAILABLE' || shoppingStatus === 'PENDING' ? 0 : Number(draft?.price) || 0,
            shopperNote: draft?.note || '',
          },
        }),
      'Shopping checklist item updated.',
      (res) => onOrderUpdated(res.order)
    );
  };

  const handleProposeSubstitution = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subItemId) return;
    runAction(
      () =>
        apiRequest<{ order: Order }>(
          `/api/admin/orders/${order.id}/items/${subItemId}/propose-substitution`,
          {
            method: 'POST',
            token,
            body: {
              proposedItem: subName,
              proposedQuantity: Number(subQty) || 1,
              proposedUnit: subUnit,
              proposedPrice: Number(subPrice) || 0,
              reason: subReason,
            },
          }
        ),
      'Substitution proposal recorded.',
      (res) => {
        setSubItemId(null);
        setSubName('');
        setSubPrice('');
        setSubReason('');
        onOrderUpdated(res.order);
      }
    );
  };

  const handleRequestBudgetIncrease = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/request-budget-increase`, {
          method: 'POST',
          token,
          body: {
            additionalAmount: Number(budgetAdd) || 0,
            reason: budgetReason,
          },
        }),
      'Budget increase request sent to customer for approval.',
      (res) => {
        setBudgetAdd('');
        setBudgetReason('');
        onOrderUpdated(res.order);
      }
    );
  };

  const handleUploadReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptFile) {
      setError('Select a receipt image or PDF file first.');
      return;
    }
    const fd = new FormData();
    fd.append('receipt', receiptFile);
    fd.append('marketName', marketName);
    fd.append('receiptAmount', receiptAmount || '0');

    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/receipts`, {
          method: 'POST',
          token,
          body: fd,
          isFormData: true,
        }),
      'Market receipt uploaded and linked to order.',
      (res) => {
        setReceiptFile(null);
        setMarketName('');
        setReceiptAmount('');
        onOrderUpdated(res.order);
      }
    );
  };

  const handleDeleteReceipt = (receiptId: string) => {
    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/receipts/${receiptId}`, {
          method: 'DELETE',
          token,
        }),
      'Receipt removed.',
      (res) => onOrderUpdated(res.order)
    );
  };

  const handleGenerateInvoice = () => {
    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/invoice`, {
          method: 'POST',
          token,
        }),
      'Final transparent invoice generated.',
      (res) => onOrderUpdated(res.order)
    );
  };

  const handleRecordRefund = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(
      () =>
        apiRequest<{ order: Order }>(`/api/admin/orders/${order.id}/refund`, {
          method: 'POST',
          token,
          body: { refundMethod, refundReference: refundRef },
        }),
      'Unused advance refund recorded transparently.',
      (res) => {
        setRefundRef('');
        onOrderUpdated(res.order);
      }
    );
  };

  const statusMeta = ORDER_STATUS_META[order.status];
  const isCod = order.paymentPreference === 'CASH_ON_DELIVERY';
  const codFee = order.pricing.codFee ?? (isCod ? COD_EXTRA_FEE : 0);
  const photoApprovals = order.photoApprovals || [];
  const budgetRemaining =
    order.pricing.approvedBudget > 0
      ? order.pricing.approvedBudget - order.pricing.actualGroceryCost
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#064E27]/12">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#064E27]/70 hover:text-[#064E27] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Orders List
          </button>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-2xl font-bold font-mono text-[#064E27] tabular-nums">
              {order.orderCode}
            </h2>
            <span className="text-sm font-semibold text-[#009A3E]">{statusMeta.labelEn}</span>
            <span className="text-xs font-semibold text-[#FF6B00]">
              · {isCod ? `Cash on Delivery (+${formatBDT(codFee)})` : 'Advance Payment'}
            </span>
            <span className="text-xs text-[#064E27]/60">
              · {order.serviceType.replace(/_/g, ' ')} · Delivery {order.deliveryDate} ({order.eveningSlot})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageOps && (
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmAndGeneratePos}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#D95A00] disabled:opacity-60 rounded-lg whitespace-nowrap min-h-[38px] cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              {order.posReceipt ? 'Re-confirm & POS' : 'Confirm Order & Auto POS'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPosModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#064E27] bg-white hover:bg-[#F4FAF2] border border-[#064E27]/20 rounded-lg whitespace-nowrap min-h-[38px] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#009A3E]" />
            POS Slip (80mm/58mm)
          </button>
          <a
            href={buildDirectWhatsAppUrl(
              order.whatsapp || order.phone,
              `Assalamu Alaikum ${order.customerName}, this is BazarBondhu regarding your order ${order.orderCode}.`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg whitespace-nowrap min-h-[38px]"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </a>
          {canManageOps && (
            confirmDelete ? (
              <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                <span className="text-[11px] font-semibold text-red-800">Delete?</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDeleteOrder}
                  className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1 text-[11px] font-medium text-[#064E27] hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg whitespace-nowrap min-h-[38px] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Order
              </button>
            )
          )}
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

      {/* Customer & Financial Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#064E27]/10 rounded-xl p-5 text-sm space-y-1.5">
          <p className="text-xs font-medium text-[#009A3E]">Customer & Delivery Address</p>
          <p className="font-bold text-[#064E27]">{order.customerName}</p>
          <p className="font-mono text-xs text-[#064E27]/80 tabular-nums">
            Phone: {order.phone} · WA: {order.whatsapp}
          </p>
          <p className="text-xs text-[#064E27]/75 leading-relaxed">
            {order.address.building}, {order.address.floor}, Road {order.address.road},{' '}
            {order.address.block}, {order.address.area}
          </p>
          <p className="text-xs text-[#064E27]/65">{order.address.fullAddress}</p>
        </div>

        <div className="bg-white border border-[#064E27]/10 rounded-xl p-5 text-sm space-y-1.5">
          <p className="text-xs font-medium text-[#009A3E]">Preferences & Rules</p>
          <p className="text-xs text-[#064E27]">
            <span className="font-semibold">Substitution:</span>{' '}
            {order.substitutionPermission.replace(/_/g, ' ')}
          </p>
          <p className="text-xs text-[#064E27]">
            <span className="font-semibold">Customer Target Budget:</span>{' '}
            <span className="font-mono tabular-nums">{formatBDT(order.estimatedBudget)}</span>
          </p>
          <p className="text-xs text-[#064E27]/75">
            <span className="font-semibold text-[#064E27]">Preferences:</span>{' '}
            {order.preferences || 'None specified'}
          </p>
          {order.additionalNotes && (
            <p className="text-xs text-[#064E27]/75">
              <span className="font-semibold text-[#064E27]">Notes:</span> {order.additionalNotes}
            </p>
          )}
        </div>

        <div className="bg-white border border-[#064E27]/10 rounded-xl p-5 text-xs space-y-2">
          <p className="font-medium text-[#009A3E]">Live Accounting</p>
          <div className="flex justify-between">
            <span className="text-[#064E27]/70">Payment Mode</span>
            <span className="font-semibold text-[#064E27]">
              {isCod ? `COD (+${formatBDT(codFee)})` : 'Full Advance (+৳0)'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#064E27]/70">Estimate Approved</span>
            <span className="font-semibold text-[#064E27]">
              {order.pricing.estimateApprovedByCustomer ? 'Yes' : 'Not yet'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#064E27]/70">Advance Verified</span>
            <span className="font-mono font-semibold text-[#009A3E] tabular-nums">
              {formatBDT(order.payment.verifiedAmount)} ({order.payment.status})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#064E27]/70">Approved Grocery Cap</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatBDT(order.pricing.approvedBudget)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#064E27]/70">Actual Grocery Spent</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatBDT(order.pricing.actualGroceryCost)}
            </span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-[#064E27]/10">
            <span className="font-semibold text-[#064E27]">Unused Advance Refund</span>
            <span className="font-mono font-bold text-[#FF6B00] tabular-nums">
              {formatBDT(order.pricing.unusedAdvanceRefund)} ({order.pricing.refundStatus})
            </span>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#064E27]/12 rounded-xl w-fit">
        {[
          { id: 'workflow' as const, label: 'Workflow & Payment' },
          { id: 'estimate' as const, label: 'Estimate & Fees' },
          { id: 'shopping' as const, label: `Shopping Checklist (${order.items.length})` },
          { id: 'photos' as const, label: `Photo Approvals (${photoApprovals.length})` },
          { id: 'receipts' as const, label: `Receipts (${order.receipts.length})` },
          { id: 'invoice' as const, label: 'Invoice & Refund' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeSubTab === tab.id
                ? 'bg-[#064E27] text-white'
                : 'text-[#064E27]/70 hover:text-[#064E27] hover:bg-[#F4FAF2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: WORKFLOW & PAYMENT VERIFICATION */}
      {activeSubTab === 'workflow' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={handleStatusSubmit}
              className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-[#064E27]">
                Update Order Workflow & Assignments
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Order Status
                  </label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  >
                    {ACTIVE_WORKFLOW_STEPS.map((s) => (
                      <option key={s} value={s}>
                        {ORDER_STATUS_META[s].labelEn} ({s})
                      </option>
                    ))}
                    <option value="CANCELLED">Cancelled (CANCELLED)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Assigned Shopper
                  </label>
                  <input
                    type="text"
                    value={assignedShopper}
                    onChange={(e) => setAssignedShopper(e.target.value)}
                    placeholder="e.g. Kamal Uddin"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Assigned Delivery Rider
                  </label>
                  <input
                    type="text"
                    value={assignedRider}
                    onChange={(e) => setAssignedRider(e.target.value)}
                    placeholder="e.g. Rafiqul Islam"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Timeline Update Note (Visible to customer)
                  </label>
                  <input
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Optional note about this stage transition"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[40px] cursor-pointer"
              >
                Save Status Update
              </button>
            </form>

            {/* Manual Advance Payment Verification */}
            {canManageOps && (
              <div className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#064E27]">
                    Manual Advance Payment Verification
                  </h3>
                  <span className="text-xs font-mono font-semibold text-[#009A3E]">
                    Status: {order.payment.status}
                  </span>
                </div>

                {order.payment.status === 'SUBMITTED' && (
                  <div className="p-3.5 rounded-lg bg-[#FF6B00]/10 border border-[#FF6B00]/30 text-xs text-[#064E27]">
                    Customer submitted{' '}
                    <strong className="font-mono">
                      {formatBDT(order.payment.submittedAmount || 0)}
                    </strong>{' '}
                    via <strong>{order.payment.method}</strong> from{' '}
                    <span className="font-mono">{order.payment.senderNumber}</span> · TrxID:{' '}
                    <strong className="font-mono">{order.payment.transactionId}</strong>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                      Payment Method
                    </label>
                    <select
                      value={verifyMethod}
                      onChange={(e) => setVerifyMethod(e.target.value as typeof verifyMethod)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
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
                      Transaction Reference
                    </label>
                    <input
                      type="text"
                      value={verifyTrx}
                      onChange={(e) => setVerifyTrx(e.target.value)}
                      placeholder="TrxID"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                      Verified Amount (Min {formatBDT(order.pricing.estimatedTotal)})
                    </label>
                    <input
                      type="number"
                      value={verifyAmount}
                      onChange={(e) => setVerifyAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Verification note (required if rejecting)"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                    />
                  </div>
                </div>

                {isCod && (
                  <div className="p-3 rounded-lg bg-[#FF6B00]/10 border border-[#FF6B00]/30 text-xs text-[#064E27]">
                    <strong>Cash on Delivery Selected (+{formatBDT(codFee)}):</strong> This order
                    carries a +{formatBDT(codFee)} COD handling charge. You can confirm & start
                    shopping right away, or record any advance/cash received below.
                  </div>
                )}

                {paymentFeedback && (
                  <div
                    role="alert"
                    className={`p-3 rounded-lg text-xs border ${
                      paymentFeedback.type === 'success'
                        ? 'bg-[#009A3E]/10 border-[#009A3E]/25 text-[#064E27]'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {paymentFeedback.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPayment('VERIFY')}
                    className="px-4 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[40px] cursor-pointer"
                  >
                    {busy ? 'Processing...' : 'Verify Full Advance Payment'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPayment('REJECT')}
                    className="px-4 py-2.5 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:opacity-60 rounded-lg min-h-[40px] cursor-pointer"
                  >
                    Reject Payment Reference
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Timeline */}
          <div className="lg:col-span-5 bg-white border border-[#064E27]/10 rounded-xl p-6">
            <h3 className="text-base font-bold text-[#064E27] mb-4">Order Audit Timeline</h3>
            <ol className="space-y-4 max-h-[520px] overflow-auto pr-1">
              {[...order.timeline].reverse().map((t, idx) => (
                <li
                  key={`${t.timestamp}-${idx}`}
                  className="text-xs pb-3 border-b border-[#064E27]/10 last:border-b-0"
                >
                  <p className="font-semibold text-[#064E27]">
                    {ORDER_STATUS_META[t.status]?.labelEn || t.status}
                  </p>
                  <p className="text-[#064E27]/80 mt-0.5 leading-relaxed">{t.note}</p>
                  <p className="text-[#064E27]/55 mt-1 font-mono tabular-nums">
                    {new Date(t.timestamp).toLocaleString()} · {t.actor}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* TAB 2: ESTIMATE & FEES */}
      {activeSubTab === 'estimate' && (
        <form
          onSubmit={handleSendEstimate}
          className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-5"
        >
          <div>
            <h3 className="text-base font-bold text-[#064E27]">
              Itemized Market Estimate & Fee Setup
            </h3>
            <p className="text-xs text-[#064E27]/65 mt-0.5">
              Set current Dhaka market price estimates for each item, confirm service and delivery
              fees, and send to the customer for approval.
            </p>
          </div>

          <div className="overflow-x-auto border border-[#064E27]/10 rounded-lg">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F4FAF2] border-b border-[#064E27]/10 text-xs text-[#064E27]/70">
                  <th className="py-2.5 px-4">Item</th>
                  <th className="py-2.5 px-3">Qty & Unit</th>
                  <th className="py-2.5 px-3">Customer Preference</th>
                  <th className="py-2.5 px-4 text-right">Estimated Cost (BDT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#064E27]/10">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4 font-medium text-[#064E27]">
                      {item.name}
                      <span className="block text-xs text-[#064E27]/55 font-normal">
                        {item.category}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#064E27]/70">
                      {item.preference || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <input
                        type="number"
                        min={0}
                        disabled={!canManageOps}
                        value={itemEstimates[item.id] ?? ''}
                        onChange={(e) =>
                          setItemEstimates((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="0"
                        className="w-28 px-2.5 py-1.5 text-sm font-mono text-right tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 bg-[#F4FAF2] p-4 rounded-xl border border-[#064E27]/10">
            <div>
              <p className="text-xs text-[#064E27]/70">Estimated Groceries Sum</p>
              <p className="font-mono text-lg font-bold text-[#064E27] mt-1 tabular-nums">
                {formatBDT(calculatedEstimatedGrocery)}
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Service Fee (BDT)
              </label>
              <input
                type="number"
                min={0}
                disabled={!canManageOps}
                value={serviceFee}
                onChange={(e) => setServiceFee(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                Delivery Fee (BDT)
              </label>
              <input
                type="number"
                min={0}
                disabled={!canManageOps}
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
              />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#009A3E]">
                {isCod ? `Total w/ COD (+${formatBDT(codFee)})` : 'Total Advance Quote'}
              </p>
              <p className="font-mono text-lg font-bold text-[#009A3E] mt-1 tabular-nums">
                {formatBDT(
                  calculatedEstimatedGrocery +
                    (Number(serviceFee) || 0) +
                    (Number(deliveryFee) || 0) +
                    codFee
                )}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
              Note to Customer (Optional)
            </label>
            <input
              type="text"
              disabled={!canManageOps}
              value={estimateNote}
              onChange={(e) => setEstimateNote(e.target.value)}
              placeholder="e.g. Today's fresh Rui fish rate is around ৳380/kg at Meradia Bazar."
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
            />
          </div>

          {canManageOps && (
            <button
              type="submit"
              disabled={busy}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[42px] cursor-pointer"
            >
              Send Estimate to Customer
            </button>
          )}
        </form>
      )}

      {/* TAB 3: SHOPPING CHECKLIST & SUBSTITUTIONS */}
      {activeSubTab === 'shopping' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#064E27]/10 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm">
              <p className="font-bold text-[#064E27]">Budget Guardrail Monitor</p>
              <p className="text-xs text-[#064E27]/70 mt-0.5 font-mono tabular-nums">
                Approved Grocery Cap: {formatBDT(order.pricing.approvedBudget)} · Spent So Far:{' '}
                {formatBDT(order.pricing.actualGroceryCost)} · Remaining:{' '}
                <span className={budgetRemaining < 0 ? 'text-red-700 font-bold' : 'text-[#009A3E] font-bold'}>
                  {formatBDT(budgetRemaining)}
                </span>
              </p>
            </div>

            {canShop && (
              <form onSubmit={handleRequestBudgetIncrease} className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={10}
                  required
                  value={budgetAdd}
                  onChange={(e) => setBudgetAdd(e.target.value)}
                  placeholder="+BDT"
                  className="w-24 px-2.5 py-2 text-xs font-mono bg-white border border-[#064E27]/15 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={budgetReason}
                  onChange={(e) => setBudgetReason(e.target.value)}
                  placeholder="Reason for budget increase"
                  className="w-52 px-2.5 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3.5 py-2 text-xs font-semibold text-[#064E27] bg-[#FF6B00]/15 hover:bg-[#FF6B00] hover:text-white rounded-lg transition-colors cursor-pointer"
                >
                  Request Budget Approval
                </button>
              </form>
            )}
          </div>

          <div className="space-y-3">
            {order.items.map((item) => {
              const edit = itemEdits[item.id] || {
                qty: String(item.quantity),
                unit: item.unit,
                price: String(item.actualPrice ?? ''),
                note: item.shopperNote || '',
              };
              const isProposing = subItemId === item.id;
              return (
                <div
                  key={item.id}
                  className="bg-white border border-[#064E27]/10 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-bold text-[#064E27]">
                        {item.name}{' '}
                        <span className="font-mono text-xs font-normal text-[#064E27]/65">
                          (Req: {item.quantity} {item.unit} · Est: {formatBDT(item.estimatedPrice)})
                        </span>
                      </p>
                      <p className="text-xs text-[#064E27]/65 mt-0.5">
                        {item.category}
                        {item.preference ? ` · Preference: ${item.preference}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-[#009A3E]">
                      {item.shoppingStatus}
                    </span>
                  </div>

                  {item.substitutionProposal && (
                    <div className="p-3 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10 text-xs text-[#064E27]">
                      Substitution: <strong>{item.substitutionProposal.proposedItem}</strong> (
                      {item.substitutionProposal.proposedQuantity}{' '}
                      {item.substitutionProposal.proposedUnit} ·{' '}
                      {formatBDT(item.substitutionProposal.proposedPrice)}) —{' '}
                      {item.substitutionProposal.reason}
                    </div>
                  )}

                  {canShop && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-2 border-t border-[#064E27]/10">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-[#064E27]/70 mb-1">
                          Actual Qty
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={edit.qty}
                          onChange={(e) =>
                            setItemEdits((prev) => ({
                              ...prev,
                              [item.id]: { ...edit, qty: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-[#064E27]/70 mb-1">
                          Unit
                        </label>
                        <select
                          value={edit.unit}
                          onChange={(e) =>
                            setItemEdits((prev) => ({
                              ...prev,
                              [item.id]: { ...edit, unit: e.target.value as GroceryUnit },
                            }))
                          }
                          className="w-full px-2.5 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                        >
                          {GROCERY_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-[#064E27]/70 mb-1">
                          Actual Price (BDT)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={edit.price}
                          onChange={(e) =>
                            setItemEdits((prev) => ({
                              ...prev,
                              [item.id]: { ...edit, price: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-[#064E27]/70 mb-1">
                          Shopper Note
                        </label>
                        <input
                          type="text"
                          value={edit.note}
                          onChange={(e) =>
                            setItemEdits((prev) => ({
                              ...prev,
                              [item.id]: { ...edit, note: e.target.value },
                            }))
                          }
                          placeholder="Fresh deshi batch"
                          className="w-full px-2.5 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3 flex flex-wrap gap-1.5 justify-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveItemPurchase(item.id, 'PURCHASED')}
                          className="px-3 py-2 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                        >
                          Purchased
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveItemPurchase(item.id, 'UNAVAILABLE')}
                          className="px-2.5 py-2 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          Unavailable
                        </button>
                        {order.substitutionPermission !== 'NO_SUBSTITUTION' && (
                          <button
                            type="button"
                            onClick={() => setSubItemId(isProposing ? null : item.id)}
                            className="px-2.5 py-2 text-xs font-semibold text-[#064E27] border border-[#064E27]/20 hover:bg-[#F4FAF2] rounded-lg cursor-pointer"
                          >
                            Substitute
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {isProposing && (
                    <form
                      onSubmit={handleProposeSubstitution}
                      className="mt-3 p-4 rounded-lg bg-[#F4FAF2] border border-[#FF6B00]/40 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                    >
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-[#064E27] mb-1">
                          Proposed Alternative *
                        </label>
                        <input
                          type="text"
                          required
                          value={subName}
                          onChange={(e) => setSubName(e.target.value)}
                          placeholder="e.g. Katla Fish (Fresh)"
                          className="w-full px-2.5 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-[#064E27] mb-1">Qty</label>
                        <input
                          type="number"
                          step="any"
                          required
                          value={subQty}
                          onChange={(e) => setSubQty(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-[#064E27] mb-1">Unit</label>
                        <select
                          value={subUnit}
                          onChange={(e) => setSubUnit(e.target.value as GroceryUnit)}
                          className="w-full px-2.5 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                        >
                          {GROCERY_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-[#064E27] mb-1">
                          Price (BDT)
                        </label>
                        <input
                          type="number"
                          required
                          value={subPrice}
                          onChange={(e) => setSubPrice(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#D95A00] rounded-lg cursor-pointer"
                        >
                          Send
                        </button>
                      </div>
                      <div className="sm:col-span-12">
                        <input
                          type="text"
                          required
                          value={subReason}
                          onChange={(e) => setSubReason(e.target.value)}
                          placeholder="Reason (e.g. Requested fish unavailable at Meradia morning market)"
                          className="w-full px-2.5 py-2 text-xs bg-white border border-[#064E27]/15 rounded-lg"
                        />
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3B: PHASE 3 PHOTO APPROVALS & WHATSAPP UPDATES */}
      {activeSubTab === 'photos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            {canShop && (
              <form
                onSubmit={handleUploadPhoto}
                className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-[#009A3E]" />
                  <h3 className="text-base font-bold text-[#064E27]">
                    Send Live Market Photo for Approval
                  </h3>
                </div>
                <p className="text-xs text-[#064E27]/65 leading-relaxed">
                  Upload a photo of fresh fish, meat, or vegetables from the market. Customer sees it
                  instantly in their Order Tracker & Dashboard to Approve or Request Replacement.
                </p>

                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Link to Order Item (Optional)
                  </label>
                  <select
                    value={photoItemId}
                    onChange={(e) => {
                      setPhotoItemId(e.target.value);
                      const found = order.items.find((i) => i.id === e.target.value);
                      if (found) setPhotoItemName(found.name);
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  >
                    <option value="">-- Select item or type below --</option>
                    {order.items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({it.quantity} {it.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Product / Fish / Produce Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={photoItemName}
                    onChange={(e) => setPhotoItemName(e.target.value)}
                    placeholder="e.g. Fresh River Rui Fish (Deshi)"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                      Weight / Size
                    </label>
                    <input
                      type="text"
                      value={photoWeightLabel}
                      onChange={(e) => setPhotoWeightLabel(e.target.value)}
                      placeholder="e.g. 1.6 kg whole"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                      Quoted Rate
                    </label>
                    <input
                      type="text"
                      value={photoPriceNote}
                      onChange={(e) => setPhotoPriceNote(e.target.value)}
                      placeholder="e.g. ৳390/kg"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Shopper Caption
                  </label>
                  <input
                    type="text"
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="e.g. Just arrived at Meradia Fish Bazar, gills bright red."
                    className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                    Fresh Market Photo (JPG / PNG / WEBP) *
                  </label>
                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-[#064E27]/80 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#F4FAF2] file:text-[#009A3E] hover:file:bg-[#009A3E]/10"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[42px] cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Send Photo to Customer
                </button>
              </form>
            )}

            {/* Quick 1-Click Bilingual WhatsApp Status Updates */}
            <div className="bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-3">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#009A3E]" />
                <h3 className="text-base font-bold text-[#064E27]">
                  1-Click WhatsApp Customer Updates
                </h3>
              </div>
              <p className="text-xs text-[#064E27]/65">
                Send structured Bangla + English status updates directly to {order.customerName} (
                <span className="font-mono">{order.whatsapp || order.phone}</span>).
              </p>
              <div className="grid grid-cols-1 gap-2">
                {[
                  {
                    label: 'Share POS Thermal Receipt Summary',
                    msg: buildPosWhatsAppMessage(order),
                  },
                  {
                    label: 'Estimate Ready for Approval',
                    msg: `আসসালামু আলাইকুম ${order.customerName},\nআপনার BazarBondhu অর্ডার ${order.orderCode}-এর বাজারদর আনুমানিক হিসাব প্রস্তুত হয়েছে।\nমোট আনুমানিক বিল: ${formatBDT(order.pricing.estimatedTotal)}${isCod ? ` (COD চার্জ +${formatBDT(codFee)} সহ)` : ''}।\nঅনুগ্রহ করে আপনার Order Tracker থেকে অনুমোদন করুন।`,
                  },
                  {
                    label: 'Live Market Photo Uploaded',
                    msg: `আসসালামু আলাইকুম ${order.customerName},\nবাজার থেকে আপনার পণ্যের তাজা ছবি (${order.orderCode}) আপলোড করা হয়েছে। অনুগ্রহ করে Order Tracker বা My Dashboard-এ দেখে Approve করুন।`,
                  },
                  {
                    label: 'Shopping Completed & Packing',
                    msg: `আসসালামু আলাইকুম ${order.customerName},\nআপনার অর্ডার ${order.orderCode}-এর বাজার কেনাকাটা সম্পন্ন হয়েছে। মূল বাজার রসিদ আপলোড করা হয়েছে এবং সন্ধ্যায় (${order.eveningSlot}) ডেলিভারি করা হবে।`,
                  },
                  {
                    label: 'Out for Evening Delivery',
                    msg: `আসসালামু আলাইকুম ${order.customerName},\nআমাদের রাইডার${order.assignedRider ? ` (${order.assignedRider})` : ''} আপনার বাজার (${order.orderCode}) নিয়ে ${order.address.block}, South Banasree-এর পথে রওনা হয়েছে।`,
                  },
                ].map((tpl) => (
                  <a
                    key={tpl.label}
                    href={buildDirectWhatsAppUrl(order.whatsapp || order.phone, tpl.msg)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#064E27] bg-[#F4FAF2] hover:bg-[#009A3E] hover:text-white border border-[#064E27]/10 rounded-lg transition-colors"
                  >
                    <span>{tpl.label}</span>
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-[#064E27]">
              Uploaded Market Photos ({photoApprovals.length})
            </h3>
            {photoApprovals.length === 0 ? (
              <p className="text-sm text-[#064E27]/60">
                No market photos uploaded yet. Use the form on the left to share live fish, meat, or
                produce photos before finalizing purchases.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {photoApprovals.map((p) => (
                  <div
                    key={p.id}
                    className="border border-[#064E27]/12 rounded-xl overflow-hidden bg-[#F4FAF2]/60 flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-white overflow-hidden">
                      <PhotoApprovalImage
                        filename={p.filename}
                        token={token}
                        alt={p.itemName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-[#064E27] text-sm">{p.itemName}</p>
                        <span
                          className={`font-mono font-bold text-[11px] shrink-0 ${
                            p.status === 'APPROVED'
                              ? 'text-[#009A3E]'
                              : p.status === 'REJECTED'
                                ? 'text-red-700'
                                : 'text-[#FF6B00]'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      {(p.weightLabel || p.priceNote) && (
                        <p className="font-mono text-[#064E27]/75">
                          {[p.weightLabel, p.priceNote].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {p.caption && <p className="text-[#064E27]/75">{p.caption}</p>}
                      {p.customerNote && (
                        <p className="p-2 rounded bg-white border border-[#064E27]/10 text-[#064E27]">
                          <strong>Customer note:</strong> {p.customerNote}
                        </p>
                      )}
                      <p className="text-[11px] text-[#064E27]/50 font-mono">
                        By {p.uploadedBy} · {new Date(p.uploadedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SHOPPING RECEIPTS */}
      {activeSubTab === 'receipts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canShop && (
            <form
              onSubmit={handleUploadReceipt}
              className="lg:col-span-5 bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-[#064E27]">Upload Market Receipt</h3>
              <p className="text-xs text-[#064E27]/65">
                Upload JPG, PNG, WEBP, or PDF market slips (max 5 MB). Customers can view these
                receipts on their order tracking page.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Market / Vendor Name *
                </label>
                <input
                  type="text"
                  required
                  value={marketName}
                  onChange={(e) => setMarketName(e.target.value)}
                  placeholder="e.g. Meradia Kacha Bazar — Fish Stall #4"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Receipt Amount (BDT) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={receiptAmount}
                  onChange={(e) => setReceiptAmount(e.target.value)}
                  placeholder="e.g. 640"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#064E27]/15 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Receipt File (JPG / PNG / WEBP / PDF) *
                </label>
                <input
                  type="file"
                  required
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-[#064E27]/80 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#F4FAF2] file:text-[#009A3E] hover:file:bg-[#009A3E]/10"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg min-h-[42px] cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Upload Shopping Receipt
              </button>
            </form>
          )}

          <div className="lg:col-span-7 bg-white border border-[#064E27]/10 rounded-xl p-6">
            <h3 className="text-base font-bold text-[#064E27] mb-4">
              Uploaded Receipts ({order.receipts.length})
            </h3>
            {order.receipts.length === 0 ? (
              <p className="text-sm text-[#064E27]/60">
                No receipts uploaded for this order yet.
              </p>
            ) : (
              <div className="divide-y divide-[#064E27]/10 border border-[#064E27]/10 rounded-lg">
                {order.receipts.map((r) => (
                  <div key={r.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-4 h-4 text-[#009A3E] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#064E27] truncate">
                          {r.marketName}
                        </p>
                        <p className="text-xs text-[#064E27]/60 font-mono tabular-nums">
                          {formatBDT(r.receiptAmount)} · Uploaded by {r.uploadedBy}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewReceipt(r)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#009A3E] border border-[#009A3E]/25 rounded-lg hover:bg-[#009A3E] hover:text-white cursor-pointer"
                      >
                        View
                      </button>
                      {canShop && (
                        <button
                          type="button"
                          aria-label="Delete receipt"
                          onClick={() => handleDeleteReceipt(r.id)}
                          className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: FINAL INVOICE & REFUND */}
      {activeSubTab === 'invoice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#064E27]/15 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#064E27]/15">
              <div>
                <h3 className="text-xl font-bold text-[#064E27]">
                  BazarBondhu · <span className="font-bn">বাজারবন্ধু</span>
                </h3>
                <p className="text-xs text-[#064E27]/65 mt-0.5">
                  Personal Grocery Shopping Transparent Invoice · South Banasree, Dhaka
                </p>
              </div>
              <div className="text-right font-mono text-xs">
                <p className="font-bold text-[#064E27]">
                  {order.invoice?.invoiceNumber || `DRAFT-${order.orderCode}`}
                </p>
                <p className="text-[#064E27]/65">Order: {order.orderCode}</p>
                <p className="text-[#064E27]/65">Date: {order.deliveryDate}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-semibold text-[#064E27]">Billed To:</p>
                <p className="text-[#064E27]/80 mt-0.5">{order.customerName}</p>
                <p className="text-[#064E27]/70 font-mono">{order.phone}</p>
                <p className="text-[#064E27]/70">{order.address.fullAddress}</p>
              </div>
              <div className="sm:text-right">
                <p className="font-semibold text-[#064E27]">Receipts Attached:</p>
                <p className="text-[#064E27]/80 mt-0.5">
                  {order.receipts.length} original market receipt(s)
                </p>
                <p className="text-[#064E27]/70">Slot: {order.eveningSlot}</p>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-y border-[#064E27]/15 bg-[#F4FAF2]">
                  <th className="py-2 px-3">Item</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Actual Qty</th>
                  <th className="py-2 px-3 text-right">Actual Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#064E27]/10">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-3 font-medium text-[#064E27]">{item.name}</td>
                    <td className="py-2.5 px-3 text-[#064E27]/70">{item.shoppingStatus}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {item.actualQuantity ?? item.quantity} {item.actualUnit ?? item.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatBDT(item.actualPrice ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="ml-auto max-w-xs space-y-2 text-sm pt-2">
              <div className="flex justify-between">
                <span className="text-[#064E27]/75">Actual Grocery Cost</span>
                <span className="font-mono tabular-nums">
                  {formatBDT(order.pricing.actualGroceryCost)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#064E27]/75">Service Fee</span>
                <span className="font-mono tabular-nums">{formatBDT(order.pricing.serviceFee)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#064E27]/75">Delivery Fee</span>
                <span className="font-mono tabular-nums">
                  {formatBDT(order.pricing.deliveryFee)}
                </span>
              </div>
              {codFee > 0 && (
                <div className="flex justify-between text-[#FF6B00]">
                  <span>Cash on Delivery Charge</span>
                  <span className="font-mono tabular-nums">+{formatBDT(codFee)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-[#064E27] pt-2 border-t border-[#064E27]/15">
                <span>Final Total</span>
                <span className="font-mono tabular-nums">{formatBDT(order.pricing.actualTotal)}</span>
              </div>
              <div className="flex justify-between text-[#009A3E]">
                <span>Advance Paid</span>
                <span className="font-mono tabular-nums">
                  {formatBDT(order.payment.verifiedAmount)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-[#FF6B00] pt-1">
                <span>Unused Advance Refund</span>
                <span className="font-mono tabular-nums">
                  {formatBDT(order.pricing.unusedAdvanceRefund)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#064E27]/10">
              {canManageOps && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGenerateInvoice}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                >
                  {order.invoice?.finalized ? 'Regenerate Final Invoice' : 'Finalize Invoice'}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#064E27] border border-[#064E27]/15 rounded-lg hover:bg-[#F4FAF2] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Invoice
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white border border-[#064E27]/10 rounded-xl p-6 space-y-4 h-fit">
            <h3 className="text-base font-bold text-[#064E27]">Unused Advance Refund</h3>
            <p className="text-xs text-[#064E27]/70 leading-relaxed">
              BazarBondhu returns 100% of any unused advance transparently.
            </p>
            <div className="p-4 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10">
              <p className="text-xs text-[#064E27]/65">Refundable Balance</p>
              <p className="font-mono text-2xl font-bold text-[#064E27] tabular-nums mt-0.5">
                {formatBDT(order.pricing.unusedAdvanceRefund)}
              </p>
              <p className="text-xs font-semibold text-[#009A3E] mt-1">
                Status: {order.pricing.refundStatus}
              </p>
            </div>

            {order.pricing.refundStatus === 'REFUNDED' ? (
              <div className="text-xs text-[#064E27]/80 space-y-1">
                <p>Method: {order.pricing.refundMethod}</p>
                <p className="font-mono">Reference: {order.pricing.refundReference}</p>
              </div>
            ) : (
              canManageOps &&
              order.pricing.unusedAdvanceRefund > 0 && (
                <form onSubmit={handleRecordRefund} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                      Refund Method
                    </label>
                    <select
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#064E27]/15 rounded-lg"
                    >
                      <option value="bKash">bKash</option>
                      <option value="Nagad">Nagad</option>
                      <option value="Cash on Delivery">Cash Handed on Delivery</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                      Transaction / Handover Reference *
                    </label>
                    <input
                      type="text"
                      required
                      value={refundRef}
                      onChange={(e) => setRefundRef(e.target.value)}
                      placeholder="e.g. BK-REF-8841 or Cash slip"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#064E27]/15 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 text-xs font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] rounded-lg cursor-pointer"
                  >
                    Mark Advance Refunded
                  </button>
                </form>
              )
            )}
          </div>
        </div>
      )}

      <ReceiptViewerModal
        receipt={previewReceipt}
        token={token}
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
