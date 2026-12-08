import { Router } from 'express';
import { all } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';

export const searchRouter = Router();
searchRouter.use(requireAuth);

searchRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2) { res.json({ results: [] }); return; }
    const like = `%${q}%`;
    const userId = req.user!.id;

    const farms = all('SELECT id, name FROM farms WHERE user_id = ? AND name LIKE ? LIMIT 5', userId, like).map((r) => ({
      type: 'farm', id: (r as { id: string }).id, title: (r as { name: string }).name, link: `/farms/${(r as { id: string }).id}`,
    }));
    const crops = all(
      `SELECT c.id, c.crop_type, c.farm_id FROM crops c JOIN farms f ON f.id = c.farm_id WHERE f.user_id = ? AND c.crop_type LIKE ? LIMIT 5`,
      userId, like,
    ).map((r) => ({ type: 'crop', id: (r as { id: string }).id, title: (r as { crop_type: string }).crop_type, link: `/farms/${(r as { farm_id: string }).farm_id}` }));
    const listings = all(
      `SELECT id, title FROM marketplace_listings WHERE status='active' AND (title LIKE ? OR description LIKE ?) LIMIT 5`, like, like,
    ).map((r) => ({ type: 'marketplace', id: (r as { id: string }).id, title: (r as { title: string }).title, link: `/marketplace/${(r as { id: string }).id}` }));
    const conversations = all('SELECT id, title FROM conversations WHERE user_id = ? AND title LIKE ? LIMIT 5', userId, like).map((r) => ({
      type: 'conversation', id: (r as { id: string }).id, title: (r as { title: string }).title, link: `/assistant?c=${(r as { id: string }).id}`,
    }));
    const content = all('SELECT id, title FROM content WHERE published = 1 AND (title LIKE ? OR body LIKE ?) LIMIT 5', like, like).map((r) => ({
      type: 'content', id: (r as { id: string }).id, title: (r as { title: string }).title, link: `/content/${(r as { id: string }).id}`,
    }));

    res.json({ results: [...farms, ...crops, ...listings, ...conversations, ...content].slice(0, 25) });
  }),
);
