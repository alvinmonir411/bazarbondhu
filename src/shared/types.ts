import { z } from 'zod';

export const ORDER_STATUSES = [
  'PENDING_REVIEW',
  'APPROVED',
  'ESTIMATE_SENT',
  'AWAITING_PAYMENT',
  'PAYMENT_VERIFIED',
  'SHOPPING_IN_PROGRESS',
  'SHOPPING_COMPLETED',
  'READY_FOR_DELIVERY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ACTIVE_WORKFLOW_STEPS: OrderStatus[] = [
  'PENDING_REVIEW',
  'APPROVED',
  'ESTIMATE_SENT',
  'AWAITING_PAYMENT',
  'PAYMENT_VERIFIED',
  'SHOPPING_IN_PROGRESS',
  'SHOPPING_COMPLETED',
  'READY_FOR_DELIVERY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { labelEn: string; labelBn: string; description: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger' }
> = {
  PENDING_REVIEW: {
    labelEn: 'Pending Review',
    labelBn: 'পর্যালোচনাধীন',
    description: 'Order list received and queued for team review.',
    tone: 'neutral',
  },
  APPROVED: {
    labelEn: 'Order Approved',
    labelBn: 'অর্ডার অনুমোদিত',
    description: 'Items & delivery slot confirmed; preparing market price estimate.',
    tone: 'info',
  },
  ESTIMATE_SENT: {
    labelEn: 'Estimate Sent',
    labelBn: 'সম্ভাব্য বিল পাঠানো হয়েছে',
    description: 'Transparent grocery estimate and fees sent for customer approval.',
    tone: 'warning',
  },
  AWAITING_PAYMENT: {
    labelEn: 'Awaiting Advance Payment',
    labelBn: 'অগ্রিম পেমেন্টের অপেক্ষায়',
    description: 'Estimate approved by customer; waiting for full advance payment.',
    tone: 'warning',
  },
  PAYMENT_VERIFIED: {
    labelEn: 'Payment Verified',
    labelBn: 'পেমেন্ট যাচাই সম্পন্ন',
    description: 'Advance payment confirmed. Scheduled for personal market visit.',
    tone: 'success',
  },
  SHOPPING_IN_PROGRESS: {
    labelEn: 'Shopping in Progress',
    labelBn: 'বাজার করা চলছে',
    description: 'Our shopper is personally selecting fresh items from local markets.',
    tone: 'info',
  },
  SHOPPING_COMPLETED: {
    labelEn: 'Shopping Completed',
    labelBn: 'বাজার সম্পন্ন হয়েছে',
    description: 'All items purchased, receipts logged, and final bill calculated.',
    tone: 'info',
  },
  READY_FOR_DELIVERY: {
    labelEn: 'Ready for Delivery',
    labelBn: 'ডেলিভারির জন্য প্রস্তুত',
    description: 'Packed cleanly with receipts and final invoice for evening dispatch.',
    tone: 'info',
  },
  OUT_FOR_DELIVERY: {
    labelEn: 'Out for Delivery',
    labelBn: 'ডেলিভারি পথে আছে',
    description: 'Rider is on the way to your South Banasree address.',
    tone: 'warning',
  },
  DELIVERED: {
    labelEn: 'Delivered',
    labelBn: 'ডেলিভারি সম্পন্ন',
    description: 'Groceries delivered with receipts and transparent final settlement.',
    tone: 'success',
  },
  CANCELLED: {
    labelEn: 'Cancelled',
    labelBn: 'বাতিল করা হয়েছে',
    description: 'Order was cancelled before shopping began.',
    tone: 'danger',
  },
};

export const GROCERY_CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Fish',
  'Meat',
  'Dairy & Eggs',
  'Spices & Essentials',
  'Pantry & Grains',
  'Other',
] as const;

export type GroceryCategory = (typeof GROCERY_CATEGORIES)[number];

export const GROCERY_UNITS = [
  'kg',
  'g',
  'pcs',
  'bunch',
  'dozen',
  'hali',
  'liter',
  'pack',
] as const;

export type GroceryUnit = (typeof GROCERY_UNITS)[number];

export const SERVICE_TYPES = [
  'DAILY_FRESH',
  'FISH_MEAT',
  'FAMILY_FULL',
  'CUSTOM',
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SUBSTITUTION_PERMISSIONS = [
  'NO_SUBSTITUTION',
  'CALL_BEFORE_SUBSTITUTION',
  'ALLOW_SIMILAR',
] as const;

export type SubstitutionPermission = (typeof SUBSTITUTION_PERMISSIONS)[number];

export const EVENING_SLOTS = [
  '5:00 PM – 6:30 PM',
  '6:30 PM – 8:00 PM',
  '8:00 PM – 9:30 PM',
] as const;

export type EveningSlot = (typeof EVENING_SLOTS)[number];

export const ADMIN_ROLES = [
  'SUPER_ADMIN',
  'OPERATIONS_MANAGER',
  'SHOPPER',
  'DELIVERY_RIDER',
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export type ItemShoppingStatus =
  | 'PENDING'
  | 'PURCHASED'
  | 'UNAVAILABLE'
  | 'SUBSTITUTION_PROPOSED'
  | 'SUBSTITUTION_APPROVED'
  | 'SUBSTITUTION_REJECTED';

export interface SubstitutionProposal {
  proposedItem: string;
  proposedQuantity: number;
  proposedUnit: GroceryUnit;
  proposedPrice: number;
  reason: string;
  proposedAt: string;
  decidedAt?: string;
}

export interface OrderItem {
  id: string;
  name: string;
  category: GroceryCategory;
  quantity: number;
  unit: GroceryUnit;
  preference: string;
  estimatedPrice: number;
  shoppingStatus: ItemShoppingStatus;
  actualQuantity?: number;
  actualUnit?: GroceryUnit;
  actualPrice?: number;
  shopperNote?: string;
  substitutionProposal?: SubstitutionProposal;
}

export interface DeliveryAddress {
  area: string;
  block: string;
  road: string;
  building: string;
  floor: string;
  fullAddress: string;
}

export interface BudgetIncreaseRequest {
  additionalAmount: number;
  reason: string;
  requestedAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decidedAt?: string;
}

export const COD_EXTRA_FEE = 50;
export type PaymentPreference = 'ADVANCE' | 'CASH_ON_DELIVERY';

export interface OrderPosReceipt {
  posNumber: string;
  generatedAt: string;
  generatedBy: string;
  confirmedStatus: string;
  defaultPaperSize: '80mm' | '58mm';
}

export interface OrderPricing {
  estimatedGroceryCost: number;
  serviceFee: number;
  deliveryFee: number;
  codFee?: number;
  estimatedTotal: number;
  approvedBudget: number;
  estimateSentAt?: string;
  estimateApprovedByCustomer: boolean;
  estimateApprovedAt?: string;
  budgetIncreaseRequest?: BudgetIncreaseRequest;
  actualGroceryCost: number;
  actualTotal: number;
  unusedAdvanceRefund: number;
  extraPayable: number;
  refundStatus: 'NOT_APPLICABLE' | 'PENDING_REFUND' | 'REFUNDED';
  refundMethod?: string;
  refundReference?: string;
  refundedAt?: string;
}

export interface OrderPayment {
  status: 'UNPAID' | 'SUBMITTED' | 'VERIFIED' | 'REJECTED';
  method?: 'bKash' | 'Nagad' | 'Rocket' | 'Bank Transfer' | 'Cash Advance';
  senderNumber?: string;
  transactionId?: string;
  submittedAmount?: number;
  submittedAt?: string;
  verifiedAmount: number;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNote?: string;
}

export interface ShoppingReceipt {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  marketName: string;
  receiptAmount: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface OrderInvoice {
  invoiceNumber: string;
  generatedAt: string;
  generatedBy: string;
  finalized: boolean;
}

export interface OrderTimelineEntry {
  status: OrderStatus;
  note: string;
  actor: string;
  timestamp: string;
}

export interface OrderPhotoApproval {
  id: string;
  itemId?: string;
  itemName: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  caption: string;
  weightLabel: string;
  priceNote: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  customerNote?: string;
  uploadedBy: string;
  uploadedAt: string;
  decidedAt?: string;
}

export interface Order {
  id: string;
  orderCode: string;
  status: OrderStatus;
  serviceType: ServiceType;
  customerName: string;
  phone: string;
  whatsapp: string;
  address: DeliveryAddress;
  items: OrderItem[];
  preferences: string;
  deliveryDate: string;
  eveningSlot: EveningSlot;
  estimatedBudget: number;
  substitutionPermission: SubstitutionPermission;
  paymentPreference?: PaymentPreference;
  additionalNotes: string;
  pricing: OrderPricing;
  payment: OrderPayment;
  receipts: ShoppingReceipt[];
  photoApprovals?: OrderPhotoApproval[];
  posReceipt?: OrderPosReceipt;
  invoice?: OrderInvoice;
  assignedShopper?: string;
  assignedRider?: string;
  timeline: OrderTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ServicePackage {
  id: string;
  code: ServiceType;
  nameEn: string;
  nameBn: string;
  tagline: string;
  description: string;
  idealFor: string;
  serviceFee: number;
  deliveryFee: number;
  maxItemsGuidance: string;
  active: boolean;
  updatedAt: string;
}

export interface ServiceArea {
  id: string;
  name: string;
  block: string;
  zone: string;
  deliveryFeeOverride?: number | null;
  active: boolean;
  notes: string;
  updatedAt: string;
}

export interface CustomerSummary {
  id: string;
  name: string;
  phone: string;
  whatsapp: string;
  latestAddress: DeliveryAddress;
  orderCount: number;
  completedOrders: number;
  totalSpent: number;
  lastOrderAt: string;
  notes: string;
}

export interface AdminUserPublic {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
}

export interface ContactInquiry {
  id: string;
  name: string;
  phone: string;
  subject: string;
  message: string;
  status: 'NEW' | 'RESOLVED';
  createdAt: string;
}

// Strict Zod Validation Schemas (used on both frontend & backend)

const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;

export function normalizeBdPhone(raw: string): string {
  const digits = raw.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+88')) return digits.slice(3);
  if (digits.startsWith('88') && digits.length === 13) return digits.slice(2);
  return digits;
}

export const orderItemInputSchema = z.object({
  name: z.string().trim().min(2, 'Item name must be at least 2 characters').max(120),
  category: z.enum(GROCERY_CATEGORIES),
  quantity: z.coerce.number().positive('Quantity must be greater than 0').max(500),
  unit: z.enum(GROCERY_UNITS),
  preference: z.string().trim().max(250).optional().default(''),
  estimatedPrice: z.coerce.number().min(0).max(200000).optional(),
});

export const createOrderSchema = z.object({
  serviceType: z.enum(SERVICE_TYPES),
  customerName: z.string().trim().min(2, 'Please enter your full name').max(100),
  phone: z
    .string()
    .trim()
    .refine((v) => bdPhoneRegex.test(v.replace(/[\s\-()]/g, '')), {
      message: 'Enter a valid Bangladesh phone number (e.g. 017XXXXXXXX)',
    }),
  whatsapp: z
    .string()
    .trim()
    .refine((v) => bdPhoneRegex.test(v.replace(/[\s\-()]/g, '')), {
      message: 'Enter a valid WhatsApp number (e.g. 017XXXXXXXX)',
    }),
  address: z.object({
    area: z.string().trim().min(2, 'Select a service area').max(100),
    block: z.string().trim().min(1, 'Enter block or sector').max(60),
    road: z.string().trim().min(1, 'Enter road number or name').max(80),
    building: z.string().trim().min(1, 'Enter house or building name').max(100),
    floor: z.string().trim().min(1, 'Enter floor & flat/apartment').max(60),
    fullAddress: z.string().trim().min(6, 'Provide full delivery address details').max(400),
  }),
  items: z.array(orderItemInputSchema).min(1, 'Add at least one grocery item').max(80),
  preferences: z.string().trim().max(600).optional().default(''),
  deliveryDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid delivery date'),
  eveningSlot: z.enum(EVENING_SLOTS),
  estimatedBudget: z.coerce
    .number()
    .min(200, 'Estimated budget should be at least ৳200')
    .max(200000, 'Estimated budget cannot exceed ৳200,000'),
  substitutionPermission: z.enum(SUBSTITUTION_PERMISSIONS),
  paymentPreference: z.enum(['ADVANCE', 'CASH_ON_DELIVERY']).optional().default('ADVANCE'),
  additionalNotes: z.string().trim().max(600).optional().default(''),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const trackOrderSchema = z.object({
  orderCode: z.string().trim().min(4, 'Enter your Order ID').max(40),
  phone: z
    .string()
    .trim()
    .refine((v) => bdPhoneRegex.test(v.replace(/[\s\-()]/g, '')), {
      message: 'Enter the phone number used when placing the order',
    }),
});

export const submitPaymentSchema = z.object({
  method: z.enum(['bKash', 'Nagad', 'Rocket', 'Bank Transfer', 'Cash Advance']),
  senderNumber: z.string().trim().min(5, 'Enter sender account/mobile number').max(40),
  transactionId: z.string().trim().min(4, 'Enter transaction reference ID').max(80),
  submittedAmount: z.coerce.number().positive('Amount must be positive').max(500000),
});

export const contactInquirySchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  phone: z
    .string()
    .trim()
    .refine((v) => bdPhoneRegex.test(v.replace(/[\s\-()]/g, '')), {
      message: 'Enter a valid Bangladesh phone number',
    }),
  subject: z.string().trim().min(2, 'Enter a short subject').max(120),
  message: z.string().trim().min(8, 'Please write your message (min 8 characters)').max(1500),
});

export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-IN')}`;
}

// ==========================================
// SMART GROCERY CATALOG & MARKET LIST TYPES
// ==========================================

export const CATALOG_UNITS = [
  'KG',
  '500 GM',
  'Piece',
  'Dozen',
  'Bunch',
  'Liter',
  'Pack',
  'Hali',
] as const;

export type CatalogUnit = (typeof CATALOG_UNITS)[number];

export const QUALITY_PREFERENCES = [
  'Premium / Best (সেরা মান)',
  'Standard / Medium (মাঝারি মান)',
  'Specific Note (নির্দিষ্ট নির্দেশনা)',
] as const;

export type QualityPreference = (typeof QUALITY_PREFERENCES)[number];

export type CatalogImageKey =
  | 'vegetables'
  | 'fruits'
  | 'fish'
  | 'meat'
  | 'dairy_eggs'
  | 'spices_pantry';

export interface CatalogProduct {
  id: string;
  nameEn: string;
  nameBn: string;
  category: GroceryCategory;
  unit: CatalogUnit;
  estimatedPrice: number;
  minMarketPrice?: number;
  maxMarketPrice?: number;
  previousPrice?: number;
  imageKey: CatalogImageKey;
  customImageUrl?: string;
  marketNote: string;
  active: boolean;
  priceUpdatedAt: string;
}

export interface MarketListItem {
  id: string;
  productId?: string;
  name: string;
  nameBn?: string;
  category: GroceryCategory;
  unit: CatalogUnit;
  unitEstimatedPrice: number;
  quantity: number;
  qualityPreference: QualityPreference;
  customNote: string;
  isCustom: boolean;
}

export interface SavedMarketList {
  id: string;
  name: string;
  phone?: string;
  items: MarketListItem[];
  estimatedSubtotal: number;
  createdAt: string;
  updatedAt: string;
}

export function mapCatalogUnitToOrderItem(
  unit: CatalogUnit,
  quantity: number
): { quantity: number; unit: GroceryUnit } {
  switch (unit) {
    case 'KG':
      return { quantity, unit: 'kg' };
    case '500 GM':
      return { quantity: quantity * 500, unit: 'g' };
    case 'Piece':
      return { quantity, unit: 'pcs' };
    case 'Dozen':
      return { quantity, unit: 'dozen' };
    case 'Bunch':
      return { quantity, unit: 'bunch' };
    case 'Liter':
      return { quantity, unit: 'liter' };
    case 'Pack':
      return { quantity, unit: 'pack' };
    case 'Hali':
      return { quantity, unit: 'hali' };
    default:
      return { quantity, unit: 'kg' };
  }
}

export function mapOrderUnitToCatalogUnit(unit: GroceryUnit): CatalogUnit {
  switch (unit) {
    case 'kg':
      return 'KG';
    case 'g':
      return '500 GM';
    case 'pcs':
      return 'Piece';
    case 'dozen':
      return 'Dozen';
    case 'bunch':
      return 'Bunch';
    case 'liter':
      return 'Liter';
    case 'pack':
      return 'Pack';
    case 'hali':
      return 'Hali';
    default:
      return 'KG';
  }
}

const safeHttpsUrl = z
  .string()
  .trim()
  .refine(
    (v) => v === '' || /^https:\/\/[^\s]+$/i.test(v),
    'Custom image URL must start with https://'
  );

export const catalogProductInputSchema = z.object({
  nameEn: z.string().trim().min(2, 'Enter product name in English').max(100),
  nameBn: z.string().trim().min(1, 'Enter Bengali name').max(100),
  category: z.enum(GROCERY_CATEGORIES),
  unit: z.enum(CATALOG_UNITS),
  estimatedPrice: z.coerce.number().positive('Estimated price must be greater than 0').max(100000),
  minMarketPrice: z.coerce.number().min(0).max(100000).optional(),
  maxMarketPrice: z.coerce.number().min(0).max(100000).optional(),
  imageKey: z
    .enum(['vegetables', 'fruits', 'fish', 'meat', 'dairy_eggs', 'spices_pantry'])
    .default('vegetables'),
  customImageUrl: safeHttpsUrl.optional().default(''),
  marketNote: z.string().trim().max(220).optional().default(''),
  active: z.boolean().optional().default(true),
});

export const savedMarketListInputSchema = z.object({
  name: z.string().trim().min(2, 'Give your market list a name').max(80),
  phone: z
    .string()
    .trim()
    .refine((v) => bdPhoneRegex.test(v.replace(/[\s\-()]/g, '')), {
      message: 'Enter a valid Bangladesh phone number to sync your list',
    }),
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        productId: z.string().optional(),
        name: z.string().trim().min(1).max(120),
        nameBn: z.string().trim().max(120).optional(),
        category: z.enum(GROCERY_CATEGORIES),
        unit: z.enum(CATALOG_UNITS),
        unitEstimatedPrice: z.coerce.number().min(0).max(100000),
        quantity: z.coerce.number().positive().max(500),
        qualityPreference: z.enum(QUALITY_PREFERENCES),
        customNote: z.string().trim().max(250).default(''),
        isCustom: z.boolean().default(false),
      })
    )
    .min(1, 'Add at least one item before saving'),
});

// ==========================================
// PHASE 2–4: CUSTOMER DASHBOARD, PREFERENCES,
// PRICE HISTORY, RECURRING & SUGGESTIONS
// ==========================================
export interface CustomerPreferences {
  customerName: string;
  defaultQuality: QualityPreference;
  fishCuttingStyle: string;
  vegetablePreference: string;
  meatPreference: string;
  defaultEveningSlot: EveningSlot;
  defaultSubstitutionRule: SubstitutionPermission;
  defaultAddress?: {
    area: string;
    block: string;
    road: string;
    building: string;
    floor: string;
    fullAddress: string;
  };
  packagingNote: string;
  whatsappUpdatesEnabled: boolean;
  updatedAt: string;
}

export interface PriceHistoryEntry {
  id: string;
  productId: string;
  price: number;
  minMarketPrice?: number;
  maxMarketPrice?: number;
  recordedAt: string;
  source: 'MARKET_GUIDE' | 'ADMIN_UPDATE';
}

export const RECURRING_FREQUENCIES = ['WEEKLY', 'BIWEEKLY', 'TWICE_WEEKLY'] as const;
export type RecurringFrequency = (typeof RECURRING_FREQUENCIES)[number];

export const DAYS_OF_WEEK = [
  'Friday',
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export interface RecurringOrderPlan {
  id: string;
  phone: string;
  title: string;
  serviceType: ServiceType;
  frequency: RecurringFrequency;
  deliveryDayOfWeek: DayOfWeek;
  eveningSlot: EveningSlot;
  estimatedBudget: number;
  items: MarketListItem[];
  address: DeliveryAddress;
  customerName: string;
  whatsapp: string;
  substitutionPermission: SubstitutionPermission;
  active: boolean;
  nextRunDate: string;
  lastTriggeredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SmartSuggestionItem {
  product: CatalogProduct;
  reasonType: 'PRICE_DROP' | 'FREQUENT' | 'PAIRING' | 'SEASONAL';
  reasonLabel: string;
  savingsAmount?: number;
}

export const DEFAULT_CUSTOMER_PREFERENCES: CustomerPreferences = {
  customerName: '',
  defaultQuality: QUALITY_PREFERENCES[0],
  fishCuttingStyle: 'Cleaned, scaled & cut into medium curry pieces',
  vegetablePreference: 'Deshi & firm morning-fresh produce preferred',
  meatPreference: 'Clean medium curry cuts, moderate fat',
  defaultEveningSlot: EVENING_SLOTS[0],
  defaultSubstitutionRule: 'CALL_BEFORE_SUBSTITUTION',
  packagingNote: 'Pack fish, meat and vegetables in separate hygienic bags',
  whatsappUpdatesEnabled: true,
  updatedAt: new Date().toISOString(),
};

export const customerPreferencesInputSchema = z.object({
  customerName: z.string().trim().max(100).default(''),
  defaultQuality: z.enum(QUALITY_PREFERENCES).default(QUALITY_PREFERENCES[0]),
  fishCuttingStyle: z.string().trim().max(220).default(''),
  vegetablePreference: z.string().trim().max(220).default(''),
  meatPreference: z.string().trim().max(220).default(''),
  defaultEveningSlot: z.enum(EVENING_SLOTS).default(EVENING_SLOTS[0]),
  defaultSubstitutionRule: z
    .enum(['NO_SUBSTITUTION', 'CALL_BEFORE_SUBSTITUTION', 'ALLOW_SIMILAR'])
    .default('CALL_BEFORE_SUBSTITUTION'),
  defaultAddress: z
    .object({
      area: z.string().trim().max(100).default('South Banasree'),
      block: z.string().trim().max(40).default('Block A'),
      road: z.string().trim().max(60).default(''),
      building: z.string().trim().max(100).default(''),
      floor: z.string().trim().max(40).default(''),
      fullAddress: z.string().trim().max(260).default(''),
    })
    .optional(),
  packagingNote: z.string().trim().max(240).default(''),
  whatsappUpdatesEnabled: z.boolean().default(true),
});

export const recurringOrderInputSchema = z.object({
  title: z.string().trim().min(2, 'Give your recurring schedule a name').max(80),
  serviceType: z.enum(['DAILY_FRESH', 'FISH_MEAT', 'FAMILY_FULL', 'CUSTOM']).default('FAMILY_FULL'),
  frequency: z.enum(RECURRING_FREQUENCIES).default('WEEKLY'),
  deliveryDayOfWeek: z.enum(DAYS_OF_WEEK).default('Friday'),
  eveningSlot: z.enum(EVENING_SLOTS).default(EVENING_SLOTS[0]),
  estimatedBudget: z.coerce.number().min(200).max(200000),
  customerName: z.string().trim().min(2, 'Enter customer name').max(100),
  whatsapp: z.string().trim().min(6).max(24).optional(),
  substitutionPermission: z
    .enum(['NO_SUBSTITUTION', 'CALL_BEFORE_SUBSTITUTION', 'ALLOW_SIMILAR'])
    .default('CALL_BEFORE_SUBSTITUTION'),
  address: z.object({
    area: z.string().trim().min(2).max(100),
    block: z.string().trim().min(1).max(40),
    road: z.string().trim().min(1).max(60),
    building: z.string().trim().min(1).max(100),
    floor: z.string().trim().min(1).max(40),
    fullAddress: z.string().trim().min(5).max(300),
  }),
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        productId: z.string().optional(),
        name: z.string().trim().min(1).max(120),
        nameBn: z.string().trim().max(120).optional(),
        category: z.enum(GROCERY_CATEGORIES),
        unit: z.enum(CATALOG_UNITS),
        unitEstimatedPrice: z.coerce.number().min(0).max(100000),
        quantity: z.coerce.number().positive().max(500),
        qualityPreference: z.enum(QUALITY_PREFERENCES),
        customNote: z.string().trim().max(250).default(''),
        isCustom: z.boolean().default(false),
      })
    )
    .min(1, 'Include at least one grocery item in the recurring plan'),
});


