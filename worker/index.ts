import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { z } from 'zod';
import { D1Repository } from './repository';

export interface Env { DB: D1Database; ASSETS: Fetcher; APP_ORIGIN?: string; GEMINI_API_KEY?: string; }
type Variables = { repository: D1Repository };
const app = new Hono<{ Bindings: Env; Variables: Variables }>();

const plans = [
  { id: 'free', name: 'Free', monthlyPriceDzd: 0, maxProducts: 20, maxOrdersPerMonth: 40, maxAiDraftsPerMonth: 15, maxTeamMembers: 1, active: true },
  { id: 'starter', name: 'Starter', monthlyPriceDzd: 1000, maxProducts: 100, maxOrdersPerMonth: 200, maxAiDraftsPerMonth: 80, maxTeamMembers: 1, active: true },
  { id: 'pro', name: 'Pro', monthlyPriceDzd: 2000, maxProducts: 500, maxOrdersPerMonth: 1000, maxAiDraftsPerMonth: 350, maxTeamMembers: 2, active: true },
  { id: 'business', name: 'Business', monthlyPriceDzd: 3500, maxProducts: null, maxOrdersPerMonth: null, maxAiDraftsPerMonth: 1200, maxTeamMembers: 6, active: true },
] as const;

app.use('/api/*', async (c, next) => {
  const allowedOrigins = (c.env.APP_ORIGIN ?? '').split(',').map((v) => v.trim()).filter(Boolean);
  return cors({ origin: (origin) => allowedOrigins.includes(origin) ? origin : '', allowMethods: ['GET','POST','PATCH','PUT','DELETE','OPTIONS'], allowHeaders: ['Content-Type','Authorization'], maxAge: 86400 })(c, next);
});
app.use('*', secureHeaders());
app.use('/api/*', async (c, next) => { c.set('repository', new D1Repository(c.env.DB)); await next(); });

async function checkRateLimit(c: { req: { header(name: string): string | undefined }; get(key: 'repository'): D1Repository }, bucket: string, limit: number, windowMs: number): Promise<boolean> {
  const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
  const clientKey = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  return c.get('repository').consumeRateLimit(bucket, clientKey, windowStart, limit);
}

app.get('/api/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1').first();
    return c.json({ ok: true, service: 'tojjar-api', runtime: 'cloudflare-workers', database: 'connected' });
  } catch {
    return c.json({ ok: false, service: 'tojjar-api', runtime: 'cloudflare-workers', database: 'unavailable' }, 503);
  }
});

app.get('/api/public/plans', (c) => c.json({
  indicativeNotice: 'Experimental pilot pricing — configurable and subject to change prior to commercial launch.',
  plans,
}));

const profitEstimateSchema = z.object({
  deliveredOrders: z.number().min(0).max(100_000),
  returnedOrders: z.number().min(0).max(100_000).optional().default(0),
  averageBasketDzd: z.number().min(0).max(10_000_000),
  unitPurchaseCostDzd: z.number().min(0).max(10_000_000).nullable(),
  adsCostDzd: z.number().min(0).max(50_000_000).nullable(),
  packagingPerOrderDzd: z.number().min(0).max(100_000).nullable(),
  sellerShippingPerOrderDzd: z.number().min(0).max(100_000).nullable(),
  otherExpensesDzd: z.number().min(0).max(50_000_000).optional().default(0),
});

app.post('/api/public/profit-estimate', async (c) => {
  if (!(await checkRateLimit(c, 'profit-estimate', 60, 60_000))) {
    return c.json({ error: 'Too many requests. Please wait a moment and try again.' }, 429);
  }
  let body: unknown;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Malformed JSON request body.' }, 400); }
  const parsed = profitEstimateSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Invalid calculator inputs.' }, 400);

  const input = parsed.data;
  const deliveredOrders = Math.max(0, Math.round(input.deliveredOrders));
  const returnedOrders = Math.max(0, Math.round(input.returnedOrders));
  const averageBasketDzd = Math.max(0, Math.round(input.averageBasketDzd));
  const effectiveDeliveredRevenueDzd = deliveredOrders * averageBasketDzd;
  const returnedValueDzd = returnedOrders * averageBasketDzd;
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
  const knownCostsDzd = productCostsDzd + adsCostDzd + packagingCostDzd + sellerShippingCostDzd + otherExpensesDzd;
  const estimatedNetProfitDzd = effectiveDeliveredRevenueDzd - knownCostsDzd;
  const marginPercent = effectiveDeliveredRevenueDzd > 0
    ? Math.round((estimatedNetProfitDzd / effectiveDeliveredRevenueDzd) * 1000) / 10
    : null;

  return c.json({
    grossCollectibleDzd, effectiveDeliveredRevenueDzd, returnedValueDzd, knownCostsDzd,
    productCostsDzd, adsCostDzd, packagingCostDzd, sellerShippingCostDzd, otherExpensesDzd,
    estimatedNetProfitDzd, marginPercent, incompleteData: missingFields.length > 0, missingFields,
  });
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(120),
  subject: z.string().trim().min(2).max(120),
  message: z.string().trim().min(10).max(1500),
});

app.post('/api/public/contact', async (c) => {
  if (!(await checkRateLimit(c, 'contact', 10, 60_000))) {
    return c.json({ error: 'Too many requests. Please wait a moment and try again.' }, 429);
  }
  let body: unknown;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Malformed JSON request body.' }, 400); }
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'Please complete all required fields.' }, 400);
  const contact = { id: `cnt-${crypto.randomUUID()}`, ...parsed.data, createdAt: new Date().toISOString() };
  await c.get('repository').put('contacts', contact);
  return c.json({ ok: true }, 201);
});

app.all('/api/*', (c) => c.json({ error: 'This API endpoint is not migrated to the Cloudflare runtime yet.' }, 501));
app.notFound((c) => c.env.ASSETS.fetch(c.req.raw));
app.onError((error, c) => {
  console.error('TOJJAR Worker request failed:', error.message);
  return c.json({ error: 'Internal server error.' }, 500);
});
export default app;
