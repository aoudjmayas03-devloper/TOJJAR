import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { D1Repository } from './repository';

export interface Env { DB: D1Database; ASSETS: Fetcher; APP_ORIGIN?: string; GEMINI_API_KEY?: string; }
type Variables = { repository: D1Repository };
const app = new Hono<{ Bindings: Env; Variables: Variables }>();

app.use('/api/*', async (c, next) => {
  const allowedOrigins = (c.env.APP_ORIGIN ?? '').split(',').map((v) => v.trim()).filter(Boolean);
  return cors({ origin: (origin) => allowedOrigins.includes(origin) ? origin : '', allowMethods: ['GET','POST','PATCH','PUT','DELETE','OPTIONS'], allowHeaders: ['Content-Type','Authorization'], maxAge: 86400 })(c, next);
});
app.use('*', secureHeaders());
app.use('/api/*', async (c, next) => { c.set('repository', new D1Repository(c.env.DB)); await next(); });
app.get('/api/health', async (c) => {
  try { await c.env.DB.prepare('SELECT 1').first(); return c.json({ ok: true, service: 'tojjar-api', runtime: 'cloudflare-workers', database: 'connected' }); }
  catch { return c.json({ ok: false, service: 'tojjar-api', runtime: 'cloudflare-workers', database: 'unavailable' }, 503); }
});
app.all('/api/*', (c) => c.json({ error: 'This API endpoint is not migrated to the Cloudflare runtime yet.' }, 501));
app.notFound((c) => c.env.ASSETS.fetch(c.req.raw));
app.onError((error, c) => { console.error('TOJJAR Worker request failed:', error.message); return c.json({ error: 'Internal server error.' }, 500); });
export default app;
