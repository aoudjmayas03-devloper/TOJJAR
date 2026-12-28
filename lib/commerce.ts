import type {
  Expense,
  Order,
  OrderStatus,
  Product,
  PublicProfitEstimateResult,
} from '../types';

export interface ProfitBreakdown {
  deliveredRevenueDzd: number;
  pendingRevenueDzd: number;
  knownProductCostsDzd: number;
  totalExpensesDzd: number;
  sellerShippingCostsDzd: number;
  totalKnownCostsDzd: number;
  estimatedProfitDzd: number | null;
  hasIncompleteCostData: boolean;
  missingCostReasons: string[];
}

/**
 * Computes conservative order totals using integer DZD arithmetic to avoid silent rounding drift.
 */
export function calculateOrderTotals(
  items: Array<{ quantity: number; unitSalePriceDzd: number }>,
  discountDzd: number,
  deliveryFeeDzd: number
): { subtotalDzd: number; discountDzd: number; deliveryFeeDzd: number; totalDzd: number } {
  const subtotalDzd = items.reduce((sum, item) => {
    const qty = Math.max(0, Math.round(item.quantity));
    const price = Math.max(0, Math.round(item.unitSalePriceDzd));
    return sum + qty * price;
  }, 0);

  const safeDiscount = Math.min(subtotalDzd, Math.max(0, Math.round(discountDzd)));
  const safeDeliveryFee = Math.max(0, Math.round(deliveryFeeDzd));
  const totalDzd = Math.max(0, subtotalDzd - safeDiscount + safeDeliveryFee);

  return { subtotalDzd, discountDzd: safeDiscount, deliveryFeeDzd: safeDeliveryFee, totalDzd };
}

/**
 * Transparent MVP profit formula from Section 6.4 of the TOJJAR specification:
 * Estimated profit = collectible delivered items - item purchase costs - attributed ads - packaging
 *                    - seller-borne shipping - other logged expenses.
 * Undelivered, cancelled, and returned orders are explicitly excluded from realized revenue.
 */
export function calculateMerchantProfit(
  orders: Order[],
  expenses: Expense[]
): ProfitBreakdown {
  const deliveredOrders = orders.filter((o) => o.status === 'delivered');
  const pendingOrders = orders.filter(
    (o) => o.status === 'to_confirm' || o.status === 'confirmed' || o.status === 'preparing' || o.status === 'shipped'
  );

  const deliveredRevenueDzd = deliveredOrders.reduce(
    (sum, o) => sum + Math.max(0, o.subtotalDzd - o.discountDzd),
    0
  );
  const pendingRevenueDzd = pendingOrders.reduce(
    (sum, o) => sum + Math.max(0, o.subtotalDzd - o.discountDzd),
    0
  );

  let knownProductCostsDzd = 0;
  let missingItemCostCount = 0;
  let sellerShippingCostsDzd = 0;
  let missingShippingCount = 0;

  for (const order of deliveredOrders) {
    for (const item of order.items) {
      if (item.unitCostSnapshotDzd === null || item.unitCostSnapshotDzd === undefined) {
        missingItemCostCount += 1;
      } else {
        knownProductCostsDzd += Math.max(0, Math.round(item.unitCostSnapshotDzd)) * Math.max(0, Math.round(item.quantity));
      }
    }
    if (order.sellerShippingCostDzd === null || order.sellerShippingCostDzd === undefined) {
      missingShippingCount += 1;
    } else {
      sellerShippingCostsDzd += Math.max(0, Math.round(order.sellerShippingCostDzd));
    }
  }

  const totalExpensesDzd = expenses.reduce((sum, e) => sum + Math.max(0, Math.round(e.amountDzd)), 0);
  const totalKnownCostsDzd = knownProductCostsDzd + sellerShippingCostsDzd + totalExpensesDzd;

  const missingCostReasons: string[] = [];
  if (missingItemCostCount > 0) {
    missingCostReasons.push(`missing_item_costs:${missingItemCostCount}`);
  }
  if (missingShippingCount > 0) {
    missingCostReasons.push(`missing_seller_shipping:${missingShippingCount}`);
  }

  const hasIncompleteCostData = missingCostReasons.length > 0;

  return {
    deliveredRevenueDzd,
    pendingRevenueDzd,
    knownProductCostsDzd,
    totalExpensesDzd,
    sellerShippingCostsDzd,
    totalKnownCostsDzd,
    estimatedProfitDzd: deliveredOrders.length === 0 && totalExpensesDzd === 0
      ? 0
      : deliveredRevenueDzd - totalKnownCostsDzd,
    hasIncompleteCostData,
    missingCostReasons,
  };
}

/**
 * Public no-login profit calculator (Section 6.6). Flags missing optional/required cost inputs.
 */
export function calculatePublicProfitEstimate(input: {
  deliveredOrders: number;
  averageBasketDzd: number;
  unitPurchaseCostDzd: number | null;
  adsCostDzd: number | null;
  packagingPerOrderDzd: number | null;
  sellerShippingPerOrderDzd: number | null;
  returnedOrders?: number;
  otherExpensesDzd?: number;
}): PublicProfitEstimateResult {
  const deliveredOrders = Math.max(0, Math.round(input.deliveredOrders));
  const returnedOrders = Math.max(0, Math.round(input.returnedOrders ?? 0));
  const avgBasket = Math.max(0, Math.round(input.averageBasketDzd));

  const effectiveDeliveredRevenueDzd = deliveredOrders * avgBasket;
  const returnedValueDzd = returnedOrders * avgBasket;
  const grossCollectibleDzd = effectiveDeliveredRevenueDzd + returnedValueDzd;

  const missingFields: string[] = [];
  if (input.unitPurchaseCostDzd === null) missingFields.push('unitPurchaseCostDzd');
  if (input.adsCostDzd === null) missingFields.push('adsCostDzd');
  if (input.packagingPerOrderDzd === null) missingFields.push('packagingPerOrderDzd');
  if (input.sellerShippingPerOrderDzd === null) missingFields.push('sellerShippingPerOrderDzd');

  const productCostsDzd = deliveredOrders * Math.max(0, Math.round(input.unitPurchaseCostDzd ?? 0));
  const adsCostDzd = Math.max(0, Math.round(input.adsCostDzd ?? 0));
  const packagingCostDzd = (deliveredOrders + returnedOrders) * Math.max(0, Math.round(input.packagingPerOrderDzd ?? 0));
  const sellerShippingCostDzd = (deliveredOrders + returnedOrders) * Math.max(0, Math.round(input.sellerShippingPerOrderDzd ?? 0));
  const otherExpensesDzd = Math.max(0, Math.round(input.otherExpensesDzd ?? 0));

  const knownCostsDzd =
    productCostsDzd + adsCostDzd + packagingCostDzd + sellerShippingCostDzd + otherExpensesDzd;
  const estimatedNetProfitDzd = effectiveDeliveredRevenueDzd - knownCostsDzd;
  const marginPercent =
    effectiveDeliveredRevenueDzd > 0
      ? Math.round((estimatedNetProfitDzd / effectiveDeliveredRevenueDzd) * 1000) / 10
      : null;

  return {
    grossCollectibleDzd,
    effectiveDeliveredRevenueDzd,
    returnedValueDzd,
    knownCostsDzd,
    productCostsDzd,
    adsCostDzd,
    packagingCostDzd,
    sellerShippingCostDzd,
    otherExpensesDzd,
    estimatedNetProfitDzd,
    marginPercent,
    incompleteData: missingFields.length > 0,
    missingFields,
  };
}

/**
 * Prevents negative inventory quantities unless explicitly overridden by admin audit workflow.
 */
export function clampStockQuantity(current: number, delta: number): { next: number; allowed: boolean } {
  const safeCurrent = Math.max(0, Math.round(current));
  const candidate = safeCurrent + Math.round(delta);
  if (candidate < 0) {
    return { next: safeCurrent, allowed: false };
  }
  return { next: candidate, allowed: true };
}

export function getProductTotalStock(product: Product): number {
  return product.variants.reduce((sum, v) => sum + Math.max(0, v.stockQuantity), 0);
}

export function isProductLowStock(product: Product): boolean {
  return product.variants.some((v) => v.stockQuantity <= v.lowStockThreshold);
}

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ['to_confirm', 'confirmed', 'cancelled'],
  to_confirm: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'shipped', 'cancelled'],
  preparing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned', 'cancelled'],
  delivered: ['returned'],
  cancelled: ['to_confirm'],
  returned: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function formatDzd(amount: number, locale: 'ar' | 'fr' | 'en' = 'en'): string {
  const rounded = Math.round(amount);
  const loc = locale === 'ar' ? 'ar-DZ' : locale === 'fr' ? 'fr-FR' : 'en-US';
  const formatted = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }).format(rounded);
  return locale === 'ar' ? `${formatted} دج` : `${formatted} DA`;
}

/**
 * Validates that dynamic image URLs strictly use http(s) protocols to prevent javascript:/data: XSS.
 */
export function sanitizeImageUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Safely escapes CSV fields and neutralizes formula injection prefixes (=, +, -, @).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Sanitizes untrusted customer text prior to AI extraction: trims control chars and caps length.
 */
export function sanitizeUntrustedMessage(raw: string, maxLength = 1500): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLength);
}
