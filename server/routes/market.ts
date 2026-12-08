import { Router } from 'express';
import { id, nowIso, all, one, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { optNumber, optString, reqString, reqDate, oneOf, ValidationError } from '../validation.js';
import { MARKET_PRICE_CROPS, REGION_NAMES } from '../ethiopia.js';

export const marketRouter = Router();
marketRouter.use(requireAuth);

const VERIFICATION = ['verified', 'manual', 'estimated', 'reported'] as const;
const UNITS = ['quintal', 'kg', 'tonne', 'crate', 'bunch', 'piece', 'litre', 'sack', 'unit'] as const;

// Overview: latest prices per crop+region + summary
marketRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const crop = typeof req.query.crop === 'string' ? req.query.crop : '';
    const region = typeof req.query.region === 'string' ? req.query.region : '';
    const verification = typeof req.query.verification === 'string' ? req.query.verification : '';
    const from = typeof req.query.from === 'string' ? req.query.from : '';
    const to = typeof req.query.to === 'string' ? req.query.to : '';
    const market = typeof req.query.market === 'string' ? req.query.market : '';

    const conditions: string[] = [];
    const params: string[] = [];
    if (crop) { conditions.push('crop = ?'); params.push(crop); }
    if (region) { conditions.push('region = ?'); params.push(region); }
    if (market) { conditions.push('market = ?'); params.push(market); }
    if (verification && VERIFICATION.includes(verification as (typeof VERIFICATION)[number])) { conditions.push('verification_status = ?'); params.push(verification); }
    if (from) { conditions.push('price_date >= ?'); params.push(from); }
    if (to) { conditions.push('price_date <= ?'); params.push(to); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const prices = all(`SELECT * FROM market_prices ${where} ORDER BY price_date DESC, created_at DESC LIMIT 300`, ...params);
    const crops = all('SELECT DISTINCT crop FROM market_prices ORDER BY crop').map((r) => (r as { crop: string }).crop);
    const regions = all('SELECT DISTINCT region FROM market_prices ORDER BY region').map((r) => (r as { region: string }).region);
    const markets = all("SELECT DISTINCT market FROM market_prices WHERE market IS NOT NULL AND market != '' ORDER BY market").map((r) => (r as { market: string }).market);
    res.json({ prices, crops, regions, markets, knownCrops: MARKET_PRICE_CROPS, knownRegions: REGION_NAMES });
  }),
);

// Price history for a crop (+ region + market + unit filters)
marketRouter.get(
  '/history',
  asyncHandler(async (req, res) => {
    const crop = reqString(req.query.crop, 'crop');
    const region = typeof req.query.region === 'string' ? req.query.region : '';
    const market = typeof req.query.market === 'string' ? req.query.market : '';
    const unit = typeof req.query.unit === 'string' ? req.query.unit : '';

    const conditions = ['crop = ? COLLATE NOCASE'];
    const params: string[] = [crop];
    if (region) { conditions.push('region = ?'); params.push(region); }
    if (market) { conditions.push('market = ?'); params.push(market); }
    if (unit) { conditions.push('unit = ?'); params.push(unit); }
    const history = all(
      `SELECT * FROM market_prices WHERE ${conditions.join(' AND ')} ORDER BY price_date ASC LIMIT 500`,
      ...params,
    );
    res.json({ history });
  }),
);

// Trends: per crop latest vs earliest in window; clearly labeled verification mix
marketRouter.get(
  '/trends',
  asyncHandler(async (req, res) => {
    const days = Math.min(365, Math.max(7, Number(req.query.days ?? 90) || 90));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const rows = all(
      `SELECT crop, region, price_per_unit, unit, price_date, verification_status FROM market_prices WHERE price_date >= ? ORDER BY price_date ASC`,
      since,
    ) as { crop: string; region: string; price_per_unit: number; unit: string; price_date: string; verification_status: string }[];

    const byCrop = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = byCrop.get(r.crop) ?? [];
      list.push(r);
      byCrop.set(r.crop, list);
    }
    const trends = [...byCrop.entries()].map(([crop, list]) => {
      const first = list[0];
      const last = list[list.length - 1];
      const changePct = first.price_per_unit > 0 ? ((last.price_per_unit - first.price_per_unit) / first.price_per_unit) * 100 : null;
      const verificationMix = [...new Set(list.map((x) => x.verification_status))];
      return {
        crop,
        unit: last.unit,
        firstPrice: first.price_per_unit,
        lastPrice: last.price_per_unit,
        firstDate: first.price_date,
        lastDate: last.price_date,
        changePct: changePct === null ? null : Math.round(changePct * 10) / 10,
        points: list.length,
        verificationMix,
      };
    });
    res.json({ trends, days, since });
  }),
);

// Regional comparison for a crop: latest price per region
marketRouter.get(
  '/regional',
  asyncHandler(async (req, res) => {
    const crop = reqString(req.query.crop, 'crop');
    const unit = typeof req.query.unit === 'string' ? req.query.unit : '';
    const params = [crop];
    let unitClause = '';
    if (unit) unitClause = 'AND unit = ?';
    const sql = `
      SELECT region, price_per_unit, unit, market, price_date, verification_status, source
      FROM market_prices
      WHERE crop = ? COLLATE NOCASE ${unitClause}
        AND price_date = (SELECT MAX(price_date) FROM market_prices p2 WHERE p2.crop = market_prices.crop COLLATE NOCASE AND p2.region = market_prices.region ${unit ? 'AND p2.unit = market_prices.unit' : ''})
      ORDER BY price_per_unit DESC LIMIT 50`;
    const rows = all(sql, ...(unit ? [crop, unit] : params)) as { price_per_unit: number }[];
    const prices = rows.map((r) => r.price_per_unit).filter((n) => Number.isFinite(n));
    const avg = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
    const regional = rows.map((r) => ({ ...r, vsAveragePct: avg ? Math.round(((r.price_per_unit - avg) / avg) * 1000) / 10 : null }));
    res.json({ crop, regional, average: avg });
  }),
);

// Product comparison: compare two crops or two regions for a crop on shared dates
marketRouter.get(
  '/compare',
  asyncHandler(async (req, res) => {
    const a = reqString(req.query.a, 'a');
    const b = reqString(req.query.b, 'b');
    const mode = req.query.mode === 'regions' ? 'regions' : 'crops';
    let result: unknown;
    if (mode === 'crops') {
      result = all(
        `SELECT crop, price_per_unit, unit, price_date, region, verification_status FROM market_prices
         WHERE crop IN (?, ?) COLLATE NOCASE ORDER BY price_date DESC LIMIT 100`,
        a,
        b,
      );
    } else {
      const crop = typeof req.query.crop === 'string' ? req.query.crop : '';
      result = all(
        `SELECT region, price_per_unit, unit, price_date, market, verification_status FROM market_prices
         WHERE region IN (?, ?) ${crop ? 'AND crop = ? COLLATE NOCASE' : ''} ORDER BY price_date DESC LIMIT 100`,
        ...(crop ? [a, b, crop] : [a, b]),
      );
    }
    res.json({ mode, a, b, rows: result });
  }),
);

// Record a price observation. verification_status starts as 'manual' or 'estimated' or 'reported';
// only admins can record 'verified'. Never silently treat user-entered data as verified market info.
marketRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const crop = reqString(body.crop, 'crop', { min: 1, max: 120 });
    const region = reqString(body.region, 'region');
    if (!REGION_NAMES.includes(region)) throw new ValidationError('Choose a valid Ethiopian region', { region: 'invalid' });
    const market = optString(body.market, 'market', 120);
    const pricePerUnit = optNumber(body.price_per_unit ?? body.pricePerUnit ?? body.price, 'price_per_unit', { min: 0, max: 1e9 });
    if (pricePerUnit === null) throw new ValidationError('price is required', { price_per_unit: 'required' });
    const unit = oneOf(body.unit, 'unit', UNITS, true) ?? 'quintal';
    const currency = optString(body.currency, 'currency', 8) ?? 'ETB';
    const priceDate = reqDate(body.price_date ?? body.priceDate ?? new Date().toISOString().slice(0, 10), 'price_date');
    const source = optString(body.source, 'source', 500);
    const notes = optString(body.notes, 'notes', 2000);
    const requestedVerification = oneOf(body.verification_status ?? body.verificationStatus, 'verification_status', VERIFICATION, true) ?? 'manual';
    const verification = requestedVerification === 'verified' && req.user!.role !== 'admin' ? 'reported' : requestedVerification;

    const priceId = id();
    run(
      `INSERT INTO market_prices (id, crop, region, market, price_per_unit, unit, currency, price_date, source, verification_status, recorded_by, notes, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      priceId, crop, region, market, pricePerUnit, unit, currency, priceDate, source, verification, req.user!.id, notes, nowIso(),
    );
    res.status(201).json({ price: one('SELECT * FROM market_prices WHERE id = ?', priceId) });
  }),
);

