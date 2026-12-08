import { Router } from 'express';
import { id, nowIso, one, all, run } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { asyncHandler } from '../http.js';
import { reqString, optString, oneOf, ValidationError } from '../validation.js';
import { CONTENT_CATEGORIES } from '../ethiopia.js';

// Public content reading + admin management. Public reads don't require auth? Requirement
// lists admin management; reading published content can be public.
export const contentRouter = Router();

contentRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const conditions = ['published = 1'];
    const params: string[] = [];
    if (category && CONTENT_CATEGORIES.includes(category as (typeof CONTENT_CATEGORIES)[number])) { conditions.push('category = ?'); params.push(category); }
    if (q) { conditions.push('(title LIKE ? OR body LIKE ? OR title_am LIKE ? OR body_am LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
    const articles = all(`SELECT * FROM content WHERE ${conditions.join(' AND ')} ORDER BY updated_at DESC LIMIT 100`, ...params);
    res.json({ articles, categories: CONTENT_CATEGORIES });
  }),
);

contentRouter.get(
  '/:contentId',
  asyncHandler(async (req, res) => {
    const article = one('SELECT * FROM content WHERE id = ? AND published = 1', String(req.params.contentId));
    if (!article) { const e = new ValidationError('Content not found'); e.status = 404; throw e; }
    res.json({ article });
  }),
);

export const adminContentRouter = Router();
adminContentRouter.use(requireAuth, requireRole('admin'));

adminContentRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json({ articles: all('SELECT * FROM content ORDER BY updated_at DESC'), categories: CONTENT_CATEGORIES });
  }),
);

adminContentRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const title = reqString(body.title, 'title', { min: 3, max: 300 });
    const bodyText = reqString(body.body, 'body', { min: 10, max: 50_000 });
    const category = oneOf(body.category, 'category', CONTENT_CATEGORIES, true) ?? 'guide';
    const ts = nowIso();
    const contentId = id();
    run(
      `INSERT INTO content (id, title, title_am, body, body_am, category, author_id, published, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      contentId, title, optString(body.title_am ?? body.titleAm, 'title_am', 300), bodyText, optString(body.body_am ?? body.bodyAm, 'body_am', 50_000), category, req.user!.id, body.published ? 1 : 0, ts, ts,
    );
    res.status(201).json({ article: one('SELECT * FROM content WHERE id = ?', contentId) });
  }),
);

adminContentRouter.patch(
  '/:contentId',
  asyncHandler(async (req, res) => {
    const existing = one('SELECT * FROM content WHERE id = ?', String(req.params.contentId));
    if (!existing) { const e = new ValidationError('Content not found'); e.status = 404; throw e; }
    const body = req.body ?? {};
    run(
      `UPDATE content SET title=?, title_am=?, body=?, body_am=?, category=?, published=?, updated_at=? WHERE id=?`,
      body.title !== undefined ? reqString(body.title, 'title', { min: 3, max: 300 }) : (existing.title as string),
      body.title_am !== undefined || body.titleAm !== undefined ? (optString(body.title_am ?? body.titleAm, 'title_am', 300) ?? null) : ((existing.title_am as string | null) ?? null),
      body.body !== undefined ? reqString(body.body, 'body', { min: 10, max: 50_000 }) : (existing.body as string),
      body.body_am !== undefined || body.bodyAm !== undefined ? (optString(body.body_am ?? body.bodyAm, 'body_am', 50_000) ?? null) : ((existing.body_am as string | null) ?? null),
      body.category !== undefined ? oneOf(body.category, 'category', CONTENT_CATEGORIES) : (existing.category as string),
      body.published !== undefined ? (body.published ? 1 : 0) : (existing.published as number),
      nowIso(),
      String(req.params.contentId),
    );
    res.json({ article: one('SELECT * FROM content WHERE id = ?', String(req.params.contentId)) });
  }),
);

adminContentRouter.delete(
  '/:contentId',
  asyncHandler(async (req, res) => {
    run('DELETE FROM content WHERE id = ?', String(req.params.contentId));
    res.json({ ok: true });
  }),
);
