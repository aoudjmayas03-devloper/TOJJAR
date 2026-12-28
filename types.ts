export type Language = 'ar' | 'fr' | 'en';
export type ThemeMode = 'light' | 'dark';

export type OrderStatus =
  | 'draft'
  | 'to_confirm'
  | 'confirmed'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export type PaymentStatus = 'pending_cod' | 'paid' | 'refunded' | 'unpaid';
export type DeliveryStatus = 'pending' | 'in_transit' | 'delivered' | 'failed' | 'returned';
export type OrderSource = 'instagram' | 'facebook' | 'whatsapp' | 'storefront' | 'manual' | 'ai_draft';
export type ExpenseCategory = 'ads' | 'packaging' | 'shipping' | 'software' | 'returns' | 'other';

export interface Plan {
  id: 'free' | 'starter' | 'pro' | 'business';
  name: string;
  monthlyPriceDzd: number;
  maxProducts: number | null;
  maxOrdersPerMonth: number | null;
  maxAiDraftsPerMonth: number | null;
  maxTeamMembers: number;
  active: boolean;
}

export interface MerchantProfile {
  id: string;
  businessName: string;
  storeSlug: string;
  storeTagline: string;
  storefrontEnabled: boolean;
  defaultWilaya: string;
  defaultDeliveryFeeDzd: number;
  preferredLanguage: Language;
  planId: Plan['id'];
  isDemo: boolean;
  createdAt: string;
}

export interface UserSession {
  id: string;
  merchantId: string;
  fullName: string;
  email: string;
  role: 'owner' | 'employee' | 'admin';
  emailVerified: boolean;
  merchant: MerchantProfile;
}

export interface ProductVariant {
  id: string;
  size: string;
  color: string;
  colorHex: string;
  stockQuantity: number;
  lowStockThreshold: number;
}

export interface Product {
  id: string;
  merchantId: string;
  name: string;
  sku: string;
  category: string;
  description: string;
  imageUrl: string;
  garmentStyle: 'overshirt' | 'hoodie' | 'jacket' | 'trousers' | 'dress' | 'bag' | 'sneaker' | 'accessory';
  salePriceDzd: number;
  purchaseCostDzd: number | null;
  active: boolean;
  variants: ProductVariant[];
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  merchantId: string;
  name: string;
  phone: string;
  wilaya: string;
  commune: string;
  address: string;
  createdAt: string;
}

export interface OrderItem {
  id: string;
  productId: string | null;
  productVariantId: string | null;
  productNameSnapshot: string;
  variantLabelSnapshot: string;
  quantity: number;
  unitSalePriceDzd: number;
  unitCostSnapshotDzd: number | null;
}

export interface DeliveryEvent {
  id: string;
  status: string;
  carrier: string;
  trackingCode: string;
  note: string;
  eventDate: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  merchantId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerWilaya: string;
  customerCommune: string;
  customerAddress: string;
  source: OrderSource;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  deliveryStatus: DeliveryStatus;
  subtotalDzd: number;
  discountDzd: number;
  deliveryFeeDzd: number;
  sellerShippingCostDzd: number | null;
  totalDzd: number;
  carrier: string;
  trackingCode: string;
  returnReason: string;
  notes: string;
  items: OrderItem[];
  deliveryEvents: DeliveryEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id: string;
  merchantId: string;
  category: ExpenseCategory;
  amountDzd: number;
  expenseDate: string;
  orderId: string | null;
  note: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  merchantId: string;
  actorUserId: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
}

export interface AiOrderDraft {
  draftId: string;
  customerName: string | null;
  phone: string | null;
  wilaya: string | null;
  commune: string | null;
  address: string | null;
  productName: string | null;
  size: string | null;
  color: string | null;
  quantity: number | null;
  notes: string | null;
  missingFields: string[];
  ambiguities: string[];
  detectedLanguage: string;
  confidenceNotes: string[];
  rawInputText: string;
  disclaimer: string;
}

export interface DashboardSummary {
  isDemo: boolean;
  periodDays: number;
  ordersToday: number;
  ordersPending: number;
  ordersDelivered: number;
  ordersCancelledOrReturned: number;
  lowStockProducts: number;
  totalProducts: number;
  totalCustomers: number;
  deliveredRevenueDzd: number;
  pendingRevenueDzd: number;
  knownProductCostsDzd: number;
  totalExpensesDzd: number;
  sellerShippingCostsDzd: number;
  estimatedProfitDzd: number | null;
  hasIncompleteCostData: boolean;
  missingCostReasons: string[];
  channelBreakdown: Array<{ source: OrderSource; count: number; revenueDzd: number }>;
  wilayaBreakdown: Array<{ wilaya: string; count: number; revenueDzd: number }>;
  dailySeries: Array<{
    date: string;
    label: string;
    revenueDzd: number;
    costsDzd: number;
    profitDzd: number;
    orders: number;
  }>;
  topProducts: Array<{
    productName: string;
    unitsSold: number;
    revenueDzd: number;
    marginDzd: number | null;
  }>;
}

export interface PublicProfitEstimateResult {
  grossCollectibleDzd: number;
  effectiveDeliveredRevenueDzd: number;
  returnedValueDzd: number;
  knownCostsDzd: number;
  productCostsDzd: number;
  adsCostDzd: number;
  packagingCostDzd: number;
  sellerShippingCostDzd: number;
  otherExpensesDzd: number;
  estimatedNetProfitDzd: number | null;
  marginPercent: number | null;
  incompleteData: boolean;
  missingFields: string[];
}

export type AppRoute =
  | { view: 'landing' }
  | { view: 'store' }
  | { view: 'support' }
  | { view: 'legal'; doc: 'terms' | 'privacy' | 'cookies' }
  | { view: 'auth'; mode: 'login' | 'register' | 'forgot' | 'reset' | 'verify' }
  | {
      view: 'dashboard';
      section:
        | 'overview'
        | 'ai'
        | 'orders'
        | 'products'
        | 'customers'
        | 'expenses'
        | 'storefront'
        | 'analytics'
        | 'activity'
        | 'settings';
    };
