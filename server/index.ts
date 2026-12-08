import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Load .env if present (no external dotenv dependency). Must run before app modules read env.
if (existsSync(resolve(process.cwd(), '.env'))) {
  try { process.loadEnvFile(resolve(process.cwd(), '.env')); } catch { /* ignore */ }
}

async function main(): Promise<void> {
  const { default: express } = await import('express');
  type Express = import('express').Express;

  const { getDb } = await import('./db.js');
  const { checkOrigin } = await import('./auth.js');
  const { errorHandler, notFoundApi } = await import('./http.js');
  const { authRouter } = await import('./routes/auth.js');
  const { farmsRouter } = await import('./routes/farms.js');
  const { assistantRouter } = await import('./routes/assistant.js');
  const { diseaseRouter } = await import('./routes/disease.js');
  const { weatherRouter } = await import('./routes/weather.js');
  const { marketplaceRouter } = await import('./routes/marketplace.js');
  const { marketRouter } = await import('./routes/market.js');
  const { notificationsRouter } = await import('./routes/notifications.js');
  const { recommendationsRouter } = await import('./routes/recommendations.js');
  const { dashboardRouter } = await import('./routes/dashboard.js');
  const { adminRouter } = await import('./routes/admin.js');
  const { contentRouter, adminContentRouter } = await import('./routes/content.js');
  const { searchRouter } = await import('./routes/search.js');
  const { prepredictRouter } = await import('./routes/prepredict.js');
  const { REGIONS, CROPS, MARKETPLACE_CATEGORIES, CONTENT_CATEGORIES, SEASONS, MARKET_PRICE_CROPS } = await import('./ethiopia.js');
  const { aiStatus } = await import('./ai.js');

  const PORT = Number(process.env.PORT ?? 3001);
  const isProd = process.env.NODE_ENV === 'production';

  const app: Express = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    next();
  });

  app.use('/api', checkOrigin);

  // ------------------------------- API -------------------------------------
  app.get('/api/health', (_req, res) => { res.json({ ok: true, time: new Date().toISOString() }); });
  app.get('/api/meta', async (_req, res) => {
    const ai = aiStatus();
    const { getSetting } = await import('./db.js');
    const defaultLanguage = getSetting('default_language', 'en');
    res.json({
      appName: getSetting('app_name', process.env.APP_NAME ?? 'Agrimind'),
      tagline: getSetting('app_tagline', 'Intelligent Agriculture for a Smarter Ethiopia'),
      supportEmail: getSetting('support_email', ''),
      defaultRegion: getSetting('default_region', ''),
      defaultLanguage: defaultLanguage === 'am' ? 'am' : 'en',
      maintenanceNotice: getSetting('maintenance_notice', ''),
      regions: REGIONS,
      crops: CROPS,
      cropNames: CROPS.map((c) => c.name),
      marketplaceCategories: MARKETPLACE_CATEGORIES,
      marketPriceCrops: MARKET_PRICE_CROPS,
      contentCategories: CONTENT_CATEGORIES,
      seasons: SEASONS,
      ai: { configured: ai.configured, provider: ai.provider, model: ai.model },
      languages: ['en', 'am'],
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/farms', farmsRouter);
  app.use('/api/assistant', assistantRouter);
  app.use('/api/disease', diseaseRouter);
  app.use('/api/weather', weatherRouter);
  app.use('/api/marketplace', marketplaceRouter);
  app.use('/api/market', marketRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/recommendations', recommendationsRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/admin/content', adminContentRouter);
  app.use('/api/content', contentRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/prepredict', prepredictRouter);
  app.use('/api', notFoundApi);

  // ------------------------------- frontend --------------------------------
  let closeVite: (() => Promise<void>) | null = null;
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
    closeVite = () => vite.close();
  } else {
    const dist = resolve(process.cwd(), 'dist');
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get('/{*splat}', (_req, res) => { res.sendFile(resolve(dist, 'index.html')); });
  }

  app.use(errorHandler);

  getDb(); // run migrations

  const server = app.listen(PORT, () => {
    const ai = aiStatus();
    console.log(`Agrimind server listening on http://localhost:${PORT} (${isProd ? 'production' : 'development'})`);
    console.log(`AI provider: ${ai.provider}${ai.configured ? ` (${ai.model})` : ' — not configured (set GEMINI_API_KEY or OPENROUTER_API_KEY)'}`);
  });

  let shuttingDown = false;
  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return; shuttingDown = true;
    console.log(`Received ${signal}; shutting down…`);
    const force = setTimeout(() => { console.log('Force exit.'); process.exit(0); }, 4000); force.unref();
    try { server.close(); server.closeIdleConnections?.(); server.closeAllConnections?.(); } catch { /* ignore */ }
    try { if (closeVite) await closeVite(); } catch { /* ignore */ }
    try { const { closeDb } = await import('./db.js'); closeDb(); } catch { /* ignore */ }
    clearTimeout(force);
    process.exit(0);
  }
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGHUP', () => void shutdown('SIGHUP'));
}

main().catch((e) => { console.error(e); process.exit(1); });
