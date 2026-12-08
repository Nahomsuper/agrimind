import { Router } from 'express';
import { id, nowIso, one, all, run, getSetting } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { optNumber, optString, reqString, oneOf, ValidationError } from '../validation.js';
import { MARKETPLACE_CATEGORY_KEYS, REGION_NAMES } from '../ethiopia.js';
import { notify } from '../notifications.js';

export const marketplaceRouter = Router();
marketplaceRouter.use(requireAuth);

const STATUS = ['active', 'sold', 'withdrawn', 'removed'] as const;

function notFound(message = 'Listing not found'): never {
  const err = new ValidationError(message);
  err.status = 404;
  throw err;
}

// Public-to-members browsing + search + filters
marketplaceRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const region = typeof req.query.region === 'string' ? req.query.region : '';
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const scope = req.query.scope === 'mine' ? 'mine' : 'all';
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (scope === 'mine') {
      conditions.push('m.user_id = ?');
      params.push(req.user!.id);
      if (status && STATUS.includes(status as (typeof STATUS)[number])) { conditions.push('m.status = ?'); params.push(status); }
    } else {
      conditions.push("m.status = 'active'");
    }

    if (q) { conditions.push('(m.title LIKE ? OR m.description LIKE ? OR m.location LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    if (category && MARKETPLACE_CATEGORY_KEYS.includes(category as (typeof MARKETPLACE_CATEGORY_KEYS)[number])) { conditions.push('m.category = ?'); params.push(category); }
    if (region) { conditions.push('m.region = ?'); params.push(region); }
    if (minPrice !== null && Number.isFinite(minPrice)) { conditions.push('m.price >= ?'); params.push(minPrice); }
    if (maxPrice !== null && Number.isFinite(maxPrice)) { conditions.push('m.price <= ?'); params.push(maxPrice); }

    const orderBy =
      sort === 'price_asc' ? 'm.price ASC' : sort === 'price_desc' ? 'm.price DESC' : sort === 'oldest' ? 'm.created_at ASC' : 'm.created_at DESC';

    const listings = all(
      `SELECT m.*, u.name AS seller_name FROM marketplace_listings m JOIN users u ON u.id = m.user_id
       WHERE ${conditions.join(' AND ')} ORDER BY ${orderBy} LIMIT 200`,
      ...params,
    );
    res.json({ listings, total: listings.length });
  }),
);

marketplaceRouter.get(
  '/mine',
  asyncHandler(async (req, res) => {
    const listings = all('SELECT * FROM marketplace_listings WHERE user_id = ? ORDER BY created_at DESC', req.user!.id);
    res.json({ listings });
  }),
);

marketplaceRouter.get(
  '/:listingId',
  asyncHandler(async (req, res) => {
    const listing = one(
      `SELECT m.*, u.name AS seller_name FROM marketplace_listings m JOIN users u ON u.id = m.user_id WHERE m.id = ?`,
      String(req.params.listingId),
    );
    if (!listing) notFound();
    const isOwner = (listing as { user_id: string }).user_id === req.user!.id || req.user!.role === 'admin';
    if ((listing as { status: string }).status !== 'active' && !isOwner) notFound();
    let inquiries: unknown[] = [];
    if (isOwner) {
      inquiries = all(
        `SELECT i.*, u.name AS from_name, u.email AS from_email FROM marketplace_inquiries i JOIN users u ON u.id = i.from_user_id
         WHERE i.listing_id = ? ORDER BY i.created_at DESC`,
        String(req.params.listingId),
      );
    }
    res.json({ listing, inquiries, isOwner });
  }),
);

function validateListing(body: Record<string, unknown>) {
  const title = reqString(body.title, 'title', { min: 3, max: 200 });
  const description = reqString(body.description, 'description', { min: 10, max: 5000 });
  const category = oneOf(body.category, 'category', MARKETPLACE_CATEGORY_KEYS)!;
  const price = optNumber(body.price, 'price', { min: 0, max: 1e12 });
  if (price === null) throw new ValidationError('price is required', { price: 'required' });
  const currency = optString(body.currency, 'currency', 8) ?? 'ETB';
  const unit = optString(body.unit, 'unit', 40);
  const quantity = optNumber(body.quantity, 'quantity', { min: 0, max: 1e9 });
  const region = optString(body.region, 'region', 120);
  if (region && !REGION_NAMES.includes(region)) throw new ValidationError('Choose a valid Ethiopian region', { region: 'invalid' });
  const location = optString(body.location, 'location', 200);
  const imageUrl = optString(body.image_url ?? body.imageUrl, 'image_url', 2000);
  if (imageUrl && !/^https?:\/\//.test(imageUrl) && !imageUrl.startsWith('/')) throw new ValidationError('image URL must be http(s) or a site path', { image_url: 'invalid' });
  const contactPhone = optString(body.contact_phone ?? body.contactPhone, 'contact_phone', 40);
  const contactEmail = optString(body.contact_email ?? body.contactEmail, 'contact_email', 200);
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) throw new ValidationError('Invalid contact email', { contact_email: 'invalid' });
  return { title, description, category, price, currency, unit, quantity, region, location, imageUrl, contactPhone, contactEmail };
}

marketplaceRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    if (getSetting('marketplace_enabled', 'true') === 'false') throw new ValidationError('The marketplace is currently disabled.');
    const v = validateListing(req.body ?? {});
    const listingId = id();
    const ts = nowIso();
    run(
      `INSERT INTO marketplace_listings (id, user_id, title, description, category, price, currency, unit, quantity, region, location, image_url, contact_phone, contact_email, status, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?)`,
      listingId, req.user!.id, v.title, v.description, v.category, v.price, v.currency, v.unit, v.quantity, v.region, v.location, v.imageUrl, v.contactPhone, v.contactEmail, ts, ts,
    );
    res.status(201).json({ listing: one('SELECT * FROM marketplace_listings WHERE id = ?', listingId) });
  }),
);

marketplaceRouter.patch(
  '/:listingId',
  asyncHandler(async (req, res) => {
    const listing = one('SELECT * FROM marketplace_listings WHERE id = ?', String(req.params.listingId)) as { user_id: string } | undefined;
    if (!listing) notFound();
    if (listing.user_id !== req.user!.id && req.user!.role !== 'admin') throw Object.assign(new ValidationError('Forbidden'), { status: 403 });
    const body = req.body ?? {};

    // Partial update: validate only provided fields by merging with existing
    const current = one('SELECT * FROM marketplace_listings WHERE id = ?', String(req.params.listingId))!;
    const merged = { ...current, ...body };
    const v = validateListing(merged as Record<string, unknown>);
    const newStatus = body.status !== undefined ? oneOf(body.status, 'status', STATUS) : (current.status as string);

    run(
      `UPDATE marketplace_listings SET title=?, description=?, category=?, price=?, currency=?, unit=?, quantity=?, region=?, location=?, image_url=?, contact_phone=?, contact_email=?, status=?, updated_at=? WHERE id=?`,
      v.title, v.description, v.category, v.price, v.currency, v.unit, v.quantity, v.region, v.location, v.imageUrl, v.contactPhone, v.contactEmail, newStatus, nowIso(), String(req.params.listingId),
    );
    res.json({ listing: one('SELECT * FROM marketplace_listings WHERE id = ?', String(req.params.listingId)) });
  }),
);

marketplaceRouter.delete(
  '/:listingId',
  asyncHandler(async (req, res) => {
    const listing = one('SELECT user_id FROM marketplace_listings WHERE id = ?', String(req.params.listingId)) as { user_id: string } | undefined;
    if (!listing) notFound();
    if (listing.user_id !== req.user!.id && req.user!.role !== 'admin') throw Object.assign(new ValidationError('Forbidden'), { status: 403 });
    run('DELETE FROM marketplace_listings WHERE id = ?', String(req.params.listingId));
    res.json({ ok: true });
  }),
);

/** Find potential buyers/sellers: send inquiry; notify listing owner; reply channel is contact info shared on acceptance. */
marketplaceRouter.post(
  '/:listingId/inquiries',
  asyncHandler(async (req, res) => {
    const listing = one('SELECT id, user_id, title FROM marketplace_listings WHERE id = ?', String(req.params.listingId)) as
      | { id: string; user_id: string; title: string }
      | undefined;
    if (!listing) notFound();
    if (listing.user_id === req.user!.id) throw new ValidationError('You cannot contact yourself about your own listing');
    const message = reqString((req.body ?? {}).message, 'message', { min: 5, max: 2000 });
    const inquiryId = id();
    run('INSERT INTO marketplace_inquiries (id, listing_id, from_user_id, message, created_at) VALUES (?,?,?,?,?)', inquiryId, listing.id, req.user!.id, message, nowIso());
    notify({
      userId: listing.user_id,
      type: 'marketplace',
      title: `New inquiry: ${listing.title}`,
      body: `${req.user!.name} wrote: ${message.slice(0, 300)}`,
      link: `/marketplace/${listing.id}`,
    });
    res.status(201).json({ inquiry: one('SELECT * FROM marketplace_inquiries WHERE id = ?', inquiryId) });
  }),
);
