import { Router } from 'express';
import { nowIso, one, all, run, getSetting, setSetting, audit, DATA_DIR } from '../db.js';
import { requireAuth, requireRole, type Role } from '../auth.js';
import { asyncHandler } from '../http.js';
import { reqString, ValidationError } from '../validation.js';
import { aiStatus, chatCompletion, aiProvider } from '../ai.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

// ------------------------------- users ------------------------------------
adminRouter.get(
  '/users',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const role = typeof req.query.role === 'string' ? req.query.role : '';
    const conditions: string[] = [];
    const params: string[] = [];
    if (q) { conditions.push('(name LIKE ? OR email LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
    if (role) { conditions.push('role = ?'); params.push(role); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const users = all(
      `SELECT id, name, email, role, region, woreda, phone, language, active, created_at, updated_at FROM users ${where} ORDER BY created_at DESC LIMIT 300`,
      ...params,
    );
    res.json({ users });
  }),
);

adminRouter.patch(
  '/users/:userId',
  asyncHandler(async (req, res) => {
    const userId = String(req.params.userId);
    const existing = one('SELECT * FROM users WHERE id = ?', userId) as { id: string; role: Role; active: number } | undefined;
    if (!existing) { const e = new ValidationError('User not found'); e.status = 404; throw e; }
    const body = req.body ?? {};
    const me = req.user!;

    const role: Role = body.role !== undefined ? (body.role as Role) : existing.role;
    if (!['farmer', 'professional', 'business', 'admin'].includes(role)) throw new ValidationError('Invalid role');
    const active = body.active !== undefined ? (body.active ? 1 : 0) : existing.active;

    // Prevent removing the last admin or locking yourself out accidentally
    if (existing.role === 'admin' && existing.id === me.id && (role !== 'admin' || active === 0)) {
      const admins = (one("SELECT COUNT(*) AS c FROM users WHERE role='admin' AND active=1") as { c: number }).c;
      if (admins <= 1) throw new ValidationError('Cannot remove or deactivate the last active admin.');
    }

    run(
      `UPDATE users SET
        name = COALESCE(?, name),
        role = ?, active = ?,
        region = COALESCE(?, region),
        updated_at = ?
       WHERE id = ?`,
      typeof body.name === 'string' && body.name.trim() ? body.name.trim() : null,
      role,
      active,
      typeof body.region === 'string' && body.region.trim() ? body.region.trim() : null,
      nowIso(),
      userId,
    );
    audit(me.id, 'admin_update_user', 'user', userId, JSON.stringify({ role, active }));
    res.json({ user: one('SELECT id, name, email, role, region, woreda, phone, language, active, created_at, updated_at FROM users WHERE id = ?', userId) });
  }),
);

adminRouter.delete(
  '/users/:userId',
  asyncHandler(async (req, res) => {
    const userId = String(req.params.userId);
    if (userId === req.user!.id) throw new ValidationError('You cannot delete your own admin account.');
    const existing = one('SELECT role FROM users WHERE id = ?', userId) as { role: Role } | undefined;
    if (!existing) { const e = new ValidationError('User not found'); e.status = 404; throw e; }
    if (existing.role === 'admin') {
      const admins = (one("SELECT COUNT(*) AS c FROM users WHERE role='admin' AND active=1") as { c: number }).c;
      if (admins <= 1) throw new ValidationError('Cannot delete the last active admin.');
    }
    run('DELETE FROM users WHERE id = ?', userId);
    audit(req.user!.id, 'admin_delete_user', 'user', userId);
    res.json({ ok: true });
  }),
);

// ------------------------------- farmers -----------------------------------
adminRouter.get(
  '/farmers',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const params: string[] = [];
    let where = `WHERE u.role IN ('farmer','professional','business')`;
    if (q) { where += ' AND (u.name LIKE ? OR u.email LIKE ? OR u.region LIKE ?)'; params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    const farmers = all(
      `SELECT u.id, u.name, u.email, u.role, u.region, u.woreda, u.phone, u.active, u.created_at,
        (SELECT COUNT(*) FROM farms f WHERE f.user_id = u.id) AS farm_count,
        (SELECT COALESCE(SUM(land_size_hectares),0) FROM farms f WHERE f.user_id = u.id) AS total_hectares,
        (SELECT COUNT(*) FROM crops c JOIN farms f ON f.id = c.farm_id WHERE f.user_id = u.id) AS crop_count
       FROM users u ${where} ORDER BY u.created_at DESC LIMIT 300`,
      ...params,
    );
    res.json({ farmers });
  }),
);

adminRouter.get(
  '/farmers/:userId',
  asyncHandler(async (req, res) => {
    const user = one('SELECT id, name, email, role, region, woreda, phone, active, created_at FROM users WHERE id = ?', String(req.params.userId));
    if (!user) { const e = new ValidationError('Farmer not found'); e.status = 404; throw e; }
    const farms = all('SELECT * FROM farms WHERE user_id = ?', String(req.params.userId));
    const activities = all(
      `SELECT a.* FROM farm_activities a JOIN farms f ON f.id = a.farm_id WHERE f.user_id = ? ORDER BY a.activity_date DESC LIMIT 50`,
      String(req.params.userId),
    );
    res.json({ user, farms, activities });
  }),
);

// ---------------------------- marketplace -----------------------------------
adminRouter.get(
  '/marketplace',
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const conditions: string[] = [];
    const params: string[] = [];
    if (status) { conditions.push('m.status = ?'); params.push(status); }
    if (q) { conditions.push('(m.title LIKE ? OR m.description LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const listings = all(
      `SELECT m.*, u.name AS seller_name, u.email AS seller_email FROM marketplace_listings m JOIN users u ON u.id = m.user_id ${where} ORDER BY m.created_at DESC LIMIT 300`,
      ...params,
    );
    res.json({ listings });
  }),
);

adminRouter.patch(
  '/marketplace/:listingId',
  asyncHandler(async (req, res) => {
    const listing = one('SELECT id FROM marketplace_listings WHERE id = ?', String(req.params.listingId));
    if (!listing) { const e = new ValidationError('Listing not found'); e.status = 404; throw e; }
    const status = reqString((req.body ?? {}).status, 'status');
    if (!['active', 'sold', 'withdrawn', 'removed'].includes(status)) throw new ValidationError('Invalid status');
    run('UPDATE marketplace_listings SET status = ?, updated_at = ? WHERE id = ?', status, nowIso(), String(req.params.listingId));
    audit(req.user!.id, 'admin_update_listing', 'marketplace_listing', String(req.params.listingId), status);
    res.json({ ok: true });
  }),
);

// ------------------------------- analytics ----------------------------------
adminRouter.get(
  '/analytics',
  asyncHandler(async (_req, res) => {
    const count = (sql: string) => (one(sql) as { c: number }).c;
    const byRole = all('SELECT role, COUNT(*) AS count FROM users GROUP BY role');
    const listingsByCategory = all('SELECT category, COUNT(*) AS count FROM marketplace_listings GROUP BY category ORDER BY count DESC');
    const listingsByStatus = all('SELECT status, COUNT(*) AS count FROM marketplace_listings GROUP BY status');
    const cropsByType = all(
      `SELECT crop_type AS name, COUNT(*) AS count FROM crops GROUP BY crop_type ORDER BY count DESC LIMIT 12`,
    );
    const farmsByRegion = all('SELECT region, COUNT(*) AS count FROM farms GROUP BY region ORDER BY count DESC');
    const diagnosisByStatus = all('SELECT status, COUNT(*) AS count FROM diagnoses GROUP BY status');
    const registrationsOverTime = all(
      `SELECT substr(created_at,1,7) AS month, COUNT(*) AS count FROM users GROUP BY month ORDER BY month ASC LIMIT 24`,
    );

    res.json({
      totals: {
        users: count('SELECT COUNT(*) AS c FROM users'),
        activeUsers: count('SELECT COUNT(*) AS c FROM users WHERE active = 1'),
        farmers: count("SELECT COUNT(*) AS c FROM users WHERE role = 'farmer'"),
        professionals: count("SELECT COUNT(*) AS c FROM users WHERE role = 'professional'"),
        businesses: count("SELECT COUNT(*) AS c FROM users WHERE role = 'business'"),
        admins: count("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'"),
        farms: count('SELECT COUNT(*) AS c FROM farms'),
        totalHectares: (one('SELECT COALESCE(SUM(land_size_hectares),0) AS s FROM farms') as { s: number }).s,
        crops: count('SELECT COUNT(*) AS c FROM crops'),
        activities: count('SELECT COUNT(*) AS c FROM farm_activities'),
        conversations: count('SELECT COUNT(*) AS c FROM conversations'),
        messages: count('SELECT COUNT(*) AS c FROM messages'),
        diagnoses: count('SELECT COUNT(*) AS c FROM diagnoses'),
        listings: count('SELECT COUNT(*) AS c FROM marketplace_listings'),
        activeListings: count("SELECT COUNT(*) AS c FROM marketplace_listings WHERE status = 'active'"),
        inquiries: count('SELECT COUNT(*) AS c FROM marketplace_inquiries'),
        marketPrices: count('SELECT COUNT(*) AS c FROM market_prices'),
        verifiedPrices: count("SELECT COUNT(*) AS c FROM market_prices WHERE verification_status = 'verified'"),
        notifications: count('SELECT COUNT(*) AS c FROM notifications'),
        content: count('SELECT COUNT(*) AS c FROM content'),
      },
      byRole,
      listingsByCategory,
      listingsByStatus,
      cropsByType,
      farmsByRegion,
      diagnosisByStatus,
      registrationsOverTime,
    });
  }),
);

// -------------------------------- reports ------------------------------------
function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
}

adminRouter.get(
  '/reports/:reportType',
  asyncHandler(async (req, res) => {
    const type = String(req.params.reportType);
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    let rows: Record<string, unknown>[] = [];
    let title = type;

    switch (type) {
      case 'users':
        title = 'User report';
        rows = all(`SELECT id, name, email, role, region, woreda, active, created_at FROM users ORDER BY created_at DESC`);
        break;
      case 'farms':
        title = 'Farm report';
        rows = all(`SELECT f.*, u.name AS owner, u.email AS owner_email FROM farms f JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC`);
        break;
      case 'crops':
        title = 'Crop report';
        rows = all(`SELECT c.*, f.name AS farm_name FROM crops c JOIN farms f ON f.id = c.farm_id ORDER BY c.created_at DESC`);
        break;
      case 'activities':
        title = 'Farm activity report';
        rows = all(`SELECT a.*, f.name AS farm_name FROM farm_activities a JOIN farms f ON f.id = a.farm_id ORDER BY a.activity_date DESC`);
        break;
      case 'marketplace':
        title = 'Marketplace report';
        rows = all(`SELECT m.*, u.name AS seller_name FROM marketplace_listings m JOIN users u ON u.id = m.user_id ORDER BY m.created_at DESC`);
        break;
      case 'market-prices':
        title = 'Market price report';
        rows = all(`SELECT * FROM market_prices ORDER BY price_date DESC`);
        break;
      case 'diagnoses':
        title = 'Crop diagnosis report';
        rows = all(`SELECT id, user_id, crop_type, status, created_at FROM diagnoses ORDER BY created_at DESC`);
        break;
      case 'notifications':
        title = 'Notification report';
        rows = all(`SELECT * FROM notifications ORDER BY created_at DESC LIMIT 1000`);
        break;
      default:
        { const e = new ValidationError('Unknown report type'); e.status = 404; throw e; }
    }

    audit(req.user!.id, 'admin_report', type, undefined, format);
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="agrimind-${type}-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.send(toCsv(rows));
      return;
    }
    res.json({ title, generatedAt: new Date().toISOString(), count: rows.length, rows });
  }),
);

// ------------------------------ settings ------------------------------------
const SETTING_KEYS = [
  'app_name', 'app_tagline', 'support_email', 'default_region', 'default_language',
  'ai_model', 'ai_vision_model', 'ai_temperature', 'ai_max_tokens', 'ai_system_note',
  'marketplace_enabled', 'registration_open', 'maintenance_notice',
] as const;

adminRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const values: Record<string, string> = {};
    for (const key of SETTING_KEYS) values[key] = getSetting(key, '');
    res.json({
      settings: values,
      ai: { ...aiStatus(), apiKeyConfigured: aiStatus().configured, apiKeySource: process.env.GEMINI_API_KEY ? 'GEMINI_API_KEY' : process.env.GOOGLE_API_KEY ? 'GOOGLE_API_KEY' : process.env.OPENROUTER_API_KEY ? 'OPENROUTER_API_KEY' : null },
      // Never return secrets.
      env: {
        databasePathConfigured: Boolean(process.env.DATABASE_PATH),
        dataDir: DATA_DIR,
      },
    });
  }),
);

adminRouter.patch(
  '/settings',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    for (const key of SETTING_KEYS) {
      if (body[key] === undefined) continue;
      const value = String(body[key] ?? '').slice(0, 4000);
      // Never store secrets in system_settings.
      if (/api[_-]?key|secret|token|password/i.test(key)) continue;
      setSetting(key, value);
    }
    audit(req.user!.id, 'admin_update_settings');
    res.json({ ok: true });
  }),
);

adminRouter.post(
  '/ai/test',
  asyncHandler(async (_req, res) => {
    try {
      const reply = await chatCompletion([{ role: 'user', content: 'Reply with the single word OK.' }], { maxTokens: 500, temperature: 0 });
      const status = aiStatus();
      res.json({ ok: true, provider: aiProvider(), model: status.model, replySnippet: reply.slice(0, 120) });
    } catch (e) {
      res.status(200).json({ ok: false, provider: aiProvider(), error: (e as Error).message });
    }
  }),
);

// ------------------------------ AI config ------------------------------------
adminRouter.get(
  '/ai',
  asyncHandler(async (_req, res) => {
    const status = aiStatus();
    res.json({
      ...status,
      apiKeyConfigured: status.configured,
      // Names of env vars only; never values.
      acceptedKeyEnvVars: ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENROUTER_API_KEY'],
      providerEnvVar: 'AI_PROVIDER (openrouter|gemini)',
      modelEnvVars: ['GEMINI_MODEL', 'OPENROUTER_MODEL', 'OPENROUTER_VISION_MODEL', 'GEMINI_VISION_MODEL'],
      suggestedModels: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'google/gemini-3.5-flash-lite', 'google/gemini-3.5-flash', 'openai/gpt-4o-mini'],
      adminOverrides: {
        ai_model: getSetting('ai_model', ''),
        ai_vision_model: getSetting('ai_vision_model', ''),
        ai_temperature: getSetting('ai_temperature', ''),
        ai_max_tokens: getSetting('ai_max_tokens', ''),
      },
    });
  }),
);

