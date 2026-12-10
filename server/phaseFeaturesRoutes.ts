import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  DEFAULT_CUSTOMER_PREFERENCES,
  customerPreferencesInputSchema,
  mapCatalogUnitToOrderItem,
  normalizeBdPhone,
  recurringOrderInputSchema,
  trackOrderSchema,
  type AdminRole,
  type CatalogProduct,
  type DayOfWeek,
  type Order,
  type OrderPhotoApproval,
  type RecurringFrequency,
  type RecurringOrderPlan,
  type SmartSuggestionItem,
} from '../src/shared/types.js';
import {
  extractBearerToken,
  hashPassword,
  signToken,
  verifyPassword,
  verifyToken,
  type AdminTokenPayload,
  type CustomerOrderTokenPayload,
  type CustomerPortalTokenPayload,
} from './auth.js';
import { PHOTOS_DIR } from './db.js';
import { repository } from './repository.js';

interface AuthedPortalRequest extends Request {
  portal?: CustomerPortalTokenPayload;
}

interface AuthedAdminRequest extends Request {
  admin?: AdminTokenPayload;
}

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
});

function detectImageSignature(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: 'image/png', ext: '.png' };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

function computeNextRunDate(dayOfWeek: DayOfWeek, frequency: RecurringFrequency): string {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const targetIdx = dayNames.indexOf(dayOfWeek);
  const now = new Date();
  const todayIdx = now.getDay();
  let diff = (targetIdx - todayIdx + 7) % 7;
  if (diff === 0) {
    diff = frequency === 'BIWEEKLY' ? 14 : frequency === 'TWICE_WEEKLY' ? 3 : 7;
  }
  const next = new Date(now.getTime() + diff * 24 * 60 * 60 * 1000);
  return next.toISOString().slice(0, 10);
}

// Dhaka culinary pairing rules for contextual Smart Suggestions
const PAIRING_RULES: { match: RegExp; suggestKeywords: string[]; label: string }[] = [
  {
    match: /fish|rui|ilish|hilsha|katla|pangas|tilapia|মাছ|রুই|ইলিশ/i,
    suggestKeywords: ['Mustard Oil', 'Green Chili', 'Deshi Onion', 'Coriander', 'Tomato'],
    label: 'Classic pairing for fresh fish curry',
  },
  {
    match: /beef|mutton|chicken|broiler|sonali|মাংস|গরু|মুরগি/i,
    suggestKeywords: ['Deshi Onion', 'Garlic', 'Ginger', 'Miniket', 'Soybean Oil'],
    label: 'Essential spice & rice pairing for meat dishes',
  },
  {
    match: /rice|miniket|chinigura|চাল|মিনিকেট/i,
    suggestKeywords: ['Red Lentil', 'Soybean Oil', 'Farm Eggs', 'Potato'],
    label: 'Everyday household pantry companion',
  },
  {
    match: /potato|spinach|tomato|brinjal|okra|আলু|শাক|টমেটো/i,
    suggestKeywords: ['Green Chili', 'Deshi Onion', 'Mustard Oil', 'Garlic'],
    label: 'Fresh cooking essentials for vegetables',
  },
];

function buildSmartSuggestions(
  catalog: CatalogProduct[],
  pastOrders: Order[],
  currentNames: string[]
): SmartSuggestionItem[] {
  const active = catalog.filter((p) => p.active);
  const currentSet = new Set(currentNames.map((n) => n.toLowerCase()));
  const picked = new Set<string>();
  const results: SmartSuggestionItem[] = [];

  // 1. Frequently ordered items from customer's real order history
  if (pastOrders.length > 0) {
    const freqMap = new Map<string, number>();
    for (const o of pastOrders) {
      for (const it of o.items) {
        const key = it.name.toLowerCase();
        freqMap.set(key, (freqMap.get(key) || 0) + 1);
      }
    }
    const scored = active
      .map((prod) => {
        let score = 0;
        for (const [k, cnt] of freqMap.entries()) {
          if (
            k.includes(prod.nameEn.toLowerCase()) ||
            prod.nameEn.toLowerCase().includes(k) ||
            (prod.nameBn && k.includes(prod.nameBn.toLowerCase()))
          ) {
            score += cnt;
          }
        }
        return { prod, score };
      })
      .filter((x) => x.score > 0 && !currentSet.has(x.prod.nameEn.toLowerCase()))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    for (const s of scored) {
      picked.add(s.prod.id);
      results.push({
        product: s.prod,
        reasonType: 'FREQUENT',
        reasonLabel: `Ordered ${s.score}× in your past bazar`,
      });
    }
  }

  // 2. Contextual pairings based on items currently in customer's Market List
  if (currentNames.length > 0) {
    const joined = currentNames.join(' ');
    for (const rule of PAIRING_RULES) {
      if (!rule.match.test(joined)) continue;
      for (const kw of rule.suggestKeywords) {
        const matchProd = active.find(
          (p) =>
            !picked.has(p.id) &&
            !currentSet.has(p.nameEn.toLowerCase()) &&
            p.nameEn.toLowerCase().includes(kw.toLowerCase())
        );
        if (matchProd && results.length < 6) {
          picked.add(matchProd.id);
          results.push({
            product: matchProd,
            reasonType: 'PAIRING',
            reasonLabel: rule.label,
          });
        }
      }
    }
  }

  // 3. Today's real market price drops (estimatedPrice < previousPrice)
  const drops = active
    .filter(
      (p) =>
        !picked.has(p.id) &&
        !currentSet.has(p.nameEn.toLowerCase()) &&
        typeof p.previousPrice === 'number' &&
        p.estimatedPrice < p.previousPrice
    )
    .sort((a, b) => (b.previousPrice! - b.estimatedPrice) - (a.previousPrice! - a.estimatedPrice))
    .slice(0, 4);

  for (const d of drops) {
    if (results.length >= 6) break;
    picked.add(d.id);
    const diff = d.previousPrice! - d.estimatedPrice;
    results.push({
      product: d,
      reasonType: 'PRICE_DROP',
      reasonLabel: `Down ৳${diff} vs previous market rate`,
      savingsAmount: diff,
    });
  }

  // 4. Fill remaining slots with fresh daily essentials so section is always useful
  const staples = active.filter(
    (p) =>
      !picked.has(p.id) &&
      !currentSet.has(p.nameEn.toLowerCase()) &&
      ['Vegetables', 'Fruits', 'Dairy & Eggs', 'Fish'].includes(p.category)
  );
  for (const st of staples) {
    if (results.length >= 6) break;
    picked.add(st.id);
    results.push({
      product: st,
      reasonType: 'SEASONAL',
      reasonLabel: 'Popular Dhaka morning market pick',
    });
  }

  return results;
}

export function registerPhaseFeaturesRoutes(
  router: Router,
  requireAdmin: (roles?: AdminRole[]) => (req: AuthedAdminRequest, res: Response, next: NextFunction) => void
) {
  const requireCustomerPortal = (
    req: AuthedPortalRequest,
    res: Response,
    next: NextFunction
  ) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({ error: 'Please sign in to your Customer Dashboard.' });
    }
    const payload = verifyToken<CustomerPortalTokenPayload>(token, 'customer_portal');
    if (!payload) {
      return res.status(401).json({ error: 'Customer session expired. Please sign in again.' });
    }
    req.portal = payload;
    next();
  };

  // ======================================================
  // PHASE 2 & 3: CUSTOMER DASHBOARD AUTH & PREFERENCES
  // ======================================================
  router.post('/customer/auth/order-login', async (req, res) => {
    const parsed = trackOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter Order ID and phone.' });
    }
    try {
      const normalizedPhone = normalizeBdPhone(parsed.data.phone);
      const order = await repository.getOrderByCodeAndPhone(
        parsed.data.orderCode.trim().toUpperCase(),
        normalizedPhone
      );
      if (!order) {
        return res.status(404).json({
          error: 'No order matched that Order ID and phone number.',
        });
      }

      const token = signToken({
        kind: 'customer_portal',
        phone: normalizedPhone,
        customerName: order.customerName,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });

      res.json({ portalToken: token, phone: normalizedPhone, customerName: order.customerName });
    } catch {
      res.status(500).json({ error: 'Unable to open customer dashboard.' });
    }
  });

  router.post('/customer/auth/pin-login', async (req, res) => {
    const schema = z.object({
      phone: z.string().trim().min(6, 'Enter a valid Bangladesh phone number'),
      pin: z.string().trim().min(4, 'PIN must be 4 to 8 digits/characters').max(16),
      customerName: z.string().trim().max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid phone or PIN.' });
    }
    try {
      const normalizedPhone = normalizeBdPhone(parsed.data.phone);
      const existingProfile = await repository.getCustomerProfile(normalizedPhone);

      if (existingProfile?.pinHash) {
        if (!verifyPassword(parsed.data.pin, existingProfile.pinHash)) {
          return res.status(401).json({ error: 'Incorrect PIN for this phone number.' });
        }
        const token = signToken({
          kind: 'customer_portal',
          phone: normalizedPhone,
          customerName: existingProfile.preferences.customerName,
          exp: Date.now() + 24 * 60 * 60 * 1000,
        });
        return res.json({
          portalToken: token,
          phone: normalizedPhone,
          customerName: existingProfile.preferences.customerName,
          created: false,
        });
      }

      // Security check: if orders already exist for this phone and no PIN was claimed yet,
      // require verifying via Order ID first so strangers cannot claim an existing customer's history!
      const existingOrders = await repository.findOrdersByPhone(normalizedPhone);
      if (existingOrders.length > 0) {
        return res.status(403).json({
          error:
            'Orders already exist for this phone number. Sign in once with any Order ID + Phone first, then set your quick PIN inside Dashboard.',
        });
      }

      const now = new Date().toISOString();
      const prefs = {
        ...DEFAULT_CUSTOMER_PREFERENCES,
        customerName: parsed.data.customerName?.trim() || '',
        updatedAt: now,
      };
      await repository.upsertCustomerProfile({
        phone: normalizedPhone,
        pinHash: hashPassword(parsed.data.pin),
        preferences: prefs,
        updatedAt: now,
      });

      const token = signToken({
        kind: 'customer_portal',
        phone: normalizedPhone,
        customerName: prefs.customerName,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });

      res.status(201).json({
        portalToken: token,
        phone: normalizedPhone,
        customerName: prefs.customerName,
        created: true,
      });
    } catch {
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  router.post('/customer/auth/set-pin', requireCustomerPortal, async (req: AuthedPortalRequest, res) => {
    const schema = z.object({
      pin: z.string().trim().min(4, 'PIN must be at least 4 characters').max(16),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid PIN.' });
    }
    try {
      const phone = req.portal!.phone;
      const existing = await repository.getCustomerProfile(phone);
      const now = new Date().toISOString();
      await repository.upsertCustomerProfile({
        phone,
        pinHash: hashPassword(parsed.data.pin),
        preferences: existing?.preferences || {
          ...DEFAULT_CUSTOMER_PREFERENCES,
          customerName: req.portal!.customerName || '',
          updatedAt: now,
        },
        updatedAt: now,
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to save quick PIN.' });
    }
  });

  router.get('/customer/dashboard', requireCustomerPortal, async (req: AuthedPortalRequest, res) => {
    try {
      const phone = req.portal!.phone;
      const [orders, savedLists, recurringOrders, profile, catalog] = await Promise.all([
        repository.findOrdersByPhone(phone),
        repository.listSavedListsByPhone(phone),
        repository.listRecurringOrdersByPhone(phone),
        repository.getCustomerProfile(phone),
        repository.listCatalogProducts(),
      ]);

      const latestOrder = orders[0];
      const preferences = profile?.preferences || {
        ...DEFAULT_CUSTOMER_PREFERENCES,
        customerName: latestOrder?.customerName || req.portal!.customerName || '',
        defaultAddress: latestOrder?.address,
      };

      const pendingPhotoApprovals: Array<{
        orderId: string;
        orderCode: string;
        deliveryDate: string;
        photo: OrderPhotoApproval;
      }> = [];
      for (const o of orders) {
        for (const p of o.photoApprovals || []) {
          pendingPhotoApprovals.push({
            orderId: o.id,
            orderCode: o.orderCode,
            deliveryDate: o.deliveryDate,
            photo: p,
          });
        }
      }

      const suggestions = buildSmartSuggestions(catalog, orders, []);

      res.json({
        phone,
        hasPin: Boolean(profile?.pinHash),
        preferences,
        orders,
        savedLists,
        recurringOrders,
        photoApprovals: pendingPhotoApprovals,
        suggestions,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load customer dashboard.' });
    }
  });

  router.put('/customer/preferences', requireCustomerPortal, async (req: AuthedPortalRequest, res) => {
    const parsed = customerPreferencesInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid preferences.' });
    }
    try {
      const phone = req.portal!.phone;
      const existing = await repository.getCustomerProfile(phone);
      const now = new Date().toISOString();
      const preferences = {
        ...parsed.data,
        updatedAt: now,
      };
      await repository.upsertCustomerProfile({
        phone,
        pinHash: existing?.pinHash,
        preferences,
        updatedAt: now,
      });
      res.json({ preferences });
    } catch {
      res.status(500).json({ error: 'Failed to save shopping preferences.' });
    }
  });

  // ======================================================
  // PHASE 3: LIVE SHOPPER PHOTO APPROVALS
  // ======================================================
  router.post(
    '/admin/orders/:id/photos',
    requireAdmin(['SUPER_ADMIN', 'OPERATIONS_MANAGER', 'SHOPPER']),
    photoUpload.single('file'),
    async (req: AuthedAdminRequest, res) => {
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found.' });
        if (!req.file || !req.file.buffer) {
          return res.status(400).json({ error: 'Please select a market photo (JPG, PNG, or WEBP).' });
        }

        const sig = detectImageSignature(req.file.buffer);
        if (!sig) {
          return res.status(400).json({
            error: 'Only verified JPEG, PNG, or WEBP photos are allowed for market photo approval.',
          });
        }

        const metaSchema = z.object({
          itemId: z.string().trim().optional(),
          itemName: z.string().trim().min(2, 'Enter the item name shown in photo').max(120),
          caption: z.string().trim().max(240).optional().default(''),
          weightLabel: z.string().trim().max(60).optional().default(''),
          priceNote: z.string().trim().max(80).optional().default(''),
        });
        const parsed = metaSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid photo details.' });
        }

        fs.mkdirSync(PHOTOS_DIR, { recursive: true });
        const filename = `photo-${order.orderCode}-${crypto.randomUUID().slice(0, 8)}${sig.ext}`;
        const dest = path.resolve(PHOTOS_DIR, filename);
        if (!dest.startsWith(PHOTOS_DIR + path.sep)) {
          return res.status(400).json({ error: 'Invalid photo destination.' });
        }
        fs.writeFileSync(dest, req.file.buffer);

        const now = new Date().toISOString();
        const photoEntry: OrderPhotoApproval = {
          id: `phapp-${crypto.randomUUID().slice(0, 8)}`,
          itemId: parsed.data.itemId || undefined,
          itemName: parsed.data.itemName,
          filename,
          originalName: req.file.originalname.slice(0, 120),
          mimeType: sig.mime,
          size: req.file.size,
          caption: parsed.data.caption || 'Fresh morning market selection awaiting your approval',
          weightLabel: parsed.data.weightLabel,
          priceNote: parsed.data.priceNote,
          status: 'PENDING',
          uploadedBy: req.admin!.name,
          uploadedAt: now,
        };

        order.photoApprovals = [...(order.photoApprovals || []), photoEntry];
        order.timeline.push({
          status: order.status,
          note: `Shopper uploaded live market photo for "${photoEntry.itemName}" awaiting customer approval.`,
          actor: req.admin!.name,
          timestamp: now,
        });
        order.updatedAt = now;
        const saved = await repository.saveOrder(order);
        res.status(201).json({ order: saved, photo: photoEntry });
      } catch {
        res.status(500).json({ error: 'Failed to upload market approval photo.' });
      }
    }
  );

  router.get('/photos/:filename', async (req, res) => {
    const rawName = req.params.filename;
    if (!rawName || !/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      return res.status(400).json({ error: 'Invalid photo filename.' });
    }
    const token = extractBearerToken(req.headers.authorization);
    if (!token) return res.status(401).json({ error: 'Authorization required to view photo.' });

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

    const order = await repository.getOrderByPhotoFilename(rawName);
    if (!order) return res.status(404).json({ error: 'Photo not found.' });

    if (customerPayload && (order.id !== customerPayload.orderId || order.phone !== customerPayload.phone)) {
      return res.status(403).json({ error: 'Access denied to this photo.' });
    }
    if (portalPayload && order.phone !== portalPayload.phone) {
      return res.status(403).json({ error: 'Access denied to this photo.' });
    }

    const resolvedPath = path.resolve(PHOTOS_DIR, rawName);
    if (!resolvedPath.startsWith(PHOTOS_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid photo path.' });
    }
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'Photo file missing on server.' });
    }

    const photoMeta = (order.photoApprovals || []).find((p) => p.filename === rawName);
    res.setHeader('Content-Type', photoMeta?.mimeType || 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  });

  const handlePhotoDecision = async (
    order: Order,
    body: unknown
  ): Promise<{ error?: string; order?: Order }> => {
    const schema = z.object({
      photoId: z.string().min(1),
      decision: z.enum(['APPROVED', 'REJECTED']),
      customerNote: z.string().trim().max(240).optional().default(''),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return { error: 'Invalid photo approval decision.' };
    }
    const list = order.photoApprovals || [];
    const target = list.find((p) => p.id === parsed.data.photoId);
    if (!target) {
      return { error: 'Photo approval item not found.' };
    }
    const now = new Date().toISOString();
    target.status = parsed.data.decision;
    target.customerNote = parsed.data.customerNote || undefined;
    target.decidedAt = now;

    order.timeline.push({
      status: order.status,
      note:
        parsed.data.decision === 'APPROVED'
          ? `Customer APPROVED market photo for "${target.itemName}"${parsed.data.customerNote ? ` — "${parsed.data.customerNote}"` : ''}.`
          : `Customer requested fresh replacement for "${target.itemName}"${parsed.data.customerNote ? ` — "${parsed.data.customerNote}"` : ''}.`,
      actor: order.customerName,
      timestamp: now,
    });
    order.updatedAt = now;
    const saved = await repository.saveOrder(order);
    return { order: saved };
  };

  router.post('/orders/mine/photo-decision', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    const customer = token ? verifyToken<CustomerOrderTokenPayload>(token, 'customer') : null;
    if (!customer) return res.status(401).json({ error: 'Customer order session required.' });

    try {
      const order = await repository.getOrderById(customer.orderId);
      if (!order || order.phone !== customer.phone) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const result = await handlePhotoDecision(order, req.body);
      if (result.error) return res.status(400).json({ error: result.error });
      res.json({ order: result.order });
    } catch {
      res.status(500).json({ error: 'Failed to save photo approval decision.' });
    }
  });

  router.post(
    '/customer/orders/:id/photo-decision',
    requireCustomerPortal,
    async (req: AuthedPortalRequest, res) => {
      try {
        const order = await repository.getOrderById(req.params.id);
        if (!order || order.phone !== req.portal!.phone) {
          return res.status(404).json({ error: 'Order not found.' });
        }
        const result = await handlePhotoDecision(order, req.body);
        if (result.error) return res.status(400).json({ error: result.error });
        res.json({ order: result.order });
      } catch {
        res.status(500).json({ error: 'Failed to save photo approval decision.' });
      }
    }
  );

  // ======================================================
  // PHASE 4: PRICE HISTORY & SMART SUGGESTIONS
  // ======================================================
  router.get('/catalog/:id/price-history', async (req, res) => {
    try {
      const catalog = await repository.listCatalogProducts();
      const product = catalog.find((p) => p.id === req.params.id);
      if (!product) return res.status(404).json({ error: 'Catalog item not found.' });

      let history = await repository.listPriceHistory(product.id);
      if (history.length === 0) {
        history = [
          {
            id: `ph-now-${product.id}`,
            productId: product.id,
            price: product.estimatedPrice,
            minMarketPrice: product.minMarketPrice,
            maxMarketPrice: product.maxMarketPrice,
            recordedAt: product.priceUpdatedAt,
            source: 'MARKET_GUIDE',
          },
        ];
      }

      const prices = history.map((h) => h.price);
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      const avg = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
      const first = prices[0];
      const latest = prices[prices.length - 1];
      const changePct = first > 0 ? Math.round(((latest - first) / first) * 1000) / 10 : 0;

      res.json({
        product,
        history,
        stats: { min, max, avg, changePct, points: history.length },
      });
    } catch {
      res.status(500).json({ error: 'Failed to load price history.' });
    }
  });

  router.post('/catalog/suggestions', async (req, res) => {
    try {
      const schema = z.object({
        currentItemNames: z.array(z.string()).max(60).optional().default([]),
      });
      const parsed = schema.safeParse(req.body || {});
      const currentNames = parsed.success ? parsed.data.currentItemNames : [];

      const token = extractBearerToken(req.headers.authorization);
      const portal = token ? verifyToken<CustomerPortalTokenPayload>(token, 'customer_portal') : null;

      const [catalog, pastOrders] = await Promise.all([
        repository.listCatalogProducts(),
        portal ? repository.findOrdersByPhone(portal.phone) : Promise.resolve([]),
      ]);

      const suggestions = buildSmartSuggestions(catalog, pastOrders, currentNames);
      res.json({ suggestions, personalized: Boolean(portal && pastOrders.length > 0) });
    } catch {
      res.status(500).json({ error: 'Failed to compute smart suggestions.' });
    }
  });

  // ======================================================
  // PHASE 4: RECURRING ORDERS (SCHEDULED BAZAR)
  // ======================================================
  router.get('/customer/recurring', requireCustomerPortal, async (req: AuthedPortalRequest, res) => {
    try {
      const plans = await repository.listRecurringOrdersByPhone(req.portal!.phone);
      res.json({ plans });
    } catch {
      res.status(500).json({ error: 'Failed to load recurring schedules.' });
    }
  });

  router.post('/customer/recurring', requireCustomerPortal, async (req: AuthedPortalRequest, res) => {
    const parsed = recurringOrderInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Check recurring schedule fields.',
      });
    }
    try {
      const now = new Date().toISOString();
      const phone = req.portal!.phone;
      const plan: RecurringOrderPlan = {
        id: `rec-${crypto.randomUUID().slice(0, 8)}`,
        phone,
        title: parsed.data.title,
        serviceType: parsed.data.serviceType,
        frequency: parsed.data.frequency,
        deliveryDayOfWeek: parsed.data.deliveryDayOfWeek,
        eveningSlot: parsed.data.eveningSlot,
        estimatedBudget: parsed.data.estimatedBudget,
        items: parsed.data.items,
        address: parsed.data.address,
        customerName: parsed.data.customerName,
        whatsapp: normalizeBdPhone(parsed.data.whatsapp || phone),
        substitutionPermission: parsed.data.substitutionPermission,
        active: true,
        nextRunDate: computeNextRunDate(parsed.data.deliveryDayOfWeek, parsed.data.frequency),
        createdAt: now,
        updatedAt: now,
      };
      await repository.saveRecurringOrder(plan);
      res.status(201).json({ plan });
    } catch {
      res.status(500).json({ error: 'Failed to save recurring order schedule.' });
    }
  });

  router.patch(
    '/customer/recurring/:id',
    requireCustomerPortal,
    async (req: AuthedPortalRequest, res) => {
      const schema = z.object({
        active: z.boolean().optional(),
        frequency: z.enum(['WEEKLY', 'BIWEEKLY', 'TWICE_WEEKLY']).optional(),
        deliveryDayOfWeek: z
          .enum(['Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'])
          .optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid schedule update.' });
      try {
        const plan = await repository.getRecurringOrderById(req.params.id);
        if (!plan || plan.phone !== req.portal!.phone) {
          return res.status(404).json({ error: 'Recurring schedule not found.' });
        }
        const nextFreq = parsed.data.frequency ?? plan.frequency;
        const nextDay = parsed.data.deliveryDayOfWeek ?? plan.deliveryDayOfWeek;
        const updated: RecurringOrderPlan = {
          ...plan,
          active: parsed.data.active ?? plan.active,
          frequency: nextFreq,
          deliveryDayOfWeek: nextDay,
          nextRunDate: computeNextRunDate(nextDay, nextFreq),
          updatedAt: new Date().toISOString(),
        };
        await repository.saveRecurringOrder(updated);
        res.json({ plan: updated });
      } catch {
        res.status(500).json({ error: 'Failed to update recurring schedule.' });
      }
    }
  );

  router.delete(
    '/customer/recurring/:id',
    requireCustomerPortal,
    async (req: AuthedPortalRequest, res) => {
      try {
        const removed = await repository.deleteRecurringOrder(req.params.id, req.portal!.phone);
        if (!removed) return res.status(404).json({ error: 'Recurring schedule not found.' });
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Failed to delete recurring schedule.' });
      }
    }
  );

  router.post(
    '/customer/recurring/:id/trigger',
    requireCustomerPortal,
    async (req: AuthedPortalRequest, res) => {
      try {
        const plan = await repository.getRecurringOrderById(req.params.id);
        if (!plan || plan.phone !== req.portal!.phone) {
          return res.status(404).json({ error: 'Recurring schedule not found.' });
        }
        const [packages, areas, catalog] = await Promise.all([
          repository.listServicePackages(),
          repository.listServiceAreas(),
          repository.listCatalogProducts(),
        ]);
        const pkg = packages.find((p) => p.code === plan.serviceType) || packages[0];
        const area = areas.find(
          (a) => a.block.toLowerCase() === plan.address.block.toLowerCase()
        );
        const serviceFee = pkg?.serviceFee ?? 100;
        const deliveryFee =
          area && typeof area.deliveryFeeOverride === 'number'
            ? area.deliveryFeeOverride
            : pkg?.deliveryFee ?? 50;

        const now = new Date();
        const isoNow = now.toISOString();
        const deliveryDate = new Date(
          now.getHours() >= 14 ? now.getTime() + 24 * 60 * 60 * 1000 : now.getTime()
        )
          .toISOString()
          .slice(0, 10);

        // Refresh prices from today's live catalog
        const orderItems = plan.items.map((it, idx) => {
          const matched = catalog.find(
            (c) =>
              (it.productId && c.id === it.productId) ||
              c.nameEn.toLowerCase() === it.name.toLowerCase()
          );
          const mapped = mapCatalogUnitToOrderItem(it.unit, it.quantity);
          const estLine = Math.round((matched?.estimatedPrice ?? it.unitEstimatedPrice) * it.quantity);
          return {
            id: `item-${idx + 1}-${crypto.randomUUID().slice(0, 6)}`,
            name: it.nameBn && !it.name.includes(it.nameBn) ? `${it.name} (${it.nameBn})` : it.name,
            category: it.category,
            quantity: mapped.quantity,
            unit: mapped.unit,
            preference: [it.qualityPreference, it.customNote].filter(Boolean).join(' · '),
            estimatedPrice: estLine,
            shoppingStatus: 'PENDING' as const,
          };
        });

        const estGrocery = Math.max(
          plan.estimatedBudget,
          orderItems.reduce((s, i) => s + i.estimatedPrice, 0)
        );
        const orderCode = `BB-${now.getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

        const newOrder: Order = {
          id: `ord-${crypto.randomUUID()}`,
          orderCode,
          status: 'PENDING_REVIEW',
          serviceType: plan.serviceType,
          customerName: plan.customerName,
          phone: plan.phone,
          whatsapp: plan.whatsapp,
          address: plan.address,
          items: orderItems,
          preferences: `Recurring Plan: ${plan.title}`,
          deliveryDate,
          eveningSlot: plan.eveningSlot,
          estimatedBudget: estGrocery,
          substitutionPermission: plan.substitutionPermission,
          additionalNotes: `Scheduled ${plan.frequency.toLowerCase()} recurring bazar`,
          pricing: {
            estimatedGroceryCost: 0,
            serviceFee,
            deliveryFee,
            estimatedTotal: serviceFee + deliveryFee,
            approvedBudget: 0,
            estimateApprovedByCustomer: false,
            actualGroceryCost: 0,
            actualTotal: 0,
            unusedAdvanceRefund: 0,
            extraPayable: 0,
            refundStatus: 'NOT_APPLICABLE',
          },
          payment: { status: 'UNPAID', verifiedAmount: 0 },
          receipts: [],
          photoApprovals: [],
          timeline: [
            {
              status: 'PENDING_REVIEW',
              note: `Order created from recurring bazar schedule "${plan.title}" (${orderItems.length} items).`,
              actor: plan.customerName,
              timestamp: isoNow,
            },
          ],
          createdAt: isoNow,
          updatedAt: isoNow,
        };

        await repository.saveOrder(newOrder);

        const updatedPlan: RecurringOrderPlan = {
          ...plan,
          lastTriggeredAt: isoNow,
          nextRunDate: computeNextRunDate(plan.deliveryDayOfWeek, plan.frequency),
          updatedAt: isoNow,
        };
        await repository.saveRecurringOrder(updatedPlan);

        const customerToken = signToken({
          kind: 'customer',
          orderId: newOrder.id,
          orderCode: newOrder.orderCode,
          phone: newOrder.phone,
          exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
        });

        res.status(201).json({ order: newOrder, customerToken, plan: updatedPlan });
      } catch {
        res.status(500).json({ error: 'Failed to place recurring order.' });
      }
    }
  );
}
