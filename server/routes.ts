import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  ADMIN_ROLES,
  CATALOG_UNITS,
  COD_EXTRA_FEE,
  GROCERY_CATEGORIES,
  GROCERY_UNITS,
  ORDER_STATUSES,
  catalogProductInputSchema,
  contactInquirySchema,
  createOrderSchema,
  mapOrderUnitToCatalogUnit,
  normalizeBdPhone,
  savedMarketListInputSchema,
  submitPaymentSchema,
  trackOrderSchema,
  type AdminRole,
  type CatalogProduct,
  type MarketListItem,
  type Order,
  type OrderStatus,
} from '../src/shared/types.js';
import {
  extractBearerToken,
  getEnvAdminEmail,
  hasEnvAdminOverride,
  hashPassword,
  signToken,
  timingSafeStringEqual,
  verifyPassword,
  verifyToken,
  type AdminTokenPayload,
  type CustomerOrderTokenPayload,
  type CustomerPortalTokenPayload,
} from './auth.js';
import { PHOTOS_DIR, RECEIPTS_DIR, getStorageMode } from './db.js';
import { registerPhaseFeaturesRoutes } from './phaseFeaturesRoutes.js';
import { repository } from './repository.js';

interface AuthedAdminRequest extends Request {
  admin?: AdminTokenPayload;
}

interface AuthedCustomerRequest extends Request {
  customer?: CustomerOrderTokenPayload;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function detectFileSignature(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 4) return null;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: 'image/png', ext: '.png' };
  }
  // WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  // PDF
  if (buf.subarray(0, 4).toString('ascii') === '%PDF') {
    return { mime: 'application/pdf', ext: '.pdf' };
  }
  return null;
}

function recalculateOrderFinancials(order: Order): void {
  const actualGroceryCost = order.items.reduce((sum, item) => {
    if (
      (item.shoppingStatus === 'PURCHASED' || item.shoppingStatus === 'SUBSTITUTION_APPROVED') &&
      typeof item.actualPrice === 'number' &&
      Number.isFinite(item.actualPrice)
    ) {
      return sum + Math.max(0, item.actualPrice);
    }
    return sum;
  }, 0);

  const codFee =
    typeof order.pricing.codFee === 'number'
      ? Math.max(0, order.pricing.codFee)
      : order.paymentPreference === 'CASH_ON_DELIVERY'
        ? COD_EXTRA_FEE
        : 0;
  order.pricing.codFee = codFee;

  order.pricing.estimatedTotal =
    Math.max(0, order.pricing.estimatedGroceryCost) +
    Math.max(0, order.pricing.serviceFee) +
    Math.max(0, order.pricing.deliveryFee) +
    codFee;

  order.pricing.actualGroceryCost = actualGroceryCost;
  order.pricing.actualTotal =
    actualGroceryCost +
    Math.max(0, order.pricing.serviceFee) +
    Math.max(0, order.pricing.deliveryFee) +
    codFee;

  const verifiedAdvance = order.payment.status === 'VERIFIED' ? order.payment.verifiedAmount : 0;
  if (verifiedAdvance > 0 && actualGroceryCost > 0) {
    const diff = verifiedAdvance - order.pricing.actualTotal;
    if (diff > 0) {
      order.pricing.unusedAdvanceRefund = Math.round(diff);
      order.pricing.extraPayable = 0;
      if (order.pricing.refundStatus === 'NOT_APPLICABLE') {
        order.pricing.refundStatus = 'PENDING_REFUND';
      }
    } else {
      order.pricing.unusedAdvanceRefund = 0;
      order.pricing.extraPayable = Math.round(Math.abs(diff));
      if (order.pricing.refundStatus !== 'REFUNDED') {
        order.pricing.refundStatus = 'NOT_APPLICABLE';
      }
    }
  } else {
    order.pricing.unusedAdvanceRefund = 0;
    order.pricing.extraPayable = 0;
    if (order.pricing.refundStatus !== 'REFUNDED') {
      order.pricing.refundStatus = 'NOT_APPLICABLE';
    }
  }
}

function generateOrderCode(): string {
  const year = new Date().getFullYear();
  const rand = crypto.randomInt(100000, 999999);
  return `BB-${year}-${rand}`;
}

function requireAdmin(allowedRoles?: AdminRole[]) {
  return (req: AuthedAdminRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const payload = verifyToken<AdminTokenPayload>(token, 'admin');
    if (!payload) {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }
    if (allowedRoles && !allowedRoles.includes(payload.role)) {
      return res.status(403).json({ error: 'Insufficient role permissions for this action.' });
    }
    req.admin = payload;
    next();
  };
}

function requireCustomer(req: AuthedCustomerRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return res.status(401).json({ error: 'Customer order verification required.' });
  }
  const payload = verifyToken<CustomerOrderTokenPayload>(token, 'customer');
  if (!payload) {
    return res.status(401).json({ error: 'Tracking session expired. Please verify your Order ID and phone again.' });
  }
  req.customer = payload;
  next();
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // =============================
  // PUBLIC CONFIG & CONTACT
  // =============================
  router.get('/public/config', async (_req, res) => {
    try {
      const [packages, areas] = await Promise.all([
        repository.listServicePackages(),
        repository.listServiceAreas(),
      ]);
      res.json({
        servicePackages: packages.filter((p) => p.active),
        serviceAreas: areas.filter((a) => a.active),
      });
    } catch {
      res.status(500).json({ error: 'Unable to load service configuration.' });
    }
  });

  router.post('/contact', async (req, res) => {
    const parsed = contactInquirySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid contact inquiry details.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
    }
    try {
      const inquiry = await repository.createInquiry({
        id: `inq-${crypto.randomUUID()}`,
        name: parsed.data.name,
        phone: normalizeBdPhone(parsed.data.phone),
        subject: parsed.data.subject,
        message: parsed.data.message,
        status: 'NEW',
        createdAt: new Date().toISOString(),
      });
      res.status(201).json({ inquiry });
    } catch {
      res.status(500).json({ error: 'Failed to submit message. Please try again.' });
    }
  });

  // =============================
  // CUSTOMER ORDER SUBMISSION & TRACKING
  // =============================
  router.post('/orders', async (req, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please check your order form inputs.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
    }

    try {
      const data = parsed.data;
      const [packages, areas] = await Promise.all([
        repository.listServicePackages(),
        repository.listServiceAreas(),
      ]);
      const pkg = packages.find((p) => p.code === data.serviceType && p.active) || packages[0];
      const matchedArea = areas.find(
        (a) =>
          a.active &&
          (a.block.toLowerCase() === data.address.block.toLowerCase() ||
            `${a.name} — ${a.block}`.toLowerCase() === data.address.area.toLowerCase())
      );

      const serviceFee = pkg ? pkg.serviceFee : 60;
      const deliveryFee =
        matchedArea && typeof matchedArea.deliveryFeeOverride === 'number'
          ? matchedArea.deliveryFeeOverride
          : pkg
            ? pkg.deliveryFee
            : 40;

      const now = new Date().toISOString();
      const normalizedPhone = normalizeBdPhone(data.phone);
      const normalizedWhatsapp = normalizeBdPhone(data.whatsapp);
      const orderId = `ord-${crypto.randomUUID()}`;
      const orderCode = generateOrderCode();

      const codFee = data.paymentPreference === 'CASH_ON_DELIVERY' ? COD_EXTRA_FEE : 0;

      const order: Order = {
        id: orderId,
        orderCode,
        status: 'PENDING_REVIEW',
        serviceType: data.serviceType,
        customerName: data.customerName,
        phone: normalizedPhone,
        whatsapp: normalizedWhatsapp,
        address: data.address,
        items: data.items.map((item) => ({
          id: `item-${crypto.randomUUID().slice(0, 8)}`,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unit: item.unit,
          preference: item.preference || '',
          estimatedPrice: typeof item.estimatedPrice === 'number' ? Math.max(0, Math.round(item.estimatedPrice)) : 0,
          shoppingStatus: 'PENDING',
        })),
        preferences: data.preferences || '',
        deliveryDate: data.deliveryDate,
        eveningSlot: data.eveningSlot,
        estimatedBudget: data.estimatedBudget,
        substitutionPermission: data.substitutionPermission,
        paymentPreference: data.paymentPreference || 'ADVANCE',
        additionalNotes: data.additionalNotes || '',
        pricing: {
          estimatedGroceryCost: data.estimatedBudget,
          serviceFee,
          deliveryFee,
          codFee,
          estimatedTotal: data.estimatedBudget + serviceFee + deliveryFee + codFee,
          approvedBudget: 0,
          estimateApprovedByCustomer: false,
          actualGroceryCost: 0,
          actualTotal: serviceFee + deliveryFee + codFee,
          unusedAdvanceRefund: 0,
          extraPayable: 0,
          refundStatus: 'NOT_APPLICABLE',
        },
        payment: {
          status: 'UNPAID',
          verifiedAmount: 0,
        },
        receipts: [],
        photoApprovals: [],
        timeline: [
          {
            status: 'PENDING_REVIEW',
            note: `Order submitted with ${data.items.length} item(s) for ${data.deliveryDate} (${data.eveningSlot})${codFee > 0 ? ` · Cash on Delivery (+৳${codFee})` : ''}.`,
            actor: data.customerName,
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      await repository.createOrder(order);

      const customerToken = signToken({
        kind: 'customer',
        orderId: order.id,
        orderCode: order.orderCode,
        phone: order.phone,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });

      const portalToken = signToken({
        kind: 'customer_portal',
        phone: order.phone,
        customerName: order.customerName,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });

      res.status(201).json({ order, customerToken, portalToken });
    } catch {
      res.status(500).json({ error: 'Unable to create order. Please try again.' });
    }
  });

  router.post('/orders/track', async (req, res) => {
    const parsed = trackOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Provide both Order ID and phone number.',
      });
    }
    try {
      const normalizedPhone = normalizeBdPhone(parsed.data.phone);
      const order = await repository.getOrderByCodeAndPhone(parsed.data.orderCode, normalizedPhone);
      if (!order) {
        return res.status(404).json({
          error: 'No order matched that Order ID and phone number. Please double-check both.',
        });
      }
      const customerToken = signToken({
        kind: 'customer',
        orderId: order.id,
        orderCode: order.orderCode,
        phone: order.phone,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });
      const portalToken = signToken({
        kind: 'customer_portal',
        phone: order.phone,
        customerName: order.customerName,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });
      res.json({ order, customerToken, portalToken });
    } catch {
      res.status(500).json({ error: 'Could not look up your order right now.' });
    }
  });

  router.get('/orders/mine', requireCustomer, async (req: AuthedCustomerRequest, res) => {
    try {
      const order = await repository.getOrderById(req.customer!.orderId);
      if (!order || order.phone !== req.customer!.phone) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      res.json({ order });
    } catch {
      res.status(500).json({ error: 'Failed to load order.' });
    }
  });

  router.post('/orders/mine/approve-estimate', requireCustomer, async (req: AuthedCustomerRequest, res) => {
    try {
      const order = await repository.getOrderById(req.customer!.orderId);
      if (!order || order.phone !== req.customer!.phone) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (order.status !== 'ESTIMATE_SENT') {
        return res.status(400).json({ error: 'No pending estimate is awaiting approval right now.' });
      }
      const now = new Date().toISOString();
      order.pricing.estimateApprovedByCustomer = true;
      order.pricing.estimateApprovedAt = now;
      order.pricing.approvedBudget = order.pricing.estimatedGroceryCost;
      order.status = 'AWAITING_PAYMENT';
      order.timeline.push({
        status: 'AWAITING_PAYMENT',
        note: `Customer approved estimate (Grocery cap ৳${order.pricing.approvedBudget}, Total ৳${order.pricing.estimatedTotal}). Awaiting full advance payment.`,
        actor: order.customerName,
        timestamp: now,
      });
      const saved = await repository.saveOrder(order);
      res.json({ order: saved });
    } catch {
      res.status(500).json({ error: 'Could not approve estimate.' });
    }
  });

  router.post('/orders/mine/cancel', requireCustomer, async (req: AuthedCustomerRequest, res) => {
    const reasonSchema = z.object({ reason: z.string().trim().min(2).max(300).optional().default('Cancelled by customer') });
    const parsed = reasonSchema.safeParse(req.body || {});
    try {
      const order = await repository.getOrderById(req.customer!.orderId);
      if (!order || order.phone !== req.customer!.phone) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const cancellable: OrderStatus[] = ['PENDING_REVIEW', 'APPROVED', 'ESTIMATE_SENT', 'AWAITING_PAYMENT'];
      if (!cancellable.includes(order.status)) {
        return res.status(400).json({ error: 'Order cannot be cancelled once payment is verified or shopping has started.' });
      }
      order.status = 'CANCELLED';
      order.timeline.push({
        status: 'CANCELLED',
        note: parsed.success ? parsed.data.reason : 'Cancelled by customer',
        actor: order.customerName,
        timestamp: new Date().toISOString(),
      });
      const saved = await repository.saveOrder(order);
      res.json({ order: saved });
    } catch {
      res.status(500).json({ error: 'Could not cancel order.' });
    }
  });

  router.post('/orders/mine/submit-payment', requireCustomer, async (req: AuthedCustomerRequest, res) => {
    const parsed = submitPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid payment submission.',
      });
    }
    try {
      const order = await repository.getOrderById(req.customer!.orderId);
      if (!order || order.phone !== req.customer!.phone) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (!order.pricing.estimateApprovedByCustomer || order.status !== 'AWAITING_PAYMENT') {
        return res.status(400).json({ error: 'Please approve the estimate before submitting advance payment.' });
      }
      if (parsed.data.submittedAmount < order.pricing.estimatedTotal) {
        return res.status(400).json({
          error: `Full advance payment of at least ৳${order.pricing.estimatedTotal} is required before shopping begins.`,
        });
      }
      const now = new Date().toISOString();
      order.payment = {
        ...order.payment,
        status: 'SUBMITTED',
        method: parsed.data.method,
        senderNumber: parsed.data.senderNumber,
        transactionId: parsed.data.transactionId,
        submittedAmount: parsed.data.submittedAmount,
        submittedAt: now,
      };
      order.timeline.push({
        status: order.status,
        note: `Advance payment of ৳${parsed.data.submittedAmount} submitted via ${parsed.data.method} (TrxID: ${parsed.data.transactionId}). Pending admin verification.`,
        actor: order.customerName,
        timestamp: now,
      });
      const saved = await repository.saveOrder(order);
      res.json({ order: saved });
    } catch {
      res.status(500).json({ error: 'Failed to submit payment details.' });
    }
  });

  router.post('/orders/mine/substitution-decision', requireCustomer, async (req: AuthedCustomerRequest, res) => {
    const schema = z.object({
      itemId: z.string().trim().min(1),
      decision: z.enum(['APPROVE', 'REJECT']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid substitution decision.' });
    }
    try {
      const order = await repository.getOrderById(req.customer!.orderId);
      if (!order || order.phone !== req.customer!.phone) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const item = order.items.find((i) => i.id === parsed.data.itemId);
      if (!item || item.shoppingStatus !== 'SUBSTITUTION_PROPOSED' || !item.substitutionProposal) {
        return res.status(400).json({ error: 'No pending substitution proposal found for that item.' });
      }
      const now = new Date().toISOString();
      item.substitutionProposal.decidedAt = now;
      if (parsed.data.decision === 'APPROVE') {
        item.shoppingStatus = 'SUBSTITUTION_APPROVED';
        order.timeline.push({
          status: order.status,
          note: `Customer approved substitution for "${item.name}" → "${item.substitutionProposal.proposedItem}".`,
          actor: order.customerName,
          timestamp: now,
        });
      } else {
        item.shoppingStatus = 'SUBSTITUTION_REJECTED';
        order.timeline.push({
          status: order.status,
          note: `Customer declined substitution for "${item.name}". Item will be skipped.`,
          actor: order.customerName,
          timestamp: now,
        });
      }
      const saved = await repository.saveOrder(order);
      res.json({ order: saved });
    } catch {
      res.status(500).json({ error: 'Failed to record substitution decision.' });
    }
  });

  router.post('/orders/mine/budget-decision', requireCustomer, async (req: AuthedCustomerRequest, res) => {
    const schema = z.object({ decision: z.enum(['APPROVE', 'REJECT']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid budget decision.' });
    }
    try {
      const order = await repository.getOrderById(req.customer!.orderId);
      if (!order || order.phone !== req.customer!.phone) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const reqObj = order.pricing.budgetIncreaseRequest;
      if (!reqObj || reqObj.status !== 'PENDING') {
        return res.status(400).json({ error: 'No pending budget increase request.' });
      }
      const now = new Date().toISOString();
      reqObj.decidedAt = now;
      if (parsed.data.decision === 'APPROVE') {
        reqObj.status = 'APPROVED';
        order.pricing.approvedBudget += reqObj.additionalAmount;
        order.timeline.push({
          status: order.status,
          note: `Customer approved budget increase of ৳${reqObj.additionalAmount} (New cap: ৳${order.pricing.approvedBudget}).`,
          actor: order.customerName,
          timestamp: now,
        });
      } else {
        reqObj.status = 'REJECTED';
        order.timeline.push({
          status: order.status,
          note: `Customer declined budget increase of ৳${reqObj.additionalAmount}. Original budget cap remains ৳${order.pricing.approvedBudget}.`,
          actor: order.customerName,
          timestamp: now,
        });
      }
      recalculateOrderFinancials(order);
      const saved = await repository.saveOrder(order);
      res.json({ order: saved });
    } catch {
      res.status(500).json({ error: 'Failed to update budget approval.' });
    }
  });

  // =============================
  // PROTECTED RECEIPT FILE DOWNLOAD
  // =============================
  router.get('/receipts/:filename', async (req, res) => {
    const rawName = req.params.filename;
    if (!rawName || !/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      return res.status(400).json({ error: 'Invalid receipt filename.' });
    }

    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({ error: 'Authorization required to view receipt.' });
    }
    const adminPayload = verifyToken<AdminTokenPayload>(token, 'admin');
    const customerPayload = adminPayload
      ? null
      : verifyToken<CustomerOrderTokenPayload>(token, 'customer');
    const portalPayload =
      adminPayload || customerPayload
        ? null
        : verifyToken<CustomerPortalTokenPayload>(token, 'customer_portal');

    if (!adminPayload && !customerPayload && !portalPayload) {
      return res.status(401).json({ error: 'Invalid or expired authorization token.' });
    }

    const order = await repository.getOrderByReceiptFilename(rawName);
    if (!order) {
      return res.status(404).json({ error: 'Receipt not found.' });
    }
    if (customerPayload && (order.id !== customerPayload.orderId || order.phone !== customerPayload.phone)) {
      return res.status(403).json({ error: 'Access denied to this receipt.' });
    }
    if (portalPayload && order.phone !== portalPayload.phone) {
      return res.status(403).json({ error: 'Access denied to this receipt.' });
    }

    const resolvedPath = path.resolve(RECEIPTS_DIR, rawName);
    if (!resolvedPath.startsWith(RECEIPTS_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid receipt path.' });
    }
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'Receipt file missing on server.' });
    }

    const receiptMeta = order.receipts.find((r) => r.filename === rawName);
    res.setHeader('Content-Type', receiptMeta?.mimeType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  });

  // =============================
  // ADMIN AUTHENTICATION & STAFF RBAC
  // =============================
  router.get('/admin/auth/status', async (_req, res) => {
    try {
      const count = await repository.countAdminUsers();
      const envOverrideActive = hasEnvAdminOverride();
      res.json({
        needsSetup: !envOverrideActive && count === 0,
        envOverrideActive,
        storageMode: getStorageMode(),
      });
    } catch {
      res.status(500).json({ error: 'Unable to check auth status.' });
    }
  });

  router.post('/admin/auth/setup', async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2, 'Enter admin full name').max(100),
      email: z.string().trim().email('Enter a valid email address'),
      password: z.string().min(6, 'Password must be at least 6 characters').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup data.' });
    }
    try {
      if (hasEnvAdminOverride()) {
        return res.status(403).json({
          error: 'Admin credentials are managed via server environment variables. Sign in directly.',
        });
      }
      const existingCount = await repository.countAdminUsers();
      if (existingCount > 0) {
        return res.status(403).json({ error: 'Initial admin account has already been claimed.' });
      }

      const now = new Date().toISOString();
      const newUser = await repository.createAdminUser({
        id: `adm-${crypto.randomUUID()}`,
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase(),
        role: 'SUPER_ADMIN',
        active: true,
        passwordHash: hashPassword(parsed.data.password),
        createdAt: now,
      });

      const token = signToken({
        kind: 'admin',
        userId: newUser.id,
        email: newUser.email,
        name: newUser.name,
        role: newUser.role,
        exp: Date.now() + 12 * 60 * 60 * 1000,
      });

      res.status(201).json({ user: newUser, token });
    } catch {
      res.status(500).json({ error: 'Failed to create initial admin account.' });
    }
  });

  router.post('/admin/auth/login', async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email('Enter a valid email address'),
      password: z.string().min(1, 'Enter your password').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login credentials.' });
    }
    try {
      const email = parsed.data.email.toLowerCase();
      const password = parsed.data.password;

      if (hasEnvAdminOverride()) {
        const envEmail = getEnvAdminEmail();
        const envPass = process.env.ADMIN_PASSWORD!.trim();
        if (email === envEmail && timingSafeStringEqual(password, envPass)) {
          const user = {
            id: 'env-super-admin',
            name: 'BazarBondhu Admin',
            email: envEmail,
            role: 'SUPER_ADMIN' as AdminRole,
            active: true,
            createdAt: new Date().toISOString(),
          };
          const token = signToken({
            kind: 'admin',
            userId: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            exp: Date.now() + 12 * 60 * 60 * 1000,
          });
          return res.json({ user, token });
        }
      }

      const found = await repository.findAdminByEmail(email);
      if (!found || !found.active || !verifyPassword(password, found.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const token = signToken({
        kind: 'admin',
        userId: found.id,
        email: found.email,
        name: found.name,
        role: found.role,
        exp: Date.now() + 12 * 60 * 60 * 1000,
      });

      res.json({
        user: {
          id: found.id,
          name: found.name,
          email: found.email,
          role: found.role,
          active: found.active,
          createdAt: found.createdAt,
        },
        token,
      });
    } catch {
      res.status(500).json({ error: 'Sign-in failed. Please try again.' });
    }
  });

  router.get('/admin/auth/me', requireAdmin(), (req: AuthedAdminRequest, res) => {
    res.json({
      user: {
        id: req.admin!.userId,
        name: req.admin!.name,
        email: req.admin!.email,
        role: req.admin!.role,
        active: true,
      },
    });
  });

  router.get('/admin/users', requireAdmin(['SUPER_ADMIN']), async (_req, res) => {
    try {
      const users = await repository.listAdminUsers();
      res.json({ users });
    } catch {
      res.status(500).json({ error: 'Failed to load staff users.' });
    }
  });

  router.post('/admin/users', requireAdmin(['SUPER_ADMIN']), async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email(),
      password: z.string().min(6, 'Password must be at least 6 characters').max(128),
      role: z.enum(ADMIN_ROLES),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user payload.' });
    }
    try {
      const existing = await repository.findAdminByEmail(parsed.data.email);
      if (existing) {
        return res.status(409).json({ error: 'A team account with this email already exists.' });
      }
      const user = await repository.createAdminUser({
        id: `adm-${crypto.randomUUID()}`,
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase(),
        role: parsed.data.role,
        active: true,
        passwordHash: hashPassword(parsed.data.password),
        createdAt: new Date().toISOString(),
      });
      res.status(201).json({ user });
    } catch {
      res.status(500).json({ error: 'Failed to create staff account.' });
    }
  });

  router.patch('/admin/users/:id', requireAdmin(['SUPER_ADMIN']), async (req, res) => {
    const schema = z.object({
      role: z.enum(ADMIN_ROLES).optional(),
      active: z.boolean().optional(),
      name: z.string().trim().min(2).max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid user update.' });
    }
    try {
      const updated = await repository.updateAdminUser(req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: 'User not found.' });
      res.json({ user: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update staff account.' });
    }
  });

  // =============================
  // ADMIN OVERVIEW & REPORTS
  // =============================
  router.get('/admin/overview', requireAdmin(), async (_req, res) => {
    try {
      const [orders, customers, inquiries, areas] = await Promise.all([
        repository.listOrders(),
        repository.listCustomers(),
        repository.listInquiries(),
        repository.listServiceAreas(),
      ]);

      const statusCounts: Record<string, number> = {};
      for (const s of ORDER_STATUSES) statusCounts[s] = 0;
      for (const o of orders) {
        statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
      }

      const activeOrders = orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED');
      const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED');
      const totalGrocerySpend = deliveredOrders.reduce((s, o) => s + o.pricing.actualGroceryCost, 0);
      const totalFeeRevenue = deliveredOrders.reduce(
        (s, o) => s + o.pricing.serviceFee + o.pricing.deliveryFee,
        0
      );
      const pendingRefundAmount = orders.reduce(
        (s, o) => (o.pricing.refundStatus === 'PENDING_REFUND' ? s + o.pricing.unusedAdvanceRefund : s),
        0
      );
      const totalReceipts = orders.reduce((s, o) => s + o.receipts.length, 0);

      res.json({
        summary: {
          totalOrders: orders.length,
          activeOrders: activeOrders.length,
          pendingReview: statusCounts.PENDING_REVIEW,
          awaitingPayment: statusCounts.AWAITING_PAYMENT,
          paymentsToVerify: orders.filter((o) => o.payment.status === 'SUBMITTED').length,
          shoppingInProgress: statusCounts.SHOPPING_IN_PROGRESS,
          outForDelivery: statusCounts.OUT_FOR_DELIVERY,
          deliveredOrders: deliveredOrders.length,
          totalCustomers: customers.length,
          activeAreas: areas.filter((a) => a.active).length,
          openInquiries: inquiries.filter((i) => i.status === 'NEW').length,
          totalGrocerySpend,
          totalFeeRevenue,
          pendingRefundAmount,
          totalReceipts,
        },
        statusCounts,
        recentOrders: orders.slice(0, 8),
        storageMode: getStorageMode(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to load dashboard overview.' });
    }
  });

  router.get('/admin/reports', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (req, res) => {
    try {
      const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : null;
      const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : null;
      let orders = await repository.listOrders();
      if (from) {
        orders = orders.filter((o) => o.deliveryDate >= from);
      }
      if (to) {
        orders = orders.filter((o) => o.deliveryDate <= to);
      }

      const delivered = orders.filter((o) => o.status === 'DELIVERED');
      const cancelled = orders.filter((o) => o.status === 'CANCELLED');
      const byService: Record<string, { count: number; feeRevenue: number; groceryVolume: number }> = {};
      const byBlock: Record<string, number> = {};

      let totalAdvanceCollected = 0;
      let totalActualGrocery = 0;
      let totalServiceFees = 0;
      let totalDeliveryFees = 0;
      let totalRefunded = 0;
      let totalPendingRefunds = 0;

      for (const o of orders) {
        if (o.payment.status === 'VERIFIED') totalAdvanceCollected += o.payment.verifiedAmount;
        if (o.pricing.refundStatus === 'REFUNDED') totalRefunded += o.pricing.unusedAdvanceRefund;
        if (o.pricing.refundStatus === 'PENDING_REFUND') totalPendingRefunds += o.pricing.unusedAdvanceRefund;

        const blockKey = o.address.block || o.address.area || 'Unknown';
        byBlock[blockKey] = (byBlock[blockKey] || 0) + 1;

        if (!byService[o.serviceType]) {
          byService[o.serviceType] = { count: 0, feeRevenue: 0, groceryVolume: 0 };
        }
        byService[o.serviceType].count += 1;
        if (o.status === 'DELIVERED') {
          totalActualGrocery += o.pricing.actualGroceryCost;
          totalServiceFees += o.pricing.serviceFee;
          totalDeliveryFees += o.pricing.deliveryFee;
          byService[o.serviceType].feeRevenue += o.pricing.serviceFee + o.pricing.deliveryFee;
          byService[o.serviceType].groceryVolume += o.pricing.actualGroceryCost;
        }
      }

      res.json({
        metrics: {
          totalOrders: orders.length,
          deliveredCount: delivered.length,
          cancelledCount: cancelled.length,
          inProgressCount: orders.length - delivered.length - cancelled.length,
          totalAdvanceCollected,
          totalActualGrocery,
          totalServiceFees,
          totalDeliveryFees,
          totalRevenue: totalServiceFees + totalDeliveryFees,
          totalRefunded,
          totalPendingRefunds,
        },
        byService,
        byBlock,
        orders,
      });
    } catch {
      res.status(500).json({ error: 'Failed to generate reports.' });
    }
  });

  // =============================
  // ADMIN ORDER MANAGEMENT
  // =============================
  router.get('/admin/orders', requireAdmin(), async (req, res) => {
    try {
      let orders = await repository.listOrders();
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const deliveryDate = typeof req.query.deliveryDate === 'string' ? req.query.deliveryDate.trim() : '';

      if (status && status !== 'ALL') {
        orders = orders.filter((o) => o.status === status);
      }
      if (deliveryDate) {
        orders = orders.filter((o) => o.deliveryDate === deliveryDate);
      }
      if (search) {
        orders = orders.filter(
          (o) =>
            o.orderCode.toLowerCase().includes(search) ||
            o.customerName.toLowerCase().includes(search) ||
            o.phone.includes(search) ||
            o.address.block.toLowerCase().includes(search) ||
            o.address.area.toLowerCase().includes(search)
        );
      }

      res.json({ orders });
    } catch {
      res.status(500).json({ error: 'Failed to load orders.' });
    }
  });

  router.get('/admin/orders/:id', requireAdmin(), async (req, res) => {
    try {
      const order = await repository.getOrderById(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found.' });
      res.json({ order });
    } catch {
      res.status(500).json({ error: 'Failed to fetch order.' });
    }
  });

  router.patch('/admin/orders/:id/status', requireAdmin(), async (req: AuthedAdminRequest, res) => {
    const schema = z.object({
      status: z.enum(ORDER_STATUSES),
      note: z.string().trim().max(400).optional().default(''),
      assignedShopper: z.string().trim().max(100).optional(),
      assignedRider: z.string().trim().max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid status update payload.' });
    }
    try {
      const order = await repository.getOrderById(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found.' });

      const target = parsed.data.status;
      const role = req.admin!.role;

      // Role restrictions
      if (role === 'DELIVERY_RIDER' && !['OUT_FOR_DELIVERY', 'DELIVERED'].includes(target)) {
        return res.status(403).json({ error: 'Delivery riders can only update delivery dispatch statuses.' });
      }
      if (
        role === 'SHOPPER' &&
        !['SHOPPING_IN_PROGRESS', 'SHOPPING_COMPLETED', 'READY_FOR_DELIVERY'].includes(target)
      ) {
        return res.status(403).json({ error: 'Shoppers can only update shopping progress statuses.' });
      }

      // Business rule enforcement (Cash on Delivery skips advance payment gate; Advance enforces full verification)
      const isCod = order.paymentPreference === 'CASH_ON_DELIVERY';
      if (target === 'SHOPPING_IN_PROGRESS') {
        if (!isCod && !order.pricing.estimateApprovedByCustomer) {
          return res.status(400).json({
            error: 'Business rule: Customer must approve the estimate before shopping begins.',
          });
        }
        if (!isCod && order.payment.status !== 'VERIFIED') {
          return res.status(400).json({
            error: 'Business rule: Full advance payment must be verified before shopping begins.',
          });
        }
        if (isCod && order.pricing.approvedBudget <= 0) {
          order.pricing.approvedBudget =
            order.pricing.estimatedGroceryCost || order.estimatedBudget;
        }
      }

      if (target === 'SHOPPING_COMPLETED') {
        const unresolved = order.items.filter(
          (i) => i.shoppingStatus === 'PENDING' || i.shoppingStatus === 'SUBSTITUTION_PROPOSED'
        );
        if (unresolved.length > 0) {
          return res.status(400).json({
            error: `Complete all shopping checklist items first (${unresolved.length} item(s) still pending or awaiting substitution approval).`,
          });
        }
        recalculateOrderFinancials(order);
        if (order.pricing.approvedBudget > 0 && order.pricing.actualGroceryCost > order.pricing.approvedBudget) {
          return res.status(400).json({
            error: `Actual grocery spend (৳${order.pricing.actualGroceryCost}) exceeds approved budget (৳${order.pricing.approvedBudget}). Request customer budget approval first.`,
          });
        }
      }

      if (parsed.data.assignedShopper !== undefined) {
        order.assignedShopper = parsed.data.assignedShopper;
      }
      if (parsed.data.assignedRider !== undefined) {
        order.assignedRider = parsed.data.assignedRider;
      }

      const now = new Date().toISOString();
      // Auto POS Thermal Receipt generation on Admin Confirm (APPROVED)
      let posAutoMsg = '';
      if (target === 'APPROVED' && !order.posReceipt) {
        order.posReceipt = {
          posNumber: `POS-${order.orderCode.replace(/^BB-/, '')}`,
          generatedAt: now,
          generatedBy: req.admin!.name,
          confirmedStatus: 'CONFIRMED',
          defaultPaperSize: '80mm',
        };
        posAutoMsg = ` Auto POS Thermal Receipt (${order.posReceipt.posNumber}) generated.`;
      } else if (order.posReceipt && target !== 'CANCELLED') {
        order.posReceipt.confirmedStatus = target;
      }

      order.status = target;
      recalculateOrderFinancials(order);
      order.timeline.push({
        status: target,
        note: (parsed.data.note || `Status updated to ${target.replace(/_/g, ' ')}.`) + posAutoMsg,
        actor: `${req.admin!.name} (${role})`,
        timestamp: now,
      });

      const saved = await repository.saveOrder(order);
      res.json({ order: saved });
    } catch {
      res.status(500).json({ error: 'Failed to update order status.' });
    }
  });

  // 1-Click Admin Confirm & Auto POS Receipt Generate
  router.post(
    '/admin/orders/:id/confirm-pos',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req: AuthedAdminRequest, res) => {
      const schema = z.object({
        defaultPaperSize: z.enum(['80mm', '58mm']).optional().default('80mm'),
      });
      const parsed = schema.safeParse(req.body || {});
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        const now = new Date().toISOString();
        if (order.status === 'PENDING_REVIEW') {
          order.status = 'APPROVED';
        }
        order.posReceipt = {
          posNumber: order.posReceipt?.posNumber || `POS-${order.orderCode.replace(/^BB-/, '')}`,
          generatedAt: now,
          generatedBy: req.admin!.name,
          confirmedStatus: order.status,
          defaultPaperSize: parsed.success ? parsed.data.defaultPaperSize : '80mm',
        };
        recalculateOrderFinancials(order);
        order.timeline.push({
          status: order.status,
          note: `Admin confirmed order and generated POS thermal receipt (${order.posReceipt.posNumber}, ${order.posReceipt.defaultPaperSize}).`,
          actor: req.admin!.name,
          timestamp: now,
        });
        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to confirm order and generate POS receipt.' });
      }
    }
  );

  // Admin Delete Order (SUPER_ADMIN / OPERATIONS_MANAGER)
  router.delete(
    '/admin/orders/:id',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req: AuthedAdminRequest, res) => {
      try {
        const deleted = await repository.deleteOrder(req.params.id);
        if (!deleted) return res.status(404).json({ error: 'Order not found.' });

        // Clean up any associated uploaded receipt/photo files safely inside confined dirs
        for (const r of deleted.receipts || []) {
          const p = path.resolve(RECEIPTS_DIR, r.filename);
          if (p.startsWith(RECEIPTS_DIR + path.sep) && fs.existsSync(p)) {
            fs.unlinkSync(p);
          }
        }
        for (const ph of deleted.photoApprovals || []) {
          const p = path.resolve(PHOTOS_DIR, ph.filename);
          if (p.startsWith(PHOTOS_DIR + path.sep) && fs.existsSync(p)) {
            fs.unlinkSync(p);
          }
        }
        res.json({ ok: true, deletedId: deleted.id, orderCode: deleted.orderCode });
      } catch {
        res.status(500).json({ error: 'Failed to delete order.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/estimate',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req: AuthedAdminRequest, res) => {
      const schema = z.object({
        itemEstimates: z.array(
          z.object({
            itemId: z.string().min(1),
            estimatedPrice: z.coerce.number().min(0).max(200000),
          })
        ),
        estimatedGroceryCost: z.coerce.number().min(0).max(500000),
        serviceFee: z.coerce.number().min(0).max(10000),
        deliveryFee: z.coerce.number().min(0).max(10000),
        note: z.string().trim().max(400).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid estimate details.' });
      }
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (['SHOPPING_IN_PROGRESS', 'SHOPPING_COMPLETED', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status)) {
          return res.status(400).json({ error: 'Cannot overwrite estimate after shopping has begun.' });
        }

        const priceMap = new Map(parsed.data.itemEstimates.map((e) => [e.itemId, e.estimatedPrice]));
        for (const item of order.items) {
          if (priceMap.has(item.id)) {
            item.estimatedPrice = priceMap.get(item.id)!;
          }
        }

        const now = new Date().toISOString();
        order.pricing.estimatedGroceryCost = parsed.data.estimatedGroceryCost;
        order.pricing.serviceFee = parsed.data.serviceFee;
        order.pricing.deliveryFee = parsed.data.deliveryFee;
        order.pricing.estimateSentAt = now;
        order.pricing.estimateApprovedByCustomer = false;
        order.status = 'ESTIMATE_SENT';
        recalculateOrderFinancials(order);

        order.timeline.push({
          status: 'ESTIMATE_SENT',
          note:
            parsed.data.note ||
            `Estimate sent: Groceries ৳${order.pricing.estimatedGroceryCost} + Service ৳${order.pricing.serviceFee} + Delivery ৳${order.pricing.deliveryFee} = Total ৳${order.pricing.estimatedTotal}.`,
          actor: req.admin!.name,
          timestamp: now,
        });

        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to send estimate.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/verify-payment',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req: AuthedAdminRequest, res) => {
      const schema = z.object({
        decision: z.enum(['VERIFY', 'REJECT']),
        verifiedAmount: z.coerce.number().min(0).max(500000),
        method: z.enum(['bKash', 'Nagad', 'Rocket', 'Bank Transfer', 'Cash Advance']).optional(),
        transactionId: z.string().trim().max(80).optional(),
        verificationNote: z.string().trim().max(300).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid payment verification payload.' });
      }
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });

        const now = new Date().toISOString();
        if (parsed.data.decision === 'VERIFY') {
          recalculateOrderFinancials(order);
          if (parsed.data.verifiedAmount <= 0) {
            return res.status(400).json({
              error: 'Enter a valid verified payment amount greater than ৳0.',
            });
          }
          if (parsed.data.verifiedAmount < order.pricing.estimatedTotal) {
            return res.status(400).json({
              error: `Full advance payment (৳${order.pricing.estimatedTotal}) is required before verifying payment.`,
            });
          }

          // If customer confirmed estimate via phone/WhatsApp and paid advance directly,
          // mark estimate approved automatically so Admin is never blocked.
          if (!order.pricing.estimateApprovedByCustomer) {
            order.pricing.estimateApprovedByCustomer = true;
            order.pricing.estimateApprovedAt = now;
            order.pricing.approvedBudget =
              order.pricing.estimatedGroceryCost || order.estimatedBudget;
          }
          if (!order.posReceipt) {
            order.posReceipt = {
              posNumber: `POS-${order.orderCode.replace(/^BB-/, '')}`,
              generatedAt: now,
              generatedBy: req.admin!.name,
              confirmedStatus: 'PAYMENT_VERIFIED',
              defaultPaperSize: '80mm',
            };
          }

          order.payment = {
            ...order.payment,
            status: 'VERIFIED',
            method: parsed.data.method || order.payment.method || 'bKash',
            transactionId: parsed.data.transactionId || order.payment.transactionId || 'MANUAL-VERIFIED',
            verifiedAmount: parsed.data.verifiedAmount,
            verifiedBy: req.admin!.name,
            verifiedAt: now,
            verificationNote: parsed.data.verificationNote,
          };
          order.status = 'PAYMENT_VERIFIED';
          recalculateOrderFinancials(order);
          order.timeline.push({
            status: 'PAYMENT_VERIFIED',
            note: `Advance payment of ৳${parsed.data.verifiedAmount} verified (${order.payment.method}${order.payment.transactionId ? `, Ref: ${order.payment.transactionId}` : ''}). Ready for personal shopping.`,
            actor: req.admin!.name,
            timestamp: now,
          });
        } else {
          order.payment = {
            ...order.payment,
            status: 'REJECTED',
            verifiedAmount: 0,
            verifiedBy: req.admin!.name,
            verifiedAt: now,
            verificationNote: parsed.data.verificationNote || 'Payment reference could not be matched. Please resend valid TrxID.',
          };
          if (order.status === 'PAYMENT_VERIFIED') {
            order.status = 'AWAITING_PAYMENT';
          }
          recalculateOrderFinancials(order);
          order.timeline.push({
            status: order.status,
            note: `Payment reference rejected: ${order.payment.verificationNote}`,
            actor: req.admin!.name,
            timestamp: now,
          });
        }

        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to process payment verification.' });
      }
    }
  );

  router.patch(
    '/admin/orders/:id/items/:itemId',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER', 'SHOPPER']),
    async (req: AuthedAdminRequest, res) => {
      const schema = z.object({
        shoppingStatus: z.enum(['PENDING', 'PURCHASED', 'UNAVAILABLE', 'SUBSTITUTION_APPROVED']),
        actualQuantity: z.coerce.number().min(0).max(500).optional(),
        actualUnit: z.enum(GROCERY_UNITS).optional(),
        actualPrice: z.coerce.number().min(0).max(200000).optional(),
        shopperNote: z.string().trim().max(300).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid shopping checklist entry.' });
      }
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (!order.pricing.estimateApprovedByCustomer || order.payment.status !== 'VERIFIED') {
          return res.status(400).json({
            error: 'Shopping checklist is locked until estimate is approved and advance payment is verified.',
          });
        }

        const item = order.items.find((i) => i.id === req.params.itemId);
        if (!item) return res.status(404).json({ error: 'Grocery item not found.' });

        if (
          parsed.data.shoppingStatus === 'SUBSTITUTION_APPROVED' &&
          order.substitutionPermission !== 'ALLOW_SIMILAR' &&
          item.shoppingStatus !== 'SUBSTITUTION_APPROVED'
        ) {
          return res.status(400).json({
            error: 'Business rule: Never substitute an item without explicit customer permission.',
          });
        }

        // Simulate budget check before saving
        const prospectivePrice =
          parsed.data.shoppingStatus === 'PURCHASED' || parsed.data.shoppingStatus === 'SUBSTITUTION_APPROVED'
            ? parsed.data.actualPrice ?? 0
            : 0;
        const otherItemsActual = order.items.reduce((sum, other) => {
          if (other.id === item.id) return sum;
          if (
            (other.shoppingStatus === 'PURCHASED' || other.shoppingStatus === 'SUBSTITUTION_APPROVED') &&
            typeof other.actualPrice === 'number'
          ) {
            return sum + other.actualPrice;
          }
          return sum;
        }, 0);
        const prospectiveTotalGrocery = otherItemsActual + prospectivePrice;

        if (prospectiveTotalGrocery > order.pricing.approvedBudget) {
          const overBy = Math.round(prospectiveTotalGrocery - order.pricing.approvedBudget);
          return res.status(400).json({
            error: `Budget cap exceeded by ৳${overBy} (Approved grocery cap: ৳${order.pricing.approvedBudget}). Request customer budget approval first.`,
          });
        }

        item.shoppingStatus = parsed.data.shoppingStatus;
        item.actualQuantity = parsed.data.actualQuantity ?? item.quantity;
        item.actualUnit = parsed.data.actualUnit ?? item.unit;
        item.actualPrice = prospectivePrice;
        item.shopperNote = parsed.data.shopperNote;

        recalculateOrderFinancials(order);
        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to update grocery item.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/items/:itemId/propose-substitution',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER', 'SHOPPER']),
    async (req: AuthedAdminRequest, res) => {
      const schema = z.object({
        proposedItem: z.string().trim().min(2).max(120),
        proposedQuantity: z.coerce.number().positive().max(500),
        proposedUnit: z.enum(GROCERY_UNITS),
        proposedPrice: z.coerce.number().min(0).max(200000),
        reason: z.string().trim().min(3).max(300),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid substitution details.' });
      }
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (order.substitutionPermission === 'NO_SUBSTITUTION') {
          return res.status(400).json({
            error: 'Business rule: Customer selected "No Substitutions". Mark the item unavailable instead.',
          });
        }

        const item = order.items.find((i) => i.id === req.params.itemId);
        if (!item) return res.status(404).json({ error: 'Item not found.' });

        const now = new Date().toISOString();
        item.substitutionProposal = {
          proposedItem: parsed.data.proposedItem,
          proposedQuantity: parsed.data.proposedQuantity,
          proposedUnit: parsed.data.proposedUnit,
          proposedPrice: parsed.data.proposedPrice,
          reason: parsed.data.reason,
          proposedAt: now,
          decidedAt: order.substitutionPermission === 'ALLOW_SIMILAR' ? now : undefined,
        };

        if (order.substitutionPermission === 'ALLOW_SIMILAR') {
          item.shoppingStatus = 'SUBSTITUTION_APPROVED';
          item.actualQuantity = parsed.data.proposedQuantity;
          item.actualUnit = parsed.data.proposedUnit;
          item.actualPrice = parsed.data.proposedPrice;
          recalculateOrderFinancials(order);
          if (order.pricing.actualGroceryCost > order.pricing.approvedBudget) {
            return res.status(400).json({
              error: `Substitution exceeds approved budget cap (৳${order.pricing.approvedBudget}). Request customer budget approval first.`,
            });
          }
          order.timeline.push({
            status: order.status,
            note: `Substituted "${item.name}" with "${parsed.data.proposedItem}" per customer's allow-similar permission.`,
            actor: req.admin!.name,
            timestamp: now,
          });
        } else {
          item.shoppingStatus = 'SUBSTITUTION_PROPOSED';
          order.timeline.push({
            status: order.status,
            note: `Substitution proposed for "${item.name}" → "${parsed.data.proposedItem}" (৳${parsed.data.proposedPrice}). Awaiting customer confirmation.`,
            actor: req.admin!.name,
            timestamp: now,
          });
        }

        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to propose substitution.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/request-budget-increase',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER', 'SHOPPER']),
    async (req: AuthedAdminRequest, res) => {
      const schema = z.object({
        additionalAmount: z.coerce.number().positive('Additional amount must be positive').max(50000),
        reason: z.string().trim().min(4, 'Explain why extra budget is needed').max(300),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid budget request.' });
      }
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        const now = new Date().toISOString();
        order.pricing.budgetIncreaseRequest = {
          additionalAmount: parsed.data.additionalAmount,
          reason: parsed.data.reason,
          requestedAt: now,
          status: 'PENDING',
        };
        order.timeline.push({
          status: order.status,
          note: `Requested +৳${parsed.data.additionalAmount} budget approval from customer: ${parsed.data.reason}`,
          actor: req.admin!.name,
          timestamp: now,
        });
        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to request budget increase.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/receipts',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER', 'SHOPPER']),
    upload.single('receipt'),
    async (req: AuthedAdminRequest, res) => {
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (!req.file) {
          return res.status(400).json({ error: 'Select a receipt image (JPG, PNG, WEBP) or PDF file.' });
        }

        const detected = detectFileSignature(req.file.buffer);
        if (!detected) {
          return res.status(400).json({ error: 'Unsupported file format. Upload JPG, PNG, WEBP, or PDF only.' });
        }

        const metaSchema = z.object({
          marketName: z.string().trim().min(2, 'Enter market or shop name').max(120),
          receiptAmount: z.coerce.number().min(0).max(500000),
        });
        const parsedMeta = metaSchema.safeParse(req.body);
        if (!parsedMeta.success) {
          return res.status(400).json({ error: parsedMeta.error.issues[0]?.message || 'Invalid receipt details.' });
        }

        fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
        const filename = `rcpt-${crypto.randomUUID()}${detected.ext}`;
        const destPath = path.resolve(RECEIPTS_DIR, filename);
        if (!destPath.startsWith(RECEIPTS_DIR + path.sep)) {
          return res.status(400).json({ error: 'Invalid upload destination.' });
        }
        fs.writeFileSync(destPath, req.file.buffer);

        const now = new Date().toISOString();
        order.receipts.push({
          id: `r-${crypto.randomUUID().slice(0, 8)}`,
          filename,
          originalName: req.file.originalname.slice(0, 120),
          mimeType: detected.mime,
          size: req.file.size,
          marketName: parsedMeta.data.marketName,
          receiptAmount: parsedMeta.data.receiptAmount,
          uploadedBy: req.admin!.name,
          uploadedAt: now,
        });
        order.timeline.push({
          status: order.status,
          note: `Market receipt uploaded from ${parsedMeta.data.marketName} (৳${parsedMeta.data.receiptAmount}).`,
          actor: req.admin!.name,
          timestamp: now,
        });

        const saved = await repository.saveOrder(order);
        res.status(201).json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to upload receipt.' });
      }
    }
  );

  router.delete(
    '/admin/orders/:id/receipts/:receiptId',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER', 'SHOPPER']),
    async (req, res) => {
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        const idx = order.receipts.findIndex((r) => r.id === req.params.receiptId);
        if (idx === -1) return res.status(404).json({ error: 'Receipt not found.' });

        const [removed] = order.receipts.splice(idx, 1);
        const filePath = path.resolve(RECEIPTS_DIR, removed.filename);
        if (filePath.startsWith(RECEIPTS_DIR + path.sep) && fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to remove receipt.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/invoice',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req: AuthedAdminRequest, res) => {
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        recalculateOrderFinancials(order);
        const now = new Date().toISOString();
        order.invoice = {
          invoiceNumber: order.invoice?.invoiceNumber || `INV-${order.orderCode}`,
          generatedAt: now,
          generatedBy: req.admin!.name,
          finalized: true,
        };
        order.timeline.push({
          status: order.status,
          note: `Final transparent invoice ${order.invoice.invoiceNumber} generated (Actual Total: ৳${order.pricing.actualTotal}, Refund Due: ৳${order.pricing.unusedAdvanceRefund}).`,
          actor: req.admin!.name,
          timestamp: now,
        });
        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to generate invoice.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/refund',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req: AuthedAdminRequest, res) => {
      const schema = z.object({
        refundMethod: z.string().trim().min(2).max(60),
        refundReference: z.string().trim().min(2).max(80),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Provide refund method and transaction reference.' });
      }
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        recalculateOrderFinancials(order);
        if (order.pricing.unusedAdvanceRefund <= 0) {
          return res.status(400).json({ error: 'No unused advance refund is due on this order.' });
        }
        const now = new Date().toISOString();
        order.pricing.refundStatus = 'REFUNDED';
        order.pricing.refundMethod = parsed.data.refundMethod;
        order.pricing.refundReference = parsed.data.refundReference;
        order.pricing.refundedAt = now;
        order.timeline.push({
          status: order.status,
          note: `Unused advance of ৳${order.pricing.unusedAdvanceRefund} refunded via ${parsed.data.refundMethod} (Ref: ${parsed.data.refundReference}).`,
          actor: req.admin!.name,
          timestamp: now,
        });
        const saved = await repository.saveOrder(order);
        res.json({ order: saved });
      } catch {
        res.status(500).json({ error: 'Failed to record refund.' });
      }
    }
  );

  // =============================
  // CUSTOMERS, PRICING, AREAS & INQUIRIES
  // =============================
  router.get('/admin/customers', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (_req, res) => {
    try {
      const customers = await repository.listCustomers();
      res.json({ customers });
    } catch {
      res.status(500).json({ error: 'Failed to load customers.' });
    }
  });

  router.patch('/admin/customers/:phone/notes', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (req, res) => {
    const schema = z.object({ notes: z.string().trim().max(500) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid notes.' });
    try {
      await repository.saveCustomerNote(normalizeBdPhone(req.params.phone), parsed.data.notes);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to save customer note.' });
    }
  });

  router.get('/admin/pricing', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (_req, res) => {
    try {
      const servicePackages = await repository.listServicePackages();
      res.json({ servicePackages });
    } catch {
      res.status(500).json({ error: 'Failed to load service pricing.' });
    }
  });

  router.patch('/admin/pricing/:id', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (req, res) => {
    const schema = z.object({
      nameEn: z.string().trim().min(2).max(100).optional(),
      nameBn: z.string().trim().min(2).max(100).optional(),
      tagline: z.string().trim().min(2).max(200).optional(),
      description: z.string().trim().min(4).max(600).optional(),
      idealFor: z.string().trim().min(2).max(150).optional(),
      serviceFee: z.coerce.number().min(0).max(5000).optional(),
      deliveryFee: z.coerce.number().min(0).max(5000).optional(),
      maxItemsGuidance: z.string().trim().max(150).optional(),
      active: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid service package update.' });
    try {
      const updated = await repository.updateServicePackage(req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: 'Service package not found.' });
      res.json({ servicePackage: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update service pricing.' });
    }
  });

  router.get('/admin/areas', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (_req, res) => {
    try {
      const serviceAreas = await repository.listServiceAreas();
      res.json({ serviceAreas });
    } catch {
      res.status(500).json({ error: 'Failed to load service areas.' });
    }
  });

  router.post('/admin/areas', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(100),
      block: z.string().trim().min(1).max(80),
      zone: z.string().trim().min(2).max(120).default('South Banasree, Dhaka'),
      deliveryFeeOverride: z.union([z.coerce.number().min(0).max(2000), z.null()]).optional(),
      active: z.boolean().default(true),
      notes: z.string().trim().max(250).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid area details.' });
    try {
      const area = await repository.createServiceArea({
        id: `area-${crypto.randomUUID().slice(0, 8)}`,
        name: parsed.data.name,
        block: parsed.data.block,
        zone: parsed.data.zone,
        deliveryFeeOverride: parsed.data.deliveryFeeOverride ?? null,
        active: parsed.data.active,
        notes: parsed.data.notes,
        updatedAt: new Date().toISOString(),
      });
      res.status(201).json({ serviceArea: area });
    } catch {
      res.status(500).json({ error: 'Failed to add service area.' });
    }
  });

  router.patch('/admin/areas/:id', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(100).optional(),
      block: z.string().trim().min(1).max(80).optional(),
      zone: z.string().trim().min(2).max(120).optional(),
      deliveryFeeOverride: z.union([z.coerce.number().min(0).max(2000), z.null()]).optional(),
      active: z.boolean().optional(),
      notes: z.string().trim().max(250).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid area update.' });
    try {
      const updated = await repository.updateServiceArea(req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: 'Service area not found.' });
      res.json({ serviceArea: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update service area.' });
    }
  });

  router.delete('/admin/areas/:id', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (req, res) => {
    try {
      const removed = await repository.deleteServiceArea(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Service area not found.' });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete service area.' });
    }
  });

  router.get('/admin/inquiries', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (_req, res) => {
    try {
      const inquiries = await repository.listInquiries();
      res.json({ inquiries });
    } catch {
      res.status(500).json({ error: 'Failed to load inquiries.' });
    }
  });

  router.patch('/admin/inquiries/:id/resolve', requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']), async (req, res) => {
    try {
      const updated = await repository.resolveInquiry(req.params.id);
      if (!updated) return res.status(404).json({ error: 'Inquiry not found.' });
      res.json({ inquiry: updated });
    } catch {
      res.status(500).json({ error: 'Failed to resolve inquiry.' });
    }
  });

  // =============================
  // SMART GROCERY CATALOG & SAVED LISTS (PUBLIC)
  // =============================
  router.get('/catalog', async (req, res) => {
    try {
      let products = (await repository.listCatalogProducts()).filter((p) => p.active);
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const minPrice = typeof req.query.minPrice === 'string' && req.query.minPrice !== '' ? Number(req.query.minPrice) : null;
      const maxPrice = typeof req.query.maxPrice === 'string' && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : null;

      if (category && category !== 'ALL') {
        products = products.filter((p) => p.category === category);
      }
      if (search) {
        products = products.filter(
          (p) =>
            p.nameEn.toLowerCase().includes(search) ||
            p.nameBn.toLowerCase().includes(search) ||
            p.marketNote.toLowerCase().includes(search)
        );
      }
      if (minPrice !== null && Number.isFinite(minPrice)) {
        products = products.filter((p) => p.estimatedPrice >= minPrice);
      }
      if (maxPrice !== null && Number.isFinite(maxPrice)) {
        products = products.filter((p) => p.estimatedPrice <= maxPrice);
      }

      res.json({ products });
    } catch {
      res.status(500).json({ error: 'Unable to load market catalog right now.' });
    }
  });

  // Secure Customer Reorder Lookup (Order ID + matching phone -> returns items with today's updated market prices)
  router.post('/orders/reorder-lookup', async (req, res) => {
    const parsed = trackOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Enter your previous Order ID and phone number.',
      });
    }
    try {
      const normalizedPhone = normalizeBdPhone(parsed.data.phone);
      const order = await repository.getOrderByCodeAndPhone(parsed.data.orderCode, normalizedPhone);
      if (!order) {
        return res.status(404).json({
          error: 'No previous order matched that Order ID and phone number.',
        });
      }

      const catalog = await repository.listCatalogProducts();
      const items: MarketListItem[] = order.items.map((item) => {
        const lowerName = item.name.toLowerCase();
        const matched = catalog.find(
          (p) =>
            p.active &&
            (lowerName.includes(p.nameEn.toLowerCase()) ||
              p.nameEn.toLowerCase().includes(lowerName) ||
              lowerName.includes(p.nameBn.toLowerCase()))
        );
        const unit = matched ? matched.unit : mapOrderUnitToCatalogUnit(item.unit);
        const unitEstimatedPrice = matched
          ? matched.estimatedPrice
          : item.actualPrice && item.actualQuantity
            ? Math.round(item.actualPrice / Math.max(1, item.actualQuantity))
            : item.estimatedPrice
              ? Math.round(item.estimatedPrice / Math.max(1, item.quantity))
              : 100;

        return {
          id: `reorder-${crypto.randomUUID().slice(0, 8)}`,
          productId: matched?.id,
          name: matched ? matched.nameEn : item.name,
          nameBn: matched?.nameBn,
          category: item.category,
          unit,
          unitEstimatedPrice,
          quantity: item.unit === 'g' && unit === '500 GM' ? Math.max(1, Math.round(item.quantity / 500)) : item.quantity,
          qualityPreference: 'Standard / Medium (মাঝারি মান)',
          customNote: item.preference || '',
          isCustom: !matched,
        };
      });

      res.json({
        orderCode: order.orderCode,
        serviceType: order.serviceType,
        items,
      });
    } catch {
      res.status(500).json({ error: 'Unable to prepare reorder list.' });
    }
  });

  // Phone-keyed Saved Market Lists
  router.post('/saved-lists/lookup', async (req, res) => {
    const schema = z.object({ phone: z.string().trim().min(10).max(20) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a valid Bangladesh phone number.' });
    try {
      const lists = await repository.listSavedListsByPhone(normalizeBdPhone(parsed.data.phone));
      res.json({ lists });
    } catch {
      res.status(500).json({ error: 'Failed to load saved lists.' });
    }
  });

  router.post('/saved-lists', async (req, res) => {
    const parsed = savedMarketListInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid market list payload.',
      });
    }
    try {
      const now = new Date().toISOString();
      const subtotal = parsed.data.items.reduce(
        (sum, it) => sum + it.unitEstimatedPrice * it.quantity,
        0
      );
      const saved = await repository.saveMarketList({
        id: `list-${crypto.randomUUID().slice(0, 8)}`,
        name: parsed.data.name,
        phone: normalizeBdPhone(parsed.data.phone),
        items: parsed.data.items,
        estimatedSubtotal: Math.round(subtotal),
        createdAt: now,
        updatedAt: now,
      });
      res.status(201).json({ list: saved });
    } catch {
      res.status(500).json({ error: 'Failed to save market list.' });
    }
  });

  router.delete('/saved-lists/:id', async (req, res) => {
    const phone = typeof req.query.phone === 'string' ? normalizeBdPhone(req.query.phone) : '';
    if (!phone) return res.status(400).json({ error: 'Phone number required to remove saved list.' });
    try {
      const removed = await repository.deleteSavedList(req.params.id, phone);
      if (!removed) return res.status(404).json({ error: 'Saved list not found.' });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete saved list.' });
    }
  });

  // =============================
  // ADMIN DYNAMIC PRICE MANAGEMENT
  // =============================
  router.get(
    '/admin/catalog',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (_req, res) => {
      try {
        const products = await repository.listCatalogProducts();
        res.json({ products });
      } catch {
        res.status(500).json({ error: 'Failed to load dynamic price catalog.' });
      }
    }
  );

  router.post(
    '/admin/catalog',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req, res) => {
      const parsed = catalogProductInputSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid catalog item.',
        });
      }
      try {
        const now = new Date().toISOString();
        const product: CatalogProduct = {
          id: `cat-${crypto.randomUUID().slice(0, 8)}`,
          nameEn: parsed.data.nameEn,
          nameBn: parsed.data.nameBn,
          category: parsed.data.category,
          unit: parsed.data.unit,
          estimatedPrice: parsed.data.estimatedPrice,
          minMarketPrice: parsed.data.minMarketPrice,
          maxMarketPrice: parsed.data.maxMarketPrice,
          imageKey: parsed.data.imageKey,
          customImageUrl: parsed.data.customImageUrl || undefined,
          marketNote: parsed.data.marketNote,
          active: parsed.data.active,
          priceUpdatedAt: now,
        };
        await repository.createCatalogProduct(product);
        res.status(201).json({ product });
      } catch {
        res.status(500).json({ error: 'Failed to add catalog product.' });
      }
    }
  );

  router.patch(
    '/admin/catalog/:id',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req, res) => {
      const schema = z.object({
        nameEn: z.string().trim().min(2).max(100).optional(),
        nameBn: z.string().trim().min(1).max(100).optional(),
        category: z.enum(GROCERY_CATEGORIES).optional(),
        unit: z.enum(CATALOG_UNITS).optional(),
        estimatedPrice: z.coerce.number().positive().max(100000).optional(),
        minMarketPrice: z.coerce.number().min(0).max(100000).optional(),
        maxMarketPrice: z.coerce.number().min(0).max(100000).optional(),
        imageKey: z
          .enum(['vegetables', 'fruits', 'fish', 'meat', 'dairy_eggs', 'spices_pantry'])
          .optional(),
        customImageUrl: z
          .string()
          .trim()
          .refine((v) => v === '' || /^https:\/\/[^\s]+$/i.test(v), 'URL must start with https://')
          .optional(),
        marketNote: z.string().trim().max(220).optional(),
        active: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
      }
      try {
        const updated = await repository.updateCatalogProduct(req.params.id, parsed.data);
        if (!updated) return res.status(404).json({ error: 'Catalog item not found.' });
        res.json({ product: updated });
      } catch {
        res.status(500).json({ error: 'Failed to update catalog item.' });
      }
    }
  );

  router.post(
    '/admin/catalog/bulk-prices',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req, res) => {
      const schema = z.object({
        updates: z
          .array(
            z.object({
              id: z.string().min(1),
              estimatedPrice: z.coerce.number().positive().max(100000),
              minMarketPrice: z.coerce.number().min(0).max(100000).optional(),
              maxMarketPrice: z.coerce.number().min(0).max(100000).optional(),
              active: z.boolean().optional(),
            })
          )
          .min(1),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid bulk price update list.' });
      }
      try {
        const updated = await repository.bulkUpdateCatalogPrices(parsed.data.updates);
        res.json({ updatedCount: updated.length, products: updated });
      } catch {
        res.status(500).json({ error: 'Failed to apply bulk price updates.' });
      }
    }
  );

  router.delete(
    '/admin/catalog/:id',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER']),
    async (req, res) => {
      try {
        const removed = await repository.deleteCatalogProduct(req.params.id);
        if (!removed) return res.status(404).json({ error: 'Catalog item not found.' });
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Failed to delete catalog item.' });
      }
    }
  );

  // Phase 2–4 routes (Customer Dashboard, Photo Approvals, Price History, Smart Suggestions, Recurring Orders)
  registerPhaseFeaturesRoutes(router, requireAdmin);

  return router;
}
