import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { aiProvider } from './server/aiProvider';
import {
  DEMO_MERCHANT_ID,
  DEMO_USER_ID,
  db,
  generateId,
  hashPassword,
  verifyPassword,
  type StoredUser,
} from './server/store';
import {
  calculateMerchantProfit,
  calculateOrderTotals,
  calculatePublicProfitEstimate,
  canTransitionOrderStatus,
  clampStockQuantity,
  isProductLowStock,
  sanitizeImageUrl,
} from './src/lib/commerce';
import { getWilayaDefaultFee } from './src/lib/wilayas';
import type {
  DashboardSummary,
  DeliveryStatus,
  Order,
  OrderSource,
  OrderStatus,
  PaymentStatus,
  Product,
  UserSession,
} from './src/types';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Basic hardening headers without breaking AI Studio preview iframe framing.
app.disable('x-powered-by');
app.set('trust proxy', 1);
// Cross-origin API access for the Cloudflare Pages frontend.
const allowedOrigins = (process.env.APP_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.use(express.json({ limit: '512kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// In-memory opaque session registry (never stored in browser localStorage; held in JS memory).
interface SessionEntry {
  userId: string;
  merchantId: string;
  expiresAt: number;
}
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 3; // 3 days
const sessions = new Map<string, SessionEntry>();

function createSession(userId: string, merchantId: string): string {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, { userId, merchantId, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function getUserSessionPayload(user: StoredUser): UserSession | null {
  const merchant = db.data.merchants.find((m) => m.id === user.merchantId);
  if (!merchant) return null;
  return {
    id: user.id,
    merchantId: user.merchantId,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    merchant,
  };
}

// Simple sliding-window rate limiter keyed by IP + bucket.
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(bucket: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${bucket}:${req.ip || 'local'}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    existing.count += 1;
    return next();
  };
}

interface AuthedRequest extends Request {
  auth?: { user: StoredUser; merchantId: string; token: string };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = header.slice(7).trim();
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  const user = db.data.users.find((u) => u.id === session.userId && u.merchantId === session.merchantId);
  if (!user || user.status !== 'active') {
    sessions.delete(token);
    return res.status(401).json({ error: 'Account unavailable.' });
  }
  req.auth = { user, merchantId: user.merchantId, token };
  return next();
}

function getNextOrderNumber(merchantId: string): string {
  const count = db.data.orders.filter((o) => o.merchantId === merchantId).length;
  return `TJ-${2601 + count}`;
}

function derivePaymentAndDelivery(
  status: OrderStatus,
  currentPayment: PaymentStatus,
  currentDelivery: DeliveryStatus
): { paymentStatus: PaymentStatus; deliveryStatus: DeliveryStatus } {
  if (status === 'delivered') {
    return { paymentStatus: 'paid', deliveryStatus: 'delivered' };
  }
  if (status === 'returned') {
    return { paymentStatus: currentPayment === 'paid' ? 'refunded' : 'unpaid', deliveryStatus: 'returned' };
  }
  if (status === 'cancelled') {
    return { paymentStatus: 'unpaid', deliveryStatus: 'failed' };
  }
  if (status === 'shipped') {
    return { paymentStatus: 'pending_cod', deliveryStatus: 'in_transit' };
  }
  return { paymentStatus: currentPayment, deliveryStatus: currentDelivery };
}

// ---------- Validation Schemas ----------
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  businessName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  preferredLanguage: z.enum(['ar', 'fr', 'en']).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(128),
});

const variantSchema = z.object({
  id: z.string().optional(),
  size: z.string().trim().min(1).max(30),
  color: z.string().trim().min(1).max(40),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#0E5B4B'),
  stockQuantity: z.number().int().min(0).max(100000),
  lowStockThreshold: z.number().int().min(0).max(10000).default(5),
});

const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  sku: z.string().trim().max(40).optional().default(''),
  category: z.string().trim().min(2).max(50).default('Apparel'),
  description: z.string().trim().max(800).optional().default(''),
  imageUrl: z.string().trim().max(500).optional().default(''),
  garmentStyle: z
    .enum(['overshirt', 'hoodie', 'jacket', 'trousers', 'dress', 'bag', 'sneaker', 'accessory'])
    .default('overshirt'),
  salePriceDzd: z.number().int().min(0).max(10_000_000),
  purchaseCostDzd: z.number().int().min(0).max(10_000_000).nullable().optional().default(null),
  active: z.boolean().optional().default(true),
  variants: z.array(variantSchema).min(1).max(30),
});

const orderItemInputSchema = z.object({
  productId: z.string().nullable().optional(),
  productVariantId: z.string().nullable().optional(),
  productNameSnapshot: z.string().trim().min(1).max(140),
  variantLabelSnapshot: z.string().trim().max(80).optional().default(''),
  quantity: z.number().int().min(1).max(500),
  unitSalePriceDzd: z.number().int().min(0).max(10_000_000),
  unitCostSnapshotDzd: z.number().int().min(0).max(10_000_000).nullable().optional(),
});

const createOrderSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(6).max(30),
  customerWilaya: z.string().trim().min(2).max(60),
  customerCommune: z.string().trim().max(80).optional().default(''),
  customerAddress: z.string().trim().max(240).optional().default(''),
  source: z
    .enum(['instagram', 'facebook', 'whatsapp', 'storefront', 'manual', 'ai_draft'])
    .default('manual'),
  discountDzd: z.number().int().min(0).max(10_000_000).optional().default(0),
  deliveryFeeDzd: z.number().int().min(0).max(50_000).optional(),
  sellerShippingCostDzd: z.number().int().min(0).max(50_000).nullable().optional(),
  carrier: z.string().trim().max(80).optional().default(''),
  trackingCode: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(600).optional().default(''),
  aiDraftId: z.string().optional(),
  items: z.array(orderItemInputSchema).min(1).max(30),
});

const updateOrderSchema = z.object({
  status: z
    .enum(['draft', 'to_confirm', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled', 'returned'])
    .optional(),
  paymentStatus: z.enum(['pending_cod', 'paid', 'refunded', 'unpaid']).optional(),
  deliveryStatus: z.enum(['pending', 'in_transit', 'delivered', 'failed', 'returned']).optional(),
  carrier: z.string().trim().max(80).optional(),
  trackingCode: z.string().trim().max(80).optional(),
  sellerShippingCostDzd: z.number().int().min(0).max(50_000).nullable().optional(),
  returnReason: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(600).optional(),
  eventNote: z.string().trim().max(240).optional(),
});

const expenseSchema = z.object({
  category: z.enum(['ads', 'packaging', 'shipping', 'software', 'returns', 'other']),
  amountDzd: z.number().int().min(1).max(10_000_000),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  orderId: z.string().nullable().optional().default(null),
  note: z.string().trim().max(280).optional().default(''),
});

const profilePatchSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  businessName: z.string().trim().min(2).max(100).optional(),
  storeTagline: z.string().trim().max(200).optional(),
  storefrontEnabled: z.boolean().optional(),
  defaultWilaya: z.string().trim().min(2).max(60).optional(),
  defaultDeliveryFeeDzd: z.number().int().min(0).max(20_000).optional(),
  preferredLanguage: z.enum(['ar', 'fr', 'en']).optional(),
  planId: z.enum(['free', 'starter', 'pro', 'business']).optional(),
});

// ---------- Public Routes ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'tojjar-api' });
});

app.get('/api/public/plans', (_req, res) => {
  res.json({
    indicativeNotice: 'Experimental pilot pricing — configurable and subject to change prior to commercial launch.',
    plans: db.data.plans.filter((p) => p.active),
  });
});

app.post('/api/public/profit-estimate', rateLimit('profit-calc', 60, 60_000), (req, res) => {
  const schema = z.object({
    deliveredOrders: z.number().min(0).max(100_000),
    returnedOrders: z.number().min(0).max(100_000).optional().default(0),
    averageBasketDzd: z.number().min(0).max(10_000_000),
    unitPurchaseCostDzd: z.number().min(0).max(10_000_000).nullable(),
    adsCostDzd: z.number().min(0).max(50_000_000).nullable(),
    packagingPerOrderDzd: z.number().min(0).max(100_000).nullable(),
    sellerShippingPerOrderDzd: z.number().min(0).max(100_000).nullable(),
    otherExpensesDzd: z.number().min(0).max(50_000_000).optional().default(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid calculator inputs.' });
  }
  const result = calculatePublicProfitEstimate(parsed.data);
  return res.json(result);
});

app.post('/api/public/contact', rateLimit('contact', 10, 60_000), (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(120),
    subject: z.string().trim().min(2).max(120),
    message: z.string().trim().min(10).max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please complete all required fields.' });
  }
  db.data.contacts.unshift({
    id: generateId('cnt'),
    name: parsed.data.name,
    email: parsed.data.email,
    subject: parsed.data.subject,
    message: parsed.data.message,
    createdAt: new Date().toISOString(),
  });
  db.save();
  return res.status(201).json({ ok: true });
});

// Public Customer Storefront (exposes only active products from storefront-enabled demo/merchant stores; never exposes purchaseCostDzd).
app.get('/api/storefront/products', (_req, res) => {
  const merchant =
    db.data.merchants.find((m) => m.id === DEMO_MERCHANT_ID && m.storefrontEnabled) ??
    db.data.merchants.find((m) => m.storefrontEnabled);
  if (!merchant) {
    return res.json({ merchant: null, products: [] });
  }
  const products = db.data.products
    .filter((p) => p.merchantId === merchant.id && p.active)
    .map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      description: p.description,
      imageUrl: p.imageUrl,
      garmentStyle: p.garmentStyle,
      salePriceDzd: p.salePriceDzd,
      variants: p.variants,
    }));
  return res.json({
    merchant: {
      id: merchant.id,
      businessName: merchant.businessName,
      storeSlug: merchant.storeSlug,
      storeTagline: merchant.storeTagline,
      defaultDeliveryFeeDzd: merchant.defaultDeliveryFeeDzd,
      isDemo: merchant.isDemo,
    },
    products,
  });
});

app.post('/api/storefront/orders', rateLimit('store-order', 20, 60_000), (req, res) => {
  const schema = z.object({
    merchantId: z.string().min(1),
    customerName: z.string().trim().min(2).max(100),
    customerPhone: z.string().trim().min(6).max(30),
    customerWilaya: z.string().trim().min(2).max(60),
    customerCommune: z.string().trim().max(80).optional().default(''),
    customerAddress: z.string().trim().min(4).max(240),
    notes: z.string().trim().max(400).optional().default(''),
    items: z
      .array(
        z.object({
          productId: z.string().min(1),
          productVariantId: z.string().min(1),
          quantity: z.number().int().min(1).max(20),
        })
      )
      .min(1)
      .max(15),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please check your delivery details and cart items.' });
  }
  const merchant = db.data.merchants.find(
    (m) => m.id === parsed.data.merchantId && m.storefrontEnabled
  );
  if (!merchant) {
    return res.status(404).json({ error: 'Storefront not found or currently unavailable.' });
  }

  const orderItems = [];
  for (const reqItem of parsed.data.items) {
    const product = db.data.products.find(
      (p) => p.id === reqItem.productId && p.merchantId === merchant.id && p.active
    );
    if (!product) {
      return res.status(400).json({ error: 'One of the selected items is no longer available.' });
    }
    const variant = product.variants.find((v) => v.id === reqItem.productVariantId);
    if (!variant) {
      return res.status(400).json({ error: `Variant not found for ${product.name}.` });
    }
    if (variant.stockQuantity < reqItem.quantity) {
      return res.status(409).json({
        error: `Insufficient stock for ${product.name} (${variant.size} / ${variant.color}).`,
      });
    }
    // Always compute authoritative price & cost from server catalog (never trust browser price!).
    orderItems.push({
      id: generateId('oi'),
      productId: product.id,
      productVariantId: variant.id,
      productNameSnapshot: product.name,
      variantLabelSnapshot: `${variant.size} / ${variant.color}`,
      quantity: reqItem.quantity,
      unitSalePriceDzd: product.salePriceDzd,
      unitCostSnapshotDzd: product.purchaseCostDzd,
    });
  }

  // Deduct stock after verifying all items succeeded.
  for (const oi of orderItems) {
    const product = db.data.products.find((p) => p.id === oi.productId);
    const variant = product?.variants.find((v) => v.id === oi.productVariantId);
    if (variant) {
      variant.stockQuantity = clampStockQuantity(variant.stockQuantity, -oi.quantity).next;
    }
  }

  const deliveryFeeDzd = getWilayaDefaultFee(parsed.data.customerWilaya);
  const totals = calculateOrderTotals(orderItems, 0, deliveryFeeDzd);

  let customer = db.data.customers.find(
    (c) => c.merchantId === merchant.id && c.phone.replace(/\s+/g, '') === parsed.data.customerPhone.replace(/\s+/g, '')
  );
  if (!customer) {
    customer = {
      id: generateId('cust'),
      merchantId: merchant.id,
      name: parsed.data.customerName,
      phone: parsed.data.customerPhone,
      wilaya: parsed.data.customerWilaya,
      commune: parsed.data.customerCommune,
      address: parsed.data.customerAddress,
      createdAt: new Date().toISOString(),
    };
    db.data.customers.unshift(customer);
  }

  const now = new Date().toISOString();
  const order: Order = {
    id: generateId('ord'),
    orderNumber: getNextOrderNumber(merchant.id),
    merchantId: merchant.id,
    customerId: customer.id,
    customerName: parsed.data.customerName,
    customerPhone: parsed.data.customerPhone,
    customerWilaya: parsed.data.customerWilaya,
    customerCommune: parsed.data.customerCommune,
    customerAddress: parsed.data.customerAddress,
    source: 'storefront',
    status: 'to_confirm',
    paymentStatus: 'pending_cod',
    deliveryStatus: 'pending',
    ...totals,
    sellerShippingCostDzd: deliveryFeeDzd,
    carrier: '',
    trackingCode: '',
    returnReason: '',
    notes: parsed.data.notes,
    items: orderItems,
    deliveryEvents: [
      {
        id: generateId('de'),
        status: 'to_confirm',
        carrier: '',
        trackingCode: '',
        note: 'Order placed via TOJJAR customer storefront (Cash on Delivery)',
        eventDate: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  db.data.orders.unshift(order);
  db.appendAudit({
    merchantId: merchant.id,
    actorUserId: null,
    actorName: 'Storefront',
    action: 'order.created',
    entityType: 'order',
    entityId: order.id,
    summary: `New COD storefront order ${order.orderNumber} from ${order.customerWilaya}`,
  });
  db.save();

  return res.status(201).json({
    orderNumber: order.orderNumber,
    status: order.status,
    totalDzd: order.totalDzd,
    deliveryFeeDzd: order.deliveryFeeDzd,
    customerWilaya: order.customerWilaya,
  });
});

app.get('/api/storefront/track/:orderNumber', rateLimit('track', 30, 60_000), (req, res) => {
  const num = String(req.params.orderNumber || '').trim().toUpperCase();
  const phone = String(req.query.phone || '').replace(/\s+/g, '');
  if (!num || phone.length < 4) {
    return res.status(400).json({ error: 'Provide both your order number and phone digits to track.' });
  }
  const order = db.data.orders.find(
    (o) =>
      o.orderNumber.toUpperCase() === num &&
      o.customerPhone.replace(/\s+/g, '').endsWith(phone.slice(-6))
  );
  if (!order) {
    return res.status(404).json({ error: 'No matching order found. Verify the order number and phone.' });
  }
  return res.json({
    orderNumber: order.orderNumber,
    status: order.status,
    deliveryStatus: order.deliveryStatus,
    carrier: order.carrier,
    trackingCode: order.trackingCode,
    totalDzd: order.totalDzd,
    wilaya: order.customerWilaya,
    createdAt: order.createdAt,
    events: order.deliveryEvents.map((e) => ({
      status: e.status,
      note: e.note,
      eventDate: e.eventDate,
    })),
  });
});

// ---------- Authentication Routes ----------
app.post('/api/auth/register', rateLimit('auth-register', 10, 60_000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please complete all fields (password must be at least 8 characters).' });
  }
  const email = parsed.data.email.toLowerCase();
  if (db.data.users.some((u) => u.email.toLowerCase() === email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const merchantId = generateId('merch');
  const slugBase = parsed.data.businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'store';
  const now = new Date().toISOString();

  db.data.merchants.push({
    id: merchantId,
    businessName: parsed.data.businessName,
    storeSlug: `${slugBase}-${crypto.randomBytes(2).toString('hex')}`,
    storeTagline: '',
    storefrontEnabled: false,
    defaultWilaya: 'Alger',
    defaultDeliveryFeeDzd: 500,
    preferredLanguage: parsed.data.preferredLanguage ?? 'en',
    planId: 'free',
    isDemo: false,
    createdAt: now,
  });

  const user: StoredUser = {
    id: generateId('user'),
    merchantId,
    fullName: parsed.data.fullName,
    email,
    passwordHash: hashPassword(parsed.data.password),
    role: 'owner',
    emailVerified: false,
    status: 'active',
    createdAt: now,
  };
  db.data.users.push(user);
  db.appendAudit({
    merchantId,
    actorUserId: user.id,
    actorName: user.fullName,
    action: 'account.registered',
    entityType: 'merchant',
    entityId: merchantId,
    summary: `Created merchant workspace "${parsed.data.businessName}"`,
  });

  const token = createSession(user.id, merchantId);
  return res.status(201).json({
    token,
    user: getUserSessionPayload(user),
  });
});

app.post('/api/auth/login', rateLimit('auth-login', 20, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter a valid email and password.' });
  }
  const email = parsed.data.email.toLowerCase();
  const user = db.data.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  const token = createSession(user.id, user.merchantId);
  return res.json({
    token,
    user: getUserSessionPayload(user),
  });
});

// Explicit, clearly-labeled demo tenant login so evaluators can explore populated data immediately.
app.post('/api/auth/demo', rateLimit('auth-demo', 30, 60_000), (_req, res) => {
  const demoUser = db.data.users.find((u) => u.id === DEMO_USER_ID);
  if (!demoUser) {
    return res.status(404).json({ error: 'Demo workspace unavailable.' });
  }
  const token = createSession(demoUser.id, DEMO_MERCHANT_ID);
  return res.json({
    token,
    user: getUserSessionPayload(demoUser),
  });
});

app.post('/api/auth/forgot-password', rateLimit('auth-forgot', 10, 60_000), (req, res) => {
  const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  const user = db.data.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
  if (user && user.id !== DEMO_USER_ID) {
    const rawToken = crypto.randomBytes(16).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    db.data.resetTokens.push({
      tokenHash,
      userId: user.id,
      expiresAt: Date.now() + 1000 * 60 * 30,
    });
    db.save();
  }
  // Always return neutral response to prevent account enumeration.
  return res.json({
    ok: true,
    message: 'If an account matches that email, password reset instructions have been queued.',
  });
});

app.post('/api/auth/reset-password', rateLimit('auth-reset', 10, 60_000), (req, res) => {
  const parsed = z
    .object({ token: z.string().min(6), password: z.string().min(8).max(128) })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide a valid reset token and a password of at least 8 characters.' });
  }
  const tokenHash = crypto.createHash('sha256').update(parsed.data.token.trim()).digest('hex');
  const idx = db.data.resetTokens.findIndex((t) => t.tokenHash === tokenHash && t.expiresAt > Date.now());
  if (idx === -1) {
    return res.status(400).json({ error: 'Invalid or expired reset token.' });
  }
  const entry = db.data.resetTokens[idx];
  const user = db.data.users.find((u) => u.id === entry.userId);
  if (!user) {
    return res.status(400).json({ error: 'Account not found.' });
  }
  user.passwordHash = hashPassword(parsed.data.password);
  db.data.resetTokens.splice(idx, 1);
  db.save();
  return res.json({ ok: true });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.auth?.token) {
    sessions.delete(req.auth.token);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: getUserSessionPayload(req.auth!.user) });
});

// ---------- Protected Merchant Routes (Strictly Tenant-Scoped) ----------
app.get('/api/dashboard/summary', requireAuth, (req: AuthedRequest, res) => {
  const merchantId = req.auth!.merchantId;
  const merchant = db.data.merchants.find((m) => m.id === merchantId)!;
  const periodDays = Math.min(90, Math.max(7, Number(req.query.days) || 30));
  const cutoffMs = Date.now() - periodDays * 24 * 60 * 60 * 1000;
  const todayStr = new Date().toISOString().slice(0, 10);

  const allOrders = db.data.orders.filter((o) => o.merchantId === merchantId);
  const periodOrders = allOrders.filter((o) => new Date(o.createdAt).getTime() >= cutoffMs);
  const periodExpenses = db.data.expenses.filter(
    (e) => e.merchantId === merchantId && new Date(e.expenseDate).getTime() >= cutoffMs
  );
  const merchantProducts = db.data.products.filter((p) => p.merchantId === merchantId && p.active);
  const merchantCustomers = db.data.customers.filter((c) => c.merchantId === merchantId);

  const profit = calculateMerchantProfit(periodOrders, periodExpenses);

  const channelMap = new Map<OrderSource, { count: number; revenueDzd: number }>();
  const wilayaMap = new Map<string, { count: number; revenueDzd: number }>();
  const productMap = new Map<string, { unitsSold: number; revenueDzd: number; costDzd: number; hasNullCost: boolean }>();

  for (const order of periodOrders) {
    const ch = channelMap.get(order.source) ?? { count: 0, revenueDzd: 0 };
    ch.count += 1;
    if (order.status === 'delivered') {
      ch.revenueDzd += Math.max(0, order.subtotalDzd - order.discountDzd);
    }
    channelMap.set(order.source, ch);

    const wKey = order.customerWilaya || 'Unspecified';
    const wl = wilayaMap.get(wKey) ?? { count: 0, revenueDzd: 0 };
    wl.count += 1;
    if (order.status === 'delivered') {
      wl.revenueDzd += Math.max(0, order.subtotalDzd - order.discountDzd);
    }
    wilayaMap.set(wKey, wl);

    if (order.status === 'delivered') {
      for (const item of order.items) {
        const entry = productMap.get(item.productNameSnapshot) ?? {
          unitsSold: 0,
          revenueDzd: 0,
          costDzd: 0,
          hasNullCost: false,
        };
        entry.unitsSold += item.quantity;
        entry.revenueDzd += item.quantity * item.unitSalePriceDzd;
        if (item.unitCostSnapshotDzd === null) {
          entry.hasNullCost = true;
        } else {
          entry.costDzd += item.quantity * item.unitCostSnapshotDzd;
        }
        productMap.set(item.productNameSnapshot, entry);
      }
    }
  }

  // Daily chart buckets (show 14 compact bars for readability).
  const bucketCount = periodDays <= 14 ? periodDays : 12;
  const stepDays = periodDays / bucketCount;
  const dailySeries: DashboardSummary['dailySeries'] = [];
  for (let i = bucketCount - 1; i >= 0; i--) {
    const endMs = Date.now() - i * stepDays * 86_400_000;
    const startMs = endMs - stepDays * 86_400_000;
    const labelDate = new Date(endMs);
    const label = `${labelDate.getUTCDate()}/${labelDate.getUTCMonth() + 1}`;
    const bOrders = periodOrders.filter((o) => {
      const t = new Date(o.createdAt).getTime();
      return t >= startMs && t <= endMs;
    });
    const bExpenses = periodExpenses.filter((e) => {
      const t = new Date(e.expenseDate).getTime();
      return t >= startMs && t <= endMs;
    });
    const bp = calculateMerchantProfit(bOrders, bExpenses);
    dailySeries.push({
      date: labelDate.toISOString().slice(0, 10),
      label,
      revenueDzd: bp.deliveredRevenueDzd,
      costsDzd: bp.totalKnownCostsDzd,
      profitDzd: bp.estimatedProfitDzd ?? 0,
      orders: bOrders.length,
    });
  }

  const summary: DashboardSummary = {
    isDemo: merchant.isDemo,
    periodDays,
    ordersToday: allOrders.filter((o) => o.createdAt.slice(0, 10) === todayStr).length,
    ordersPending: periodOrders.filter((o) =>
      ['draft', 'to_confirm', 'confirmed', 'preparing', 'shipped'].includes(o.status)
    ).length,
    ordersDelivered: periodOrders.filter((o) => o.status === 'delivered').length,
    ordersCancelledOrReturned: periodOrders.filter((o) =>
      ['cancelled', 'returned'].includes(o.status)
    ).length,
    lowStockProducts: merchantProducts.filter(isProductLowStock).length,
    totalProducts: merchantProducts.length,
    totalCustomers: merchantCustomers.length,
    deliveredRevenueDzd: profit.deliveredRevenueDzd,
    pendingRevenueDzd: profit.pendingRevenueDzd,
    knownProductCostsDzd: profit.knownProductCostsDzd,
    totalExpensesDzd: profit.totalExpensesDzd,
    sellerShippingCostsDzd: profit.sellerShippingCostsDzd,
    estimatedProfitDzd: profit.estimatedProfitDzd,
    hasIncompleteCostData: profit.hasIncompleteCostData,
    missingCostReasons: profit.missingCostReasons,
    channelBreakdown: Array.from(channelMap.entries())
      .map(([source, v]) => ({ source, ...v }))
      .sort((a, b) => b.count - a.count),
    wilayaBreakdown: Array.from(wilayaMap.entries())
      .map(([wilaya, v]) => ({ wilaya, ...v }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    dailySeries,
    topProducts: Array.from(productMap.entries())
      .map(([productName, v]) => ({
        productName,
        unitsSold: v.unitsSold,
        revenueDzd: v.revenueDzd,
        marginDzd: v.hasNullCost ? null : v.revenueDzd - v.costDzd,
      }))
      .sort((a, b) => b.revenueDzd - a.revenueDzd)
      .slice(0, 5),
  };

  return res.json(summary);
});

// Products CRUD
app.get('/api/products', requireAuth, (req: AuthedRequest, res) => {
  const merchantId = req.auth!.merchantId;
  const products = db.data.products.filter((p) => p.merchantId === merchantId && p.active);
  res.json({ products });
});

app.post('/api/products', requireAuth, (req: AuthedRequest, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid product details. Check name, price, and variants.' });
  }
  const now = new Date().toISOString();
  const product: Product = {
    id: generateId('prod'),
    merchantId: req.auth!.merchantId,
    name: parsed.data.name,
    sku: parsed.data.sku,
    category: parsed.data.category,
    description: parsed.data.description,
    imageUrl: sanitizeImageUrl(parsed.data.imageUrl),
    garmentStyle: parsed.data.garmentStyle,
    salePriceDzd: parsed.data.salePriceDzd,
    purchaseCostDzd: parsed.data.purchaseCostDzd ?? null,
    active: true,
    variants: parsed.data.variants.map((v) => ({
      id: generateId('var'),
      size: v.size,
      color: v.color,
      colorHex: v.colorHex,
      stockQuantity: v.stockQuantity,
      lowStockThreshold: v.lowStockThreshold,
    })),
    createdAt: now,
    updatedAt: now,
  };
  db.data.products.unshift(product);
  db.appendAudit({
    merchantId: req.auth!.merchantId,
    actorUserId: req.auth!.user.id,
    actorName: req.auth!.user.fullName,
    action: 'product.created',
    entityType: 'product',
    entityId: product.id,
    summary: `Added product "${product.name}" (${product.variants.length} variant${product.variants.length > 1 ? 's' : ''})`,
  });
  return res.status(201).json({ product });
});

app.patch('/api/products/:id', requireAuth, (req: AuthedRequest, res) => {
  const product = db.data.products.find(
    (p) => p.id === req.params.id && p.merchantId === req.auth!.merchantId
  );
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  const parsed = productSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid product update payload.' });
  }
  if (parsed.data.name !== undefined) product.name = parsed.data.name;
  if (parsed.data.sku !== undefined) product.sku = parsed.data.sku;
  if (parsed.data.category !== undefined) product.category = parsed.data.category;
  if (parsed.data.description !== undefined) product.description = parsed.data.description;
  if (parsed.data.imageUrl !== undefined) product.imageUrl = sanitizeImageUrl(parsed.data.imageUrl);
  if (parsed.data.garmentStyle !== undefined) product.garmentStyle = parsed.data.garmentStyle;
  if (parsed.data.salePriceDzd !== undefined) product.salePriceDzd = parsed.data.salePriceDzd;
  if (parsed.data.purchaseCostDzd !== undefined) product.purchaseCostDzd = parsed.data.purchaseCostDzd;
  if (parsed.data.active !== undefined) product.active = parsed.data.active;
  if (parsed.data.variants !== undefined) {
    product.variants = parsed.data.variants.map((v) => ({
      id: v.id || generateId('var'),
      size: v.size,
      color: v.color,
      colorHex: v.colorHex,
      stockQuantity: Math.max(0, v.stockQuantity),
      lowStockThreshold: Math.max(0, v.lowStockThreshold),
    }));
  }
  product.updatedAt = new Date().toISOString();
  db.appendAudit({
    merchantId: req.auth!.merchantId,
    actorUserId: req.auth!.user.id,
    actorName: req.auth!.user.fullName,
    action: 'product.updated',
    entityType: 'product',
    entityId: product.id,
    summary: `Updated product "${product.name}"`,
  });
  return res.json({ product });
});

app.delete('/api/products/:id', requireAuth, (req: AuthedRequest, res) => {
  const product = db.data.products.find(
    (p) => p.id === req.params.id && p.merchantId === req.auth!.merchantId
  );
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  product.active = false;
  product.updatedAt = new Date().toISOString();
  db.appendAudit({
    merchantId: req.auth!.merchantId,
    actorUserId: req.auth!.user.id,
    actorName: req.auth!.user.fullName,
    action: 'product.archived',
    entityType: 'product',
    entityId: product.id,
    summary: `Archived product "${product.name}"`,
  });
  return res.json({ ok: true });
});

// Orders CRUD
app.get('/api/orders', requireAuth, (req: AuthedRequest, res) => {
  const orders = db.data.orders.filter((o) => o.merchantId === req.auth!.merchantId);
  res.json({ orders });
});

app.get('/api/orders/:id', requireAuth, (req: AuthedRequest, res) => {
  const order = db.data.orders.find(
    (o) => o.id === req.params.id && o.merchantId === req.auth!.merchantId
  );
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  res.json({ order });
});

app.post('/api/orders', requireAuth, (req: AuthedRequest, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid order details. Check customer, phone, wilaya, and items.' });
  }
  const merchantId = req.auth!.merchantId;
  const merchant = db.data.merchants.find((m) => m.id === merchantId)!;
  const deliveryFeeDzd =
    parsed.data.deliveryFeeDzd ?? getWilayaDefaultFee(parsed.data.customerWilaya || merchant.defaultWilaya);

  // Resolve unit cost snapshot from catalog when productId matches tenant's catalog.
  const normalizedItems = parsed.data.items.map((item) => {
    const product = item.productId
      ? db.data.products.find((p) => p.id === item.productId && p.merchantId === merchantId)
      : undefined;
    const cost =
      item.unitCostSnapshotDzd !== undefined
        ? item.unitCostSnapshotDzd
        : product?.purchaseCostDzd ?? null;
    if (product && item.productVariantId) {
      const variant = product.variants.find((v) => v.id === item.productVariantId);
      if (variant) {
        const clamped = clampStockQuantity(variant.stockQuantity, -item.quantity);
        if (clamped.allowed) {
          variant.stockQuantity = clamped.next;
        }
      }
    }
    return {
      id: generateId('oi'),
      productId: product?.id ?? null,
      productVariantId: item.productVariantId ?? null,
      productNameSnapshot: item.productNameSnapshot,
      variantLabelSnapshot: item.variantLabelSnapshot,
      quantity: item.quantity,
      unitSalePriceDzd: item.unitSalePriceDzd,
      unitCostSnapshotDzd: cost,
    };
  });

  const totals = calculateOrderTotals(normalizedItems, parsed.data.discountDzd, deliveryFeeDzd);

  let customer = db.data.customers.find(
    (c) =>
      c.merchantId === merchantId &&
      c.phone.replace(/\s+/g, '') === parsed.data.customerPhone.replace(/\s+/g, '')
  );
  if (!customer) {
    customer = {
      id: generateId('cust'),
      merchantId,
      name: parsed.data.customerName,
      phone: parsed.data.customerPhone,
      wilaya: parsed.data.customerWilaya,
      commune: parsed.data.customerCommune,
      address: parsed.data.customerAddress,
      createdAt: new Date().toISOString(),
    };
    db.data.customers.unshift(customer);
  }

  const now = new Date().toISOString();
  const order: Order = {
    id: generateId('ord'),
    orderNumber: getNextOrderNumber(merchantId),
    merchantId,
    customerId: customer.id,
    customerName: parsed.data.customerName,
    customerPhone: parsed.data.customerPhone,
    customerWilaya: parsed.data.customerWilaya,
    customerCommune: parsed.data.customerCommune,
    customerAddress: parsed.data.customerAddress,
    source: parsed.data.source,
    status: 'to_confirm',
    paymentStatus: 'pending_cod',
    deliveryStatus: 'pending',
    ...totals,
    sellerShippingCostDzd:
      parsed.data.sellerShippingCostDzd !== undefined ? parsed.data.sellerShippingCostDzd : deliveryFeeDzd,
    carrier: parsed.data.carrier,
    trackingCode: parsed.data.trackingCode,
    returnReason: '',
    notes: parsed.data.notes,
    items: normalizedItems,
    deliveryEvents: [
      {
        id: generateId('de'),
        status: 'to_confirm',
        carrier: parsed.data.carrier,
        trackingCode: parsed.data.trackingCode,
        note:
          parsed.data.source === 'ai_draft'
            ? 'Confirmed from AI-assisted Darija draft after merchant review'
            : 'Order created manually',
        eventDate: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  db.data.orders.unshift(order);

  if (parsed.data.aiDraftId) {
    const draft = db.data.aiDrafts.find(
      (d) => d.id === parsed.data.aiDraftId && d.merchantId === merchantId
    );
    if (draft) {
      draft.confirmedOrderId = order.id;
      draft.confirmedAt = now;
    }
  }

  db.appendAudit({
    merchantId,
    actorUserId: req.auth!.user.id,
    actorName: req.auth!.user.fullName,
    action: parsed.data.source === 'ai_draft' ? 'ai_draft.confirmed' : 'order.created',
    entityType: 'order',
    entityId: order.id,
    summary: `Created order ${order.orderNumber} for ${order.customerName} (${order.customerWilaya})`,
  });

  return res.status(201).json({ order });
});

app.patch('/api/orders/:id', requireAuth, (req: AuthedRequest, res) => {
  const order = db.data.orders.find(
    (o) => o.id === req.params.id && o.merchantId === req.auth!.merchantId
  );
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  const parsed = updateOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid order update payload.' });
  }

  const now = new Date().toISOString();
  if (parsed.data.status && parsed.data.status !== order.status) {
    if (!canTransitionOrderStatus(order.status, parsed.data.status)) {
      return res.status(409).json({
        error: `Cannot transition order from "${order.status}" to "${parsed.data.status}".`,
      });
    }
    order.status = parsed.data.status;
    const derived = derivePaymentAndDelivery(
      order.status,
      parsed.data.paymentStatus ?? order.paymentStatus,
      parsed.data.deliveryStatus ?? order.deliveryStatus
    );
    order.paymentStatus = parsed.data.paymentStatus ?? derived.paymentStatus;
    order.deliveryStatus = parsed.data.deliveryStatus ?? derived.deliveryStatus;
    order.deliveryEvents.push({
      id: generateId('de'),
      status: order.status,
      carrier: parsed.data.carrier ?? order.carrier,
      trackingCode: parsed.data.trackingCode ?? order.trackingCode,
      note:
        parsed.data.eventNote ||
        (order.status === 'returned' && parsed.data.returnReason
          ? `Returned: ${parsed.data.returnReason}`
          : `Status updated to ${order.status.replace('_', ' ')}`),
      eventDate: now,
    });
  } else {
    if (parsed.data.paymentStatus) order.paymentStatus = parsed.data.paymentStatus;
    if (parsed.data.deliveryStatus) order.deliveryStatus = parsed.data.deliveryStatus;
  }

  if (parsed.data.carrier !== undefined) order.carrier = parsed.data.carrier;
  if (parsed.data.trackingCode !== undefined) order.trackingCode = parsed.data.trackingCode;
  if (parsed.data.sellerShippingCostDzd !== undefined) {
    order.sellerShippingCostDzd = parsed.data.sellerShippingCostDzd;
  }
  if (parsed.data.returnReason !== undefined) order.returnReason = parsed.data.returnReason;
  if (parsed.data.notes !== undefined) order.notes = parsed.data.notes;
  order.updatedAt = now;

  db.appendAudit({
    merchantId: req.auth!.merchantId,
    actorUserId: req.auth!.user.id,
    actorName: req.auth!.user.fullName,
    action: 'order.updated',
    entityType: 'order',
    entityId: order.id,
    summary: `Order ${order.orderNumber} updated (${order.status.replace('_', ' ')})`,
  });

  return res.json({ order });
});

// Expenses CRUD
app.get('/api/expenses', requireAuth, (req: AuthedRequest, res) => {
  const expenses = db.data.expenses.filter((e) => e.merchantId === req.auth!.merchantId);
  res.json({ expenses });
});

app.post('/api/expenses', requireAuth, (req: AuthedRequest, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid expense fields.' });
  }
  const expense = {
    id: generateId('exp'),
    merchantId: req.auth!.merchantId,
    category: parsed.data.category,
    amountDzd: parsed.data.amountDzd,
    expenseDate: parsed.data.expenseDate,
    orderId: parsed.data.orderId ?? null,
    note: parsed.data.note,
    createdAt: new Date().toISOString(),
  };
  db.data.expenses.unshift(expense);
  db.appendAudit({
    merchantId: req.auth!.merchantId,
    actorUserId: req.auth!.user.id,
    actorName: req.auth!.user.fullName,
    action: 'expense.added',
    entityType: 'expense',
    entityId: expense.id,
    summary: `Logged ${expense.category} expense: ${expense.amountDzd} DA`,
  });
  return res.status(201).json({ expense });
});

app.delete('/api/expenses/:id', requireAuth, (req: AuthedRequest, res) => {
  const idx = db.data.expenses.findIndex(
    (e) => e.id === req.params.id && e.merchantId === req.auth!.merchantId
  );
  if (idx === -1) {
    return res.status(404).json({ error: 'Expense not found.' });
  }
  const [removed] = db.data.expenses.splice(idx, 1);
  db.appendAudit({
    merchantId: req.auth!.merchantId,
    actorUserId: req.auth!.user.id,
    actorName: req.auth!.user.fullName,
    action: 'expense.deleted',
    entityType: 'expense',
    entityId: removed.id,
    summary: `Removed ${removed.category} expense (${removed.amountDzd} DA)`,
  });
  return res.json({ ok: true });
});

// Customers & Activity
app.get('/api/customers', requireAuth, (req: AuthedRequest, res) => {
  const merchantId = req.auth!.merchantId;
  const customers = db.data.customers
    .filter((c) => c.merchantId === merchantId)
    .map((c) => {
      const orders = db.data.orders.filter(
        (o) => o.merchantId === merchantId && o.customerId === c.id
      );
      const deliveredTotal = orders
        .filter((o) => o.status === 'delivered')
        .reduce((sum, o) => sum + o.totalDzd, 0);
      return {
        ...c,
        orderCount: orders.length,
        deliveredTotalDzd: deliveredTotal,
        lastOrderAt: orders[0]?.createdAt ?? c.createdAt,
      };
    });
  res.json({ customers });
});

app.get('/api/activity', requireAuth, (req: AuthedRequest, res) => {
  const logs = db.data.auditLogs
    .filter((l) => l.merchantId === req.auth!.merchantId)
    .slice(0, 60);
  res.json({ logs });
});

// AI Order Draft Extraction (Darija / Arabic / French)
app.post('/api/ai/order-draft', requireAuth, rateLimit('ai-draft', 15, 60_000), async (req: AuthedRequest, res) => {
  const schema = z.object({
    message: z.string().trim().min(5).max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Paste a customer message of at least 5 characters.' });
  }
  const merchantId = req.auth!.merchantId;
  const catalogProductNames = db.data.products
    .filter((p) => p.merchantId === merchantId && p.active)
    .map((p) => p.name);

  try {
    const extracted = await aiProvider.extractOrderDraft({
      catalogProductNames,
      rawMessage: parsed.data.message,
    });
    const draftId = generateId('aid');
    db.data.aiDrafts.unshift({
      id: draftId,
      merchantId,
      inputText: extracted.rawInputText,
      structuredResult: extracted as unknown as Record<string, unknown>,
      confirmedOrderId: null,
      confirmedAt: null,
      createdAt: new Date().toISOString(),
    });
    db.appendAudit({
      merchantId,
      actorUserId: req.auth!.user.id,
      actorName: req.auth!.user.fullName,
      action: 'ai_draft.extracted',
      entityType: 'ai_draft',
      entityId: draftId,
      summary: `Extracted editable order draft (${extracted.detectedLanguage}; ${extracted.missingFields.length} missing fields)`,
    });
    return res.json({ draft: { draftId, ...extracted } });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'UNKNOWN';
    if (code === 'GEMINI_API_KEY_MISSING') {
      return res.status(503).json({
        error: 'AI extraction service is not configured. Add GEMINI_API_KEY in Settings > Secrets, or continue with manual order entry.',
        code: 'AI_NOT_CONFIGURED',
      });
    }
    return res.status(502).json({
      error: 'Unable to parse the message right now. Please try again or use manual order entry.',
      code: 'AI_UPSTREAM_ERROR',
    });
  }
});

// Settings / Profile
app.get('/api/settings/profile', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: getUserSessionPayload(req.auth!.user) });
});

app.patch('/api/settings/profile', requireAuth, (req: AuthedRequest, res) => {
  const parsed = profilePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid profile settings.' });
  }
  const user = req.auth!.user;
  const merchant = db.data.merchants.find((m) => m.id === req.auth!.merchantId)!;

  if (parsed.data.fullName !== undefined) user.fullName = parsed.data.fullName;
  if (parsed.data.businessName !== undefined) merchant.businessName = parsed.data.businessName;
  if (parsed.data.storeTagline !== undefined) merchant.storeTagline = parsed.data.storeTagline;
  if (parsed.data.storefrontEnabled !== undefined) merchant.storefrontEnabled = parsed.data.storefrontEnabled;
  if (parsed.data.defaultWilaya !== undefined) merchant.defaultWilaya = parsed.data.defaultWilaya;
  if (parsed.data.defaultDeliveryFeeDzd !== undefined) {
    merchant.defaultDeliveryFeeDzd = parsed.data.defaultDeliveryFeeDzd;
  }
  if (parsed.data.preferredLanguage !== undefined) {
    merchant.preferredLanguage = parsed.data.preferredLanguage;
  }
  if (parsed.data.planId !== undefined) {
    merchant.planId = parsed.data.planId;
  }
  db.appendAudit({
    merchantId: merchant.id,
    actorUserId: user.id,
    actorName: user.fullName,
    action: 'settings.updated',
    entityType: 'merchant',
    entityId: merchant.id,
    summary: 'Updated merchant workspace preferences',
  });
  return res.json({ user: getUserSessionPayload(user) });
});

app.get('/api/settings/export', requireAuth, (req: AuthedRequest, res) => {
  const merchantId = req.auth!.merchantId;
  const merchant = db.data.merchants.find((m) => m.id === merchantId)!;
  res.json({
    exportedAt: new Date().toISOString(),
    merchant,
    products: db.data.products.filter((p) => p.merchantId === merchantId),
    orders: db.data.orders.filter((o) => o.merchantId === merchantId),
    expenses: db.data.expenses.filter((e) => e.merchantId === merchantId),
    customers: db.data.customers.filter((c) => c.merchantId === merchantId),
  });
});

// Unknown API routes return JSON 404 (never HTML fallback).
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Error boundary for malformed JSON or unhandled errors (no stack leaks).
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }
  return res.status(500).json({ error: 'Internal server error.' });
});

// ---------- Frontend Hosting (Vite dev middleware vs production dist/) ----------
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TOJJAR server running on http://localhost:${PORT}`);
  });
}

startServer();
