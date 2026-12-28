import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMerchantProfit,
  calculateOrderTotals,
  calculatePublicProfitEstimate,
  canTransitionOrderStatus,
  clampStockQuantity,
  escapeCsvCell,
  sanitizeImageUrl,
  sanitizeUntrustedMessage,
} from './lib/commerce';
import type { Expense, Order } from './types';

function makeOrder(partial: Partial<Order>): Order {
  return {
    id: 'ord-1',
    orderNumber: 'TJ-1001',
    merchantId: 'm-1',
    customerId: 'c-1',
    customerName: 'Amine',
    customerPhone: '0550112233',
    customerWilaya: 'Alger',
    customerCommune: 'Hydra',
    customerAddress: 'Rue 1',
    source: 'instagram',
    status: 'delivered',
    paymentStatus: 'paid',
    deliveryStatus: 'delivered',
    subtotalDzd: 5000,
    discountDzd: 0,
    deliveryFeeDzd: 400,
    sellerShippingCostDzd: 450,
    totalDzd: 5400,
    carrier: 'Yalidine Express',
    trackingCode: 'YAL-123',
    returnReason: '',
    notes: '',
    items: [
      {
        id: 'i-1',
        productId: 'p-1',
        productVariantId: 'v-1',
        productNameSnapshot: 'Overshirt',
        variantLabelSnapshot: 'L / Black',
        quantity: 1,
        unitSalePriceDzd: 5000,
        unitCostSnapshotDzd: 2800,
      },
    ],
    deliveryEvents: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...partial,
  };
}

test('calculateOrderTotals clamps discounts and sums integer DZD cleanly', () => {
  const result = calculateOrderTotals(
    [
      { quantity: 2, unitSalePriceDzd: 3500 },
      { quantity: 1, unitSalePriceDzd: 1500 },
    ],
    1000,
    500
  );
  assert.equal(result.subtotalDzd, 8500);
  assert.equal(result.discountDzd, 1000);
  assert.equal(result.totalDzd, 8000);

  const overDiscount = calculateOrderTotals([{ quantity: 1, unitSalePriceDzd: 2000 }], 9000, 400);
  assert.equal(overDiscount.discountDzd, 2000);
  assert.equal(overDiscount.totalDzd, 400);
});

test('calculateMerchantProfit excludes returned/pending orders and flags missing costs', () => {
  const delivered = makeOrder({ id: 'o1', status: 'delivered', subtotalDzd: 5000, sellerShippingCostDzd: 450 });
  const returned = makeOrder({ id: 'o2', status: 'returned', subtotalDzd: 5000, sellerShippingCostDzd: 450 });
  const pending = makeOrder({ id: 'o3', status: 'confirmed', subtotalDzd: 4000, sellerShippingCostDzd: null });
  const expenses: Expense[] = [
    {
      id: 'e1',
      merchantId: 'm-1',
      category: 'ads',
      amountDzd: 600,
      expenseDate: '2026-12-20',
      orderId: null,
      note: 'Meta campaign',
      createdAt: '2026-12-20T00:00:00Z',
    },
  ];

  const complete = calculateMerchantProfit([delivered, returned, pending], expenses);
  assert.equal(complete.deliveredRevenueDzd, 5000);
  assert.equal(complete.pendingRevenueDzd, 4000);
  assert.equal(complete.knownProductCostsDzd, 2800);
  assert.equal(complete.sellerShippingCostsDzd, 450);
  assert.equal(complete.totalExpensesDzd, 600);
  assert.equal(complete.estimatedProfitDzd, 5000 - 2800 - 450 - 600);
  assert.equal(complete.hasIncompleteCostData, false);

  const missingCostOrder = makeOrder({
    id: 'o4',
    status: 'delivered',
    sellerShippingCostDzd: null,
    items: [
      {
        id: 'i2',
        productId: 'p-1',
        productVariantId: 'v-1',
        productNameSnapshot: 'Hoodie',
        variantLabelSnapshot: 'M / Forest',
        quantity: 1,
        unitSalePriceDzd: 5000,
        unitCostSnapshotDzd: null,
      },
    ],
  });
  const incomplete = calculateMerchantProfit([missingCostOrder], []);
  assert.equal(incomplete.hasIncompleteCostData, true);
  assert.equal(incomplete.missingCostReasons.length, 2);
});

test('calculatePublicProfitEstimate accounts for returns and flags missing fields', () => {
  const res = calculatePublicProfitEstimate({
    deliveredOrders: 10,
    returnedOrders: 2,
    averageBasketDzd: 4000,
    unitPurchaseCostDzd: 2000,
    adsCostDzd: 5000,
    packagingPerOrderDzd: 100,
    sellerShippingPerOrderDzd: 400,
  });
  assert.equal(res.effectiveDeliveredRevenueDzd, 40000);
  assert.equal(res.productCostsDzd, 20000);
  assert.equal(res.packagingCostDzd, 1200);
  assert.equal(res.sellerShippingCostDzd, 4800);
  assert.equal(res.estimatedNetProfitDzd, 40000 - (20000 + 5000 + 1200 + 4800));
  assert.equal(res.incompleteData, false);

  const incomplete = calculatePublicProfitEstimate({
    deliveredOrders: 5,
    averageBasketDzd: 4000,
    unitPurchaseCostDzd: null,
    adsCostDzd: 1000,
    packagingPerOrderDzd: null,
    sellerShippingPerOrderDzd: 400,
  });
  assert.equal(incomplete.incompleteData, true);
  assert.deepEqual(incomplete.missingFields, ['unitPurchaseCostDzd', 'packagingPerOrderDzd']);
});

test('clampStockQuantity blocks negative stock balances', () => {
  assert.deepEqual(clampStockQuantity(5, -3), { next: 2, allowed: true });
  assert.deepEqual(clampStockQuantity(2, -5), { next: 2, allowed: false });
  assert.deepEqual(clampStockQuantity(0, 4), { next: 4, allowed: true });
});

test('canTransitionOrderStatus guards invalid terminal transitions', () => {
  assert.equal(canTransitionOrderStatus('to_confirm', 'confirmed'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'shipped'), false);
  assert.equal(canTransitionOrderStatus('delivered', 'returned'), true);
  assert.equal(canTransitionOrderStatus('returned', 'confirmed'), false);
});

test('security helpers sanitize URLs, CSV formulas, and untrusted messages', () => {
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeImageUrl('data:text/html,<script>'), '');
  assert.equal(sanitizeImageUrl('https://example.com/item.jpg'), 'https://example.com/item.jpg');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(sanitizeUntrustedMessage('salam\u0000habibi'), 'salam habibi');
});
