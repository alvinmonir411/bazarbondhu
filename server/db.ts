import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import type {
  AdminRole,
  CatalogProduct,
  ContactInquiry,
  CustomerPreferences,
  Order,
  PriceHistoryEntry,
  RecurringOrderPlan,
  SavedMarketList,
  ServiceArea,
  ServicePackage,
} from '../src/shared/types';
import { DEFAULT_CATALOG_PRODUCTS } from './catalogSeed';

export interface StoredAdminUser {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
  passwordHash: string;
  createdAt: string;
}

export interface CustomerNoteRecord {
  phone: string;
  notes: string;
  updatedAt: string;
}

export interface StoredCustomerProfile {
  phone: string;
  pinHash?: string;
  preferences: CustomerPreferences;
  updatedAt: string;
}

export interface LocalStoreData {
  orders: Order[];
  servicePackages: ServicePackage[];
  serviceAreas: ServiceArea[];
  catalogProducts: CatalogProduct[];
  savedLists: SavedMarketList[];
  adminUsers: StoredAdminUser[];
  customerNotes: CustomerNoteRecord[];
  inquiries: ContactInquiry[];
  customerProfiles: StoredCustomerProfile[];
  priceHistory: PriceHistoryEntry[];
  recurringOrders: RecurringOrderPlan[];
}

export type StorageMode = 'postgres' | 'local-file';

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'bazarbondhu-data')
  : path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'bazarbondhu-store.json');
export const RECEIPTS_DIR = path.join(DATA_DIR, 'uploads', 'receipts');
export const PHOTOS_DIR = path.join(DATA_DIR, 'uploads', 'photos');

export function buildSeedPriceHistory(products: CatalogProduct[]): PriceHistoryEntry[] {
  const entries: PriceHistoryEntry[] = [];
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  // Deterministic 7-day Dhaka morning market reference points anchored to each product's real min/max/prev/current price
  const offsets = [0.96, 1.02, 0.99, 1.04, 1.01, -1, 0];
  for (const prod of products) {
    const minP = prod.minMarketPrice ?? Math.round(prod.estimatedPrice * 0.9);
    const maxP = prod.maxMarketPrice ?? Math.round(prod.estimatedPrice * 1.1);
    offsets.forEach((factor, idx) => {
      const daysAgo = 6 - idx;
      let price = prod.estimatedPrice;
      if (daysAgo === 0) {
        price = prod.estimatedPrice;
      } else if (daysAgo === 1 && typeof prod.previousPrice === 'number') {
        price = prod.previousPrice;
      } else {
        const raw = Math.round((prod.estimatedPrice * (factor > 0 ? factor : 1)) / 5) * 5;
        price = Math.max(minP, Math.min(maxP, raw));
      }
      entries.push({
        id: `ph-seed-${prod.id}-${daysAgo}`,
        productId: prod.id,
        price,
        minMarketPrice: minP,
        maxMarketPrice: maxP,
        recordedAt: new Date(now - daysAgo * dayMs).toISOString(),
        source: 'MARKET_GUIDE',
      });
    });
  }
  return entries;
}

export const DEFAULT_SERVICE_PACKAGES: ServicePackage[] = [
  {
    id: 'pkg-daily-fresh',
    code: 'DAILY_FRESH',
    nameEn: 'Daily Fresh Bazar',
    nameBn: 'দৈনিক তাজা বাজার',
    tagline: 'Morning vegetables, fruits, herbs & daily essentials',
    description:
      'Ideal for everyday cooking needs. Our shopper visits local South Banasree & Meradia morning markets to hand-pick crisp leafy greens, seasonal vegetables, fruits, eggs, and pantry staples.',
    idealFor: 'Everyday household meals (up to 15 items)',
    serviceFee: 60,
    deliveryFee: 40,
    maxItemsGuidance: 'Recommended 1–15 fresh items',
    active: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pkg-fish-meat',
    code: 'FISH_MEAT',
    nameEn: 'Fish & Meat Bazar',
    nameBn: 'মাছ ও মাংস বাজার',
    tagline: 'Fresh river fish, poultry & butcher cuts cleaned to preference',
    description:
      'Dedicated protein shopping with strict freshness inspection. Specify whole or cut pieces, weight range, deshi or broiler preference, and cleaning instructions—packed separately on ice.',
    idealFor: 'Fresh fish, beef, mutton & poultry orders',
    serviceFee: 90,
    deliveryFee: 50,
    maxItemsGuidance: 'Includes custom cutting & hygienic packing',
    active: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pkg-family-full',
    code: 'FAMILY_FULL',
    nameEn: 'Family Full Bazar',
    nameBn: 'পরিবারের সম্পূর্ণ বাজার',
    tagline: 'Complete weekly or multi-category household bazar in one run',
    description:
      'Combine fresh vegetables, fruits, fish, meat, rice, oil, and spices in one coordinated shopping trip. Separate receipts from each market stall and itemized transparent accounting.',
    idealFor: 'Weekly family restock (15–40+ items)',
    serviceFee: 140,
    deliveryFee: 60,
    maxItemsGuidance: 'Multi-stall shopping with full receipt bundle',
    active: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'pkg-custom',
    code: 'CUSTOM',
    nameEn: 'Custom Bazar',
    nameBn: 'কাস্টম বাজার',
    tagline: 'Special requests, guest dinners, or specific market sourcing',
    description:
      'Hosting guests or need specific seasonal items, traditional pithas ingredients, baby essentials, or preferred local vendor sourcing? Write your exact list and instructions.',
    idealFor: 'Custom lists, family gatherings & specialty requests',
    serviceFee: 100,
    deliveryFee: 50,
    maxItemsGuidance: 'Flexible list with dedicated shopper coordination',
    active: true,
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_SERVICE_AREAS: ServiceArea[] = [
  { id: 'area-sb-a', name: 'South Banasree', block: 'Block A', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-b', name: 'South Banasree', block: 'Block B', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-c', name: 'South Banasree', block: 'Block C', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-d', name: 'South Banasree', block: 'Block D', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-e', name: 'South Banasree', block: 'Block E', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-f', name: 'South Banasree', block: 'Block F', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-g', name: 'South Banasree', block: 'Block G', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-h', name: 'South Banasree', block: 'Block H', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-j', name: 'South Banasree', block: 'Block J', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-k', name: 'South Banasree', block: 'Block K', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-l', name: 'South Banasree', block: 'Block L', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-m', name: 'South Banasree', block: 'Block M', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
  { id: 'area-sb-main', name: 'South Banasree Main Road', block: 'Main Road & Meradia Adjacent', zone: 'South Banasree, Dhaka', deliveryFeeOverride: null, active: true, notes: 'Evening delivery 5:00 PM – 9:30 PM', updatedAt: new Date().toISOString() },
];

let pgPool: Pool | null = null;
let storageMode: StorageMode = 'local-file';

function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
  fs.mkdirSync(PHOTOS_DIR, { recursive: true });
}

export function readLocalStore(): LocalStoreData {
  ensureDirectories();
  if (!fs.existsSync(STORE_FILE)) {
    const initial: LocalStoreData = {
      orders: [],
      servicePackages: DEFAULT_SERVICE_PACKAGES,
      serviceAreas: DEFAULT_SERVICE_AREAS,
      catalogProducts: DEFAULT_CATALOG_PRODUCTS,
      savedLists: [],
      adminUsers: [],
      customerNotes: [],
      inquiries: [],
      customerProfiles: [],
      priceHistory: buildSeedPriceHistory(DEFAULT_CATALOG_PRODUCTS),
      recurringOrders: [],
    };
    writeLocalStore(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    const catalogProducts =
      Array.isArray(parsed.catalogProducts) && parsed.catalogProducts.length > 0
        ? parsed.catalogProducts
        : DEFAULT_CATALOG_PRODUCTS;
    return {
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      servicePackages:
        Array.isArray(parsed.servicePackages) && parsed.servicePackages.length > 0
          ? parsed.servicePackages
          : DEFAULT_SERVICE_PACKAGES,
      serviceAreas:
        Array.isArray(parsed.serviceAreas) && parsed.serviceAreas.length > 0
          ? parsed.serviceAreas
          : DEFAULT_SERVICE_AREAS,
      catalogProducts,
      savedLists: Array.isArray(parsed.savedLists) ? parsed.savedLists : [],
      adminUsers: Array.isArray(parsed.adminUsers) ? parsed.adminUsers : [],
      customerNotes: Array.isArray(parsed.customerNotes) ? parsed.customerNotes : [],
      inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
      customerProfiles: Array.isArray(parsed.customerProfiles) ? parsed.customerProfiles : [],
      priceHistory:
        Array.isArray(parsed.priceHistory) && parsed.priceHistory.length > 0
          ? parsed.priceHistory
          : buildSeedPriceHistory(catalogProducts),
      recurringOrders: Array.isArray(parsed.recurringOrders) ? parsed.recurringOrders : [],
    };
  } catch {
    const initial: LocalStoreData = {
      orders: [],
      servicePackages: DEFAULT_SERVICE_PACKAGES,
      serviceAreas: DEFAULT_SERVICE_AREAS,
      catalogProducts: DEFAULT_CATALOG_PRODUCTS,
      savedLists: [],
      adminUsers: [],
      customerNotes: [],
      inquiries: [],
      customerProfiles: [],
      priceHistory: buildSeedPriceHistory(DEFAULT_CATALOG_PRODUCTS),
      recurringOrders: [],
    };
    writeLocalStore(initial);
    return initial;
  }
}

export function writeLocalStore(data: LocalStoreData): void {
  ensureDirectories();
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
}

async function ensurePostgresSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bb_orders (
      id TEXT PRIMARY KEY,
      order_code TEXT UNIQUE NOT NULL,
      phone TEXT NOT NULL,
      status TEXT NOT NULL,
      delivery_date TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      payload JSONB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_bb_orders_phone ON bb_orders (phone);
    CREATE INDEX IF NOT EXISTS idx_bb_orders_status ON bb_orders (status);
    CREATE INDEX IF NOT EXISTS idx_bb_orders_created_at ON bb_orders (created_at DESC);

    CREATE TABLE IF NOT EXISTS bb_service_packages (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bb_service_areas (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      block TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bb_admin_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bb_customer_notes (
      phone TEXT PRIMARY KEY,
      notes TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bb_inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'NEW',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bb_catalog_products (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      estimated_price NUMERIC NOT NULL,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_bb_catalog_category ON bb_catalog_products (category);

    CREATE TABLE IF NOT EXISTS bb_saved_lists (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      name TEXT NOT NULL,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_bb_saved_lists_phone ON bb_saved_lists (phone);

    CREATE TABLE IF NOT EXISTS bb_customer_profiles (
      phone TEXT PRIMARY KEY,
      pin_hash TEXT,
      preferences JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bb_price_history (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      price NUMERIC NOT NULL,
      min_price NUMERIC,
      max_price NUMERIC,
      source TEXT NOT NULL DEFAULT 'MARKET_GUIDE',
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_bb_price_history_prod ON bb_price_history (product_id, recorded_at DESC);

    CREATE TABLE IF NOT EXISTS bb_recurring_orders (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_bb_recurring_orders_phone ON bb_recurring_orders (phone);
  `);

  // Seed default operational configs (never fake orders, customers, or reviews)
  const pkgRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM bb_service_packages');
  if ((pkgRes.rows[0]?.cnt ?? 0) === 0) {
    for (const pkg of DEFAULT_SERVICE_PACKAGES) {
      await pool.query(
        'INSERT INTO bb_service_packages (id, code, payload, updated_at) VALUES ($1, $2, $3::jsonb, $4) ON CONFLICT (id) DO NOTHING',
        [pkg.id, pkg.code, JSON.stringify(pkg), pkg.updatedAt]
      );
    }
  }

  const areaRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM bb_service_areas');
  if ((areaRes.rows[0]?.cnt ?? 0) === 0) {
    for (const area of DEFAULT_SERVICE_AREAS) {
      await pool.query(
        'INSERT INTO bb_service_areas (id, name, block, active, payload, updated_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6) ON CONFLICT (id) DO NOTHING',
        [area.id, area.name, area.block, area.active, JSON.stringify(area), area.updatedAt]
      );
    }
  }

  const catRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM bb_catalog_products');
  if ((catRes.rows[0]?.cnt ?? 0) === 0) {
    for (const prod of DEFAULT_CATALOG_PRODUCTS) {
      await pool.query(
        'INSERT INTO bb_catalog_products (id, category, active, estimated_price, payload, updated_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6) ON CONFLICT (id) DO NOTHING',
        [prod.id, prod.category, prod.active, prod.estimatedPrice, JSON.stringify(prod), prod.priceUpdatedAt]
      );
    }
  }

  const histRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM bb_price_history');
  if ((histRes.rows[0]?.cnt ?? 0) === 0) {
    const existingProds = await pool.query<{ payload: CatalogProduct }>(
      'SELECT payload FROM bb_catalog_products'
    );
    const seedProds =
      existingProds.rows.length > 0
        ? existingProds.rows.map((r) => r.payload)
        : DEFAULT_CATALOG_PRODUCTS;
    for (const entry of buildSeedPriceHistory(seedProds)) {
      await pool.query(
        'INSERT INTO bb_price_history (id, product_id, price, min_price, max_price, source, recorded_at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING',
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
    }
  }
}

export async function initDatabase(): Promise<{ mode: StorageMode }> {
  ensureDirectories();
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    try {
      const pool = new Pool({
        connectionString: databaseUrl,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 8000,
      });
      await pool.query('SELECT 1');
      await ensurePostgresSchema(pool);
      pgPool = pool;
      storageMode = 'postgres';
      console.log('[BazarBondhu] Connected to Neon PostgreSQL database.');
      return { mode: 'postgres' };
    } catch (err) {
      console.warn(
        '[BazarBondhu] PostgreSQL connection unavailable; falling back to local persistent store.',
        err instanceof Error ? err.message : ''
      );
      pgPool = null;
      storageMode = 'local-file';
    }
  }

  readLocalStore();
  console.log(
    '[BazarBondhu] Using persistent local data store (configure DATABASE_URL in Secrets to connect Neon PostgreSQL).'
  );
  return { mode: 'local-file' };
}

export function getPgPool(): Pool | null {
  return pgPool;
}

export function getStorageMode(): StorageMode {
  return storageMode;
}
