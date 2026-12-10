import crypto from 'crypto';
import type {
  AdminUserPublic,
  CatalogProduct,
  ContactInquiry,
  CustomerSummary,
  Order,
  PriceHistoryEntry,
  RecurringOrderPlan,
  SavedMarketList,
  ServiceArea,
  ServicePackage,
} from '../src/shared/types.js';
import {
  getPgPool,
  readLocalStore,
  writeLocalStore,
  type StoredAdminUser,
  type StoredCustomerProfile,
} from './db.js';

export function toPublicAdmin(user: StoredAdminUser): AdminUserPublic {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  };
}

export const repository = {
  // --- Service Packages ---
  async listServicePackages(): Promise<ServicePackage[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: ServicePackage }>(
        'SELECT payload FROM bb_service_packages ORDER BY id ASC'
      );
      return res.rows.map((r) => r.payload);
    }
    return readLocalStore().servicePackages;
  },

  async updateServicePackage(id: string, patch: Partial<ServicePackage>): Promise<ServicePackage | null> {
    const updatedAt = new Date().toISOString();
    const pool = getPgPool();
    if (pool) {
      const existing = await pool.query<{ payload: ServicePackage }>(
        'SELECT payload FROM bb_service_packages WHERE id = $1',
        [id]
      );
      if (existing.rows.length === 0) return null;
      const merged: ServicePackage = { ...existing.rows[0].payload, ...patch, updatedAt };
      await pool.query(
        'UPDATE bb_service_packages SET payload = $1::jsonb, updated_at = $2 WHERE id = $3',
        [JSON.stringify(merged), updatedAt, id]
      );
      return merged;
    }
    const store = readLocalStore();
    const idx = store.servicePackages.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    store.servicePackages[idx] = { ...store.servicePackages[idx], ...patch, updatedAt };
    writeLocalStore(store);
    return store.servicePackages[idx];
  },

  // --- Service Areas ---
  async listServiceAreas(): Promise<ServiceArea[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: ServiceArea }>(
        'SELECT payload FROM bb_service_areas ORDER BY name ASC, block ASC'
      );
      return res.rows.map((r) => r.payload);
    }
    return readLocalStore().serviceAreas;
  },

  async createServiceArea(area: ServiceArea): Promise<ServiceArea> {
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        'INSERT INTO bb_service_areas (id, name, block, active, payload, updated_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6)',
        [area.id, area.name, area.block, area.active, JSON.stringify(area), area.updatedAt]
      );
      return area;
    }
    const store = readLocalStore();
    store.serviceAreas.push(area);
    writeLocalStore(store);
    return area;
  },

  async updateServiceArea(id: string, patch: Partial<ServiceArea>): Promise<ServiceArea | null> {
    const updatedAt = new Date().toISOString();
    const pool = getPgPool();
    if (pool) {
      const existing = await pool.query<{ payload: ServiceArea }>(
        'SELECT payload FROM bb_service_areas WHERE id = $1',
        [id]
      );
      if (existing.rows.length === 0) return null;
      const merged: ServiceArea = { ...existing.rows[0].payload, ...patch, updatedAt };
      await pool.query(
        'UPDATE bb_service_areas SET name = $1, block = $2, active = $3, payload = $4::jsonb, updated_at = $5 WHERE id = $6',
        [merged.name, merged.block, merged.active, JSON.stringify(merged), updatedAt, id]
      );
      return merged;
    }
    const store = readLocalStore();
    const idx = store.serviceAreas.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    store.serviceAreas[idx] = { ...store.serviceAreas[idx], ...patch, updatedAt };
    writeLocalStore(store);
    return store.serviceAreas[idx];
  },

  async deleteServiceArea(id: string): Promise<boolean> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query('DELETE FROM bb_service_areas WHERE id = $1', [id]);
      return (res.rowCount ?? 0) > 0;
    }
    const store = readLocalStore();
    const before = store.serviceAreas.length;
    store.serviceAreas = store.serviceAreas.filter((a) => a.id !== id);
    if (store.serviceAreas.length === before) return false;
    writeLocalStore(store);
    return true;
  },

  // --- Orders ---
  async createOrder(order: Order): Promise<Order> {
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        'INSERT INTO bb_orders (id, order_code, phone, status, delivery_date, created_at, updated_at, payload) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)',
        [
          order.id,
          order.orderCode.toUpperCase(),
          order.phone,
          order.status,
          order.deliveryDate,
          order.createdAt,
          order.updatedAt,
          JSON.stringify(order),
        ]
      );
      return order;
    }
    const store = readLocalStore();
    store.orders.unshift(order);
    writeLocalStore(store);
    return order;
  },

  async listOrders(): Promise<Order[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: Order }>(
        'SELECT payload FROM bb_orders ORDER BY created_at DESC'
      );
      return res.rows.map((r) => r.payload);
    }
    return readLocalStore().orders.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async getOrderById(id: string): Promise<Order | null> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: Order }>(
        'SELECT payload FROM bb_orders WHERE id = $1',
        [id]
      );
      return res.rows[0]?.payload ?? null;
    }
    return readLocalStore().orders.find((o) => o.id === id) ?? null;
  },

  async getOrderByCodeAndPhone(orderCode: string, normalizedPhone: string): Promise<Order | null> {
    const upperCode = orderCode.trim().toUpperCase();
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: Order }>(
        'SELECT payload FROM bb_orders WHERE UPPER(order_code) = $1 AND phone = $2',
        [upperCode, normalizedPhone]
      );
      return res.rows[0]?.payload ?? null;
    }
    return (
      readLocalStore().orders.find(
        (o) => o.orderCode.toUpperCase() === upperCode && o.phone === normalizedPhone
      ) ?? null
    );
  },

  async getOrderByReceiptFilename(filename: string): Promise<Order | null> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: Order }>(
        `SELECT payload FROM bb_orders
         WHERE EXISTS (
           SELECT 1 FROM jsonb_array_elements(payload->'receipts') AS r
           WHERE r->>'filename' = $1
         )
         LIMIT 1`,
        [filename]
      );
      return res.rows[0]?.payload ?? null;
    }
    return (
      readLocalStore().orders.find((o) => o.receipts.some((r) => r.filename === filename)) ?? null
    );
  },

  async saveOrder(order: Order): Promise<Order> {
    const updated: Order = { ...order, updatedAt: new Date().toISOString() };
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        'UPDATE bb_orders SET status = $1, delivery_date = $2, updated_at = $3, payload = $4::jsonb WHERE id = $5',
        [updated.status, updated.deliveryDate, updated.updatedAt, JSON.stringify(updated), updated.id]
      );
      return updated;
    }
    const store = readLocalStore();
    const idx = store.orders.findIndex((o) => o.id === updated.id);
    if (idx === -1) {
      store.orders.unshift(updated);
    } else {
      store.orders[idx] = updated;
    }
    writeLocalStore(store);
    return updated;
  },

  // --- Customers (derived strictly from real orders + optional admin notes) ---
  async listCustomers(): Promise<CustomerSummary[]> {
    const orders = await this.listOrders();
    const notesMap = new Map<string, string>();
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ phone: string; notes: string }>(
        'SELECT phone, notes FROM bb_customer_notes'
      );
      for (const row of res.rows) notesMap.set(row.phone, row.notes);
    } else {
      for (const n of readLocalStore().customerNotes) notesMap.set(n.phone, n.notes);
    }

    const byPhone = new Map<string, CustomerSummary>();
    for (const order of orders) {
      const existing = byPhone.get(order.phone);
      const spent =
        order.status === 'DELIVERED'
          ? order.pricing.actualTotal || order.pricing.estimatedTotal
          : 0;
      if (!existing) {
        byPhone.set(order.phone, {
          id: `cust-${order.phone}`,
          name: order.customerName,
          phone: order.phone,
          whatsapp: order.whatsapp,
          latestAddress: order.address,
          orderCount: 1,
          completedOrders: order.status === 'DELIVERED' ? 1 : 0,
          totalSpent: spent,
          lastOrderAt: order.createdAt,
          notes: notesMap.get(order.phone) || '',
        });
      } else {
        existing.orderCount += 1;
        if (order.status === 'DELIVERED') {
          existing.completedOrders += 1;
          existing.totalSpent += spent;
        }
        if (new Date(order.createdAt).getTime() > new Date(existing.lastOrderAt).getTime()) {
          existing.lastOrderAt = order.createdAt;
          existing.name = order.customerName;
          existing.whatsapp = order.whatsapp;
          existing.latestAddress = order.address;
        }
      }
    }

    return Array.from(byPhone.values()).sort(
      (a, b) => new Date(b.lastOrderAt).getTime() - new Date(a.lastOrderAt).getTime()
    );
  },

  async saveCustomerNote(phone: string, notes: string): Promise<void> {
    const updatedAt = new Date().toISOString();
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        `INSERT INTO bb_customer_notes (phone, notes, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (phone) DO UPDATE SET notes = EXCLUDED.notes, updated_at = EXCLUDED.updated_at`,
        [phone, notes, updatedAt]
      );
      return;
    }
    const store = readLocalStore();
    const idx = store.customerNotes.findIndex((n) => n.phone === phone);
    if (idx === -1) {
      store.customerNotes.push({ phone, notes, updatedAt });
    } else {
      store.customerNotes[idx] = { phone, notes, updatedAt };
    }
    writeLocalStore(store);
  },

  // --- Admin Users ---
  async countAdminUsers(): Promise<number> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM bb_admin_users');
      return res.rows[0]?.cnt ?? 0;
    }
    return readLocalStore().adminUsers.length;
  },

  async listAdminUsers(): Promise<AdminUserPublic[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{
        id: string;
        name: string;
        email: string;
        role: StoredAdminUser['role'];
        active: boolean;
        created_at: Date | string;
      }>('SELECT id, name, email, role, active, created_at FROM bb_admin_users ORDER BY created_at ASC');
      return res.rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        role: r.role,
        active: r.active,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      }));
    }
    return readLocalStore().adminUsers.map(toPublicAdmin);
  },

  async findAdminByEmail(email: string): Promise<StoredAdminUser | null> {
    const normalized = email.trim().toLowerCase();
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{
        id: string;
        name: string;
        email: string;
        role: StoredAdminUser['role'];
        active: boolean;
        password_hash: string;
        created_at: Date | string;
      }>(
        'SELECT id, name, email, role, active, password_hash, created_at FROM bb_admin_users WHERE LOWER(email) = $1 LIMIT 1',
        [normalized]
      );
      const r = res.rows[0];
      if (!r) return null;
      return {
        id: r.id,
        name: r.name,
        email: r.email,
        role: r.role,
        active: r.active,
        passwordHash: r.password_hash,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      };
    }
    return readLocalStore().adminUsers.find((u) => u.email.toLowerCase() === normalized) ?? null;
  },

  async createAdminUser(user: StoredAdminUser): Promise<AdminUserPublic> {
    const normalized = { ...user, email: user.email.trim().toLowerCase() };
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        'INSERT INTO bb_admin_users (id, email, name, role, active, password_hash, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          normalized.id,
          normalized.email,
          normalized.name,
          normalized.role,
          normalized.active,
          normalized.passwordHash,
          normalized.createdAt,
        ]
      );
      return toPublicAdmin(normalized);
    }
    const store = readLocalStore();
    store.adminUsers.push(normalized);
    writeLocalStore(store);
    return toPublicAdmin(normalized);
  },

  async updateAdminUser(
    id: string,
    patch: Partial<Pick<StoredAdminUser, 'name' | 'role' | 'active'>>
  ): Promise<AdminUserPublic | null> {
    const pool = getPgPool();
    if (pool) {
      const existing = await pool.query<{
        id: string;
        name: string;
        email: string;
        role: StoredAdminUser['role'];
        active: boolean;
        created_at: Date | string;
      }>('SELECT id, name, email, role, active, created_at FROM bb_admin_users WHERE id = $1', [id]);
      const row = existing.rows[0];
      if (!row) return null;
      const nextName = patch.name ?? row.name;
      const nextRole = patch.role ?? row.role;
      const nextActive = patch.active ?? row.active;
      await pool.query(
        'UPDATE bb_admin_users SET name = $1, role = $2, active = $3 WHERE id = $4',
        [nextName, nextRole, nextActive, id]
      );
      return {
        id: row.id,
        name: nextName,
        email: row.email,
        role: nextRole,
        active: nextActive,
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      };
    }
    const store = readLocalStore();
    const idx = store.adminUsers.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    store.adminUsers[idx] = { ...store.adminUsers[idx], ...patch };
    writeLocalStore(store);
    return toPublicAdmin(store.adminUsers[idx]);
  },

  // --- Contact Inquiries ---
  async createInquiry(inquiry: ContactInquiry): Promise<ContactInquiry> {
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        'INSERT INTO bb_inquiries (id, name, phone, subject, message, status, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          inquiry.id,
          inquiry.name,
          inquiry.phone,
          inquiry.subject,
          inquiry.message,
          inquiry.status,
          inquiry.createdAt,
        ]
      );
      return inquiry;
    }
    const store = readLocalStore();
    store.inquiries.unshift(inquiry);
    writeLocalStore(store);
    return inquiry;
  },

  async listInquiries(): Promise<ContactInquiry[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{
        id: string;
        name: string;
        phone: string;
        subject: string;
        message: string;
        status: 'NEW' | 'RESOLVED';
        created_at: Date | string;
      }>('SELECT id, name, phone, subject, message, status, created_at FROM bb_inquiries ORDER BY created_at DESC');
      return res.rows.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        subject: r.subject,
        message: r.message,
        status: r.status,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      }));
    }
    return readLocalStore().inquiries;
  },

  async resolveInquiry(id: string): Promise<ContactInquiry | null> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{
        id: string;
        name: string;
        phone: string;
        subject: string;
        message: string;
        status: 'NEW' | 'RESOLVED';
        created_at: Date | string;
      }>(
        "UPDATE bb_inquiries SET status = 'RESOLVED' WHERE id = $1 RETURNING id, name, phone, subject, message, status, created_at",
        [id]
      );
      const r = res.rows[0];
      if (!r) return null;
      return {
        id: r.id,
        name: r.name,
        phone: r.phone,
        subject: r.subject,
        message: r.message,
        status: r.status,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      };
    }
    const store = readLocalStore();
    const idx = store.inquiries.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    store.inquiries[idx].status = 'RESOLVED';
    writeLocalStore(store);
    return store.inquiries[idx];
  },

  // --- Smart Grocery Catalog (Dynamic Market Price Guide) ---
  async listCatalogProducts(): Promise<CatalogProduct[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: CatalogProduct }>(
        'SELECT payload FROM bb_catalog_products ORDER BY category ASC, id ASC'
      );
      return res.rows.map((r) => r.payload);
    }
    return readLocalStore().catalogProducts;
  },

  async createCatalogProduct(product: CatalogProduct): Promise<CatalogProduct> {
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        'INSERT INTO bb_catalog_products (id, category, active, estimated_price, payload, updated_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6)',
        [
          product.id,
          product.category,
          product.active,
          product.estimatedPrice,
          JSON.stringify(product),
          product.priceUpdatedAt,
        ]
      );
      await this.recordPriceHistory({
        id: `ph-${crypto.randomUUID().slice(0, 10)}`,
        productId: product.id,
        price: product.estimatedPrice,
        minMarketPrice: product.minMarketPrice,
        maxMarketPrice: product.maxMarketPrice,
        recordedAt: product.priceUpdatedAt,
        source: 'ADMIN_UPDATE',
      });
      return product;
    }
    const store = readLocalStore();
    store.catalogProducts.unshift(product);
    store.priceHistory.push({
      id: `ph-${crypto.randomUUID().slice(0, 10)}`,
      productId: product.id,
      price: product.estimatedPrice,
      minMarketPrice: product.minMarketPrice,
      maxMarketPrice: product.maxMarketPrice,
      recordedAt: product.priceUpdatedAt,
      source: 'ADMIN_UPDATE',
    });
    writeLocalStore(store);
    return product;
  },

  async updateCatalogProduct(
    id: string,
    patch: Partial<CatalogProduct>
  ): Promise<CatalogProduct | null> {
    const now = new Date().toISOString();
    const pool = getPgPool();
    if (pool) {
      const existingRes = await pool.query<{ payload: CatalogProduct }>(
        'SELECT payload FROM bb_catalog_products WHERE id = $1',
        [id]
      );
      if (existingRes.rows.length === 0) return null;
      const prev = existingRes.rows[0].payload;
      const priceChanged =
        typeof patch.estimatedPrice === 'number' && patch.estimatedPrice !== prev.estimatedPrice;
      const merged: CatalogProduct = {
        ...prev,
        ...patch,
        previousPrice: priceChanged ? prev.estimatedPrice : prev.previousPrice,
        priceUpdatedAt: priceChanged ? now : patch.priceUpdatedAt || prev.priceUpdatedAt,
      };
      await pool.query(
        'UPDATE bb_catalog_products SET category = $1, active = $2, estimated_price = $3, payload = $4::jsonb, updated_at = $5 WHERE id = $6',
        [merged.category, merged.active, merged.estimatedPrice, JSON.stringify(merged), now, id]
      );
      if (priceChanged) {
        await this.recordPriceHistory({
          id: `ph-${crypto.randomUUID().slice(0, 10)}`,
          productId: id,
          price: merged.estimatedPrice,
          minMarketPrice: merged.minMarketPrice,
          maxMarketPrice: merged.maxMarketPrice,
          recordedAt: now,
          source: 'ADMIN_UPDATE',
        });
      }
      return merged;
    }

    const store = readLocalStore();
    const idx = store.catalogProducts.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const prev = store.catalogProducts[idx];
    const priceChanged =
      typeof patch.estimatedPrice === 'number' && patch.estimatedPrice !== prev.estimatedPrice;
    const merged: CatalogProduct = {
      ...prev,
      ...patch,
      previousPrice: priceChanged ? prev.estimatedPrice : prev.previousPrice,
      priceUpdatedAt: priceChanged ? now : patch.priceUpdatedAt || prev.priceUpdatedAt,
    };
    store.catalogProducts[idx] = merged;
    if (priceChanged) {
      store.priceHistory.push({
        id: `ph-${crypto.randomUUID().slice(0, 10)}`,
        productId: id,
        price: merged.estimatedPrice,
        minMarketPrice: merged.minMarketPrice,
        maxMarketPrice: merged.maxMarketPrice,
        recordedAt: now,
        source: 'ADMIN_UPDATE',
      });
    }
    writeLocalStore(store);
    return merged;
  },

  async bulkUpdateCatalogPrices(
    updates: {
      id: string;
      estimatedPrice: number;
      minMarketPrice?: number;
      maxMarketPrice?: number;
      active?: boolean;
    }[]
  ): Promise<CatalogProduct[]> {
    const results: CatalogProduct[] = [];
    for (const u of updates) {
      const updated = await this.updateCatalogProduct(u.id, {
        estimatedPrice: u.estimatedPrice,
        minMarketPrice: u.minMarketPrice,
        maxMarketPrice: u.maxMarketPrice,
        active: u.active,
      });
      if (updated) results.push(updated);
    }
    return results;
  },

  async deleteCatalogProduct(id: string): Promise<boolean> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query('DELETE FROM bb_catalog_products WHERE id = $1', [id]);
      return (res.rowCount ?? 0) > 0;
    }
    const store = readLocalStore();
    const before = store.catalogProducts.length;
    store.catalogProducts = store.catalogProducts.filter((p) => p.id !== id);
    if (store.catalogProducts.length === before) return false;
    writeLocalStore(store);
    return true;
  },

  // --- Saved Market Lists (Phone-keyed reuse) ---
  async listSavedListsByPhone(normalizedPhone: string): Promise<SavedMarketList[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: SavedMarketList }>(
        'SELECT payload FROM bb_saved_lists WHERE phone = $1 ORDER BY updated_at DESC',
        [normalizedPhone]
      );
      return res.rows.map((r) => r.payload);
    }
    return readLocalStore()
      .savedLists.filter((l) => l.phone === normalizedPhone)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  async saveMarketList(list: SavedMarketList): Promise<SavedMarketList> {
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        `INSERT INTO bb_saved_lists (id, phone, name, payload, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, $5)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`,
        [list.id, list.phone || '', list.name, JSON.stringify(list), list.updatedAt]
      );
      return list;
    }
    const store = readLocalStore();
    const idx = store.savedLists.findIndex((l) => l.id === list.id);
    if (idx === -1) store.savedLists.unshift(list);
    else store.savedLists[idx] = list;
    writeLocalStore(store);
    return list;
  },

  async deleteSavedList(id: string, normalizedPhone: string): Promise<boolean> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query(
        'DELETE FROM bb_saved_lists WHERE id = $1 AND phone = $2',
        [id, normalizedPhone]
      );
      return (res.rowCount ?? 0) > 0;
    }
    const store = readLocalStore();
    const before = store.savedLists.length;
    store.savedLists = store.savedLists.filter(
      (l) => !(l.id === id && l.phone === normalizedPhone)
    );
    if (store.savedLists.length === before) return false;
    writeLocalStore(store);
    return true;
  },

  // --- Phase 2–4: Orders by Phone, Delete Order & Photo Approval Lookup ---
  async deleteOrder(id: string): Promise<Order | null> {
    const existing = await this.getOrderById(id);
    if (!existing) return null;
    const pool = getPgPool();
    if (pool) {
      await pool.query('DELETE FROM bb_orders WHERE id = $1', [id]);
      return existing;
    }
    const store = readLocalStore();
    store.orders = store.orders.filter((o) => o.id !== id);
    writeLocalStore(store);
    return existing;
  },

  async findOrdersByPhone(normalizedPhone: string): Promise<Order[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: Order }>(
        'SELECT payload FROM bb_orders WHERE phone = $1 ORDER BY created_at DESC',
        [normalizedPhone]
      );
      return res.rows.map((r) => r.payload);
    }
    return readLocalStore()
      .orders.filter((o) => o.phone === normalizedPhone)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async getOrderByPhotoFilename(filename: string): Promise<Order | null> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: Order }>(
        `SELECT payload FROM bb_orders
         WHERE EXISTS (
           SELECT 1 FROM jsonb_array_elements(COALESCE(payload->'photoApprovals', '[]'::jsonb)) p
           WHERE p->>'filename' = $1
         )
         LIMIT 1`,
        [filename]
      );
      return res.rows[0]?.payload ?? null;
    }
    return (
      readLocalStore().orders.find((o) =>
        (o.photoApprovals || []).some((p) => p.filename === filename)
      ) ?? null
    );
  },

  // --- Phase 3: Customer Profiles & Saved Preferences ---
  async getCustomerProfile(normalizedPhone: string): Promise<StoredCustomerProfile | null> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{
        phone: string;
        pin_hash: string | null;
        preferences: StoredCustomerProfile['preferences'];
        updated_at: Date | string;
      }>(
        'SELECT phone, pin_hash, preferences, updated_at FROM bb_customer_profiles WHERE phone = $1 LIMIT 1',
        [normalizedPhone]
      );
      const r = res.rows[0];
      if (!r) return null;
      return {
        phone: r.phone,
        pinHash: r.pin_hash || undefined,
        preferences: r.preferences,
        updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
      };
    }
    return readLocalStore().customerProfiles.find((p) => p.phone === normalizedPhone) ?? null;
  },

  async upsertCustomerProfile(profile: StoredCustomerProfile): Promise<StoredCustomerProfile> {
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        `INSERT INTO bb_customer_profiles (phone, pin_hash, preferences, updated_at)
         VALUES ($1, $2, $3::jsonb, $4)
         ON CONFLICT (phone) DO UPDATE SET
           pin_hash = COALESCE(EXCLUDED.pin_hash, bb_customer_profiles.pin_hash),
           preferences = EXCLUDED.preferences,
           updated_at = EXCLUDED.updated_at`,
        [profile.phone, profile.pinHash ?? null, JSON.stringify(profile.preferences), profile.updatedAt]
      );
      return profile;
    }
    const store = readLocalStore();
    const idx = store.customerProfiles.findIndex((p) => p.phone === profile.phone);
    if (idx === -1) {
      store.customerProfiles.push(profile);
    } else {
      store.customerProfiles[idx] = {
        ...store.customerProfiles[idx],
        ...profile,
        pinHash: profile.pinHash ?? store.customerProfiles[idx].pinHash,
      };
    }
    writeLocalStore(store);
    return profile;
  },

  // --- Phase 4: Daily Market Price History ---
  async recordPriceHistory(entry: PriceHistoryEntry): Promise<PriceHistoryEntry> {
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        'INSERT INTO bb_price_history (id, product_id, price, min_price, max_price, source, recorded_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          entry.id,
          entry.productId,
          entry.price,
          entry.minMarketPrice ?? null,
          entry.maxMarketPrice ?? null,
          entry.source,
          entry.recordedAt,
        ]
      );
      return entry;
    }
    const store = readLocalStore();
    store.priceHistory.push(entry);
    writeLocalStore(store);
    return entry;
  },

  async listPriceHistory(productId: string): Promise<PriceHistoryEntry[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{
        id: string;
        product_id: string;
        price: string | number;
        min_price: string | number | null;
        max_price: string | number | null;
        source: 'MARKET_GUIDE' | 'ADMIN_UPDATE';
        recorded_at: Date | string;
      }>(
        'SELECT id, product_id, price, min_price, max_price, source, recorded_at FROM bb_price_history WHERE product_id = $1 ORDER BY recorded_at ASC LIMIT 60',
        [productId]
      );
      return res.rows.map((r) => ({
        id: r.id,
        productId: r.product_id,
        price: Number(r.price),
        minMarketPrice: r.min_price !== null ? Number(r.min_price) : undefined,
        maxMarketPrice: r.max_price !== null ? Number(r.max_price) : undefined,
        source: r.source,
        recordedAt:
          r.recorded_at instanceof Date ? r.recorded_at.toISOString() : String(r.recorded_at),
      }));
    }
    return readLocalStore()
      .priceHistory.filter((e) => e.productId === productId)
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
      .slice(-60);
  },

  // --- Phase 4: Recurring Order Schedules ---
  async listRecurringOrdersByPhone(normalizedPhone: string): Promise<RecurringOrderPlan[]> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: RecurringOrderPlan }>(
        'SELECT payload FROM bb_recurring_orders WHERE phone = $1 ORDER BY updated_at DESC',
        [normalizedPhone]
      );
      return res.rows.map((r) => r.payload);
    }
    return readLocalStore()
      .recurringOrders.filter((r) => r.phone === normalizedPhone)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },

  async getRecurringOrderById(id: string): Promise<RecurringOrderPlan | null> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query<{ payload: RecurringOrderPlan }>(
        'SELECT payload FROM bb_recurring_orders WHERE id = $1 LIMIT 1',
        [id]
      );
      return res.rows[0]?.payload ?? null;
    }
    return readLocalStore().recurringOrders.find((r) => r.id === id) ?? null;
  },

  async saveRecurringOrder(plan: RecurringOrderPlan): Promise<RecurringOrderPlan> {
    const pool = getPgPool();
    if (pool) {
      await pool.query(
        `INSERT INTO bb_recurring_orders (id, phone, active, payload, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, $5)
         ON CONFLICT (id) DO UPDATE SET active = EXCLUDED.active, payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`,
        [plan.id, plan.phone, plan.active, JSON.stringify(plan), plan.updatedAt]
      );
      return plan;
    }
    const store = readLocalStore();
    const idx = store.recurringOrders.findIndex((r) => r.id === plan.id);
    if (idx === -1) store.recurringOrders.unshift(plan);
    else store.recurringOrders[idx] = plan;
    writeLocalStore(store);
    return plan;
  },

  async deleteRecurringOrder(id: string, normalizedPhone: string): Promise<boolean> {
    const pool = getPgPool();
    if (pool) {
      const res = await pool.query(
        'DELETE FROM bb_recurring_orders WHERE id = $1 AND phone = $2',
        [id, normalizedPhone]
      );
      return (res.rowCount ?? 0) > 0;
    }
    const store = readLocalStore();
    const before = store.recurringOrders.length;
    store.recurringOrders = store.recurringOrders.filter(
      (r) => !(r.id === id && r.phone === normalizedPhone)
    );
    if (store.recurringOrders.length === before) return false;
    writeLocalStore(store);
    return true;
  },
};
