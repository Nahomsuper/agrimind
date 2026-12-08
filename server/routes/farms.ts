import { Router } from 'express';
import { id, nowIso, one, all, run, audit } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { optNumber, optString, optDate, reqString, reqDate, oneOf, ValidationError } from '../validation.js';
import { REGION_NAMES } from '../ethiopia.js';

export const farmsRouter = Router();
farmsRouter.use(requireAuth);

const CROP_STATUSES = ['planned', 'planted', 'growing', 'flowering', 'fruiting', 'harvested', 'failed', 'removed'] as const;
const HEALTH = ['healthy', 'monitoring', 'stressed', 'diseased', 'pests', 'nutrient_deficiency', 'water_stress', 'unknown'] as const;
const HARVEST_STATUS = ['planned', 'in_progress', 'completed', 'missed', 'cancelled'] as const;
const ACTIVITY_TYPES = [
  'planting', 'sowing', 'weeding', 'fertilizer', 'irrigation', 'pest_control', 'disease_control', 'pruning',
  'harvest', 'land_preparation', 'soil_test', 'scouting', 'transplanting', 'mulching', 'other',
] as const;

function ownsFarm(userId: string, farmId: string): boolean {
  return Boolean(one('SELECT id FROM farms WHERE id = ? AND user_id = ?', farmId, userId));
}

function farm404(): never {
  const err = new ValidationError('Farm not found');
  err.status = 404;
  throw err;
}

// ------------------------------- farms ------------------------------------
farmsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const farms = all(
      `SELECT f.*,
        (SELECT COUNT(*) FROM crops c WHERE c.farm_id = f.id AND c.status NOT IN ('harvested','removed','failed')) AS active_crops,
        (SELECT COUNT(*) FROM crops c WHERE c.farm_id = f.id) AS total_crops
       FROM farms f WHERE f.user_id = ? ORDER BY f.created_at DESC`,
      userId,
    );
    res.json({ farms });
  }),
);

farmsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const name = reqString(body.name, 'name', { min: 2, max: 160 });
    const region = reqString(body.region, 'region');
    if (!REGION_NAMES.includes(region)) throw new ValidationError('Choose a valid Ethiopian region', { region: 'invalid' });
    const landSize = optNumber(body.land_size_hectares ?? body.landSizeHectares, 'land_size_hectares', { min: 0.01, max: 1_000_000 });
    if (landSize === null) throw new ValidationError('land size is required', { land_size_hectares: 'required' });
    const ts = nowIso();
    const farmId = id();
    run(
      `INSERT INTO farms (id, user_id, name, region, zone, woreda, kebele, village, latitude, longitude, altitude_m, land_size_hectares, ownership, description, soil_type, soil_ph, soil_organic_matter, soil_notes, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      farmId,
      req.user!.id,
      name,
      region,
      optString(body.zone, 'zone', 120),
      optString(body.woreda, 'woreda', 120),
      optString(body.kebele, 'kebele', 120),
      optString(body.village, 'village', 120),
      optNumber(body.latitude, 'latitude', { min: -90, max: 90 }),
      optNumber(body.longitude, 'longitude', { min: -180, max: 180 }),
      optNumber(body.altitude_m ?? body.altitude, 'altitude_m', { min: -500, max: 6000 }),
      landSize,
      optString(body.ownership, 'ownership', 60),
      optString(body.description, 'description', 2000),
      optString(body.soil_type, 'soil_type', 80),
      optNumber(body.soil_ph, 'soil_ph', { min: 0, max: 14 }),
      optNumber(body.soil_organic_matter, 'soil_organic_matter', { min: 0, max: 100 }),
      optString(body.soil_notes, 'soil_notes', 2000),
      ts,
      ts,
    );
    audit(req.user!.id, 'create', 'farm', farmId);
    res.status(201).json({ farm: one('SELECT * FROM farms WHERE id = ?', farmId) });
  }),
);

farmsRouter.get(
  '/:farmId',
  asyncHandler(async (req, res) => {
    const farm = one('SELECT * FROM farms WHERE id = ? AND user_id = ?', String(req.params.farmId), req.user!.id);
    if (!farm) farm404();
    const crops = all('SELECT * FROM crops WHERE farm_id = ? ORDER BY created_at DESC', String(req.params.farmId));
    const activities = all(
      'SELECT * FROM farm_activities WHERE farm_id = ? ORDER BY activity_date DESC, created_at DESC LIMIT 100',
      String(req.params.farmId),
    );
    const irrigation = all('SELECT * FROM irrigation_records WHERE farm_id = ? ORDER BY irrigation_date DESC LIMIT 50', String(req.params.farmId));
    const fertilizer = all('SELECT * FROM fertilizer_records WHERE farm_id = ? ORDER BY applied_date DESC LIMIT 50', String(req.params.farmId));
    const harvest = all('SELECT * FROM harvest_schedules WHERE farm_id = ? ORDER BY scheduled_date ASC', String(req.params.farmId));
    res.json({ farm, crops, activities, irrigation, fertilizer, harvest });
  }),
);

farmsRouter.patch(
  '/:farmId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId);
    const existing = one('SELECT * FROM farms WHERE id = ? AND user_id = ?', farmId, req.user!.id);
    if (!existing) farm404();
    const body = req.body ?? {};
    const name = body.name !== undefined ? reqString(body.name, 'name', { min: 2, max: 160 }) : (existing.name as string);
    const region = body.region !== undefined ? reqString(body.region, 'region') : (existing.region as string);
    if (body.region !== undefined && !REGION_NAMES.includes(region)) throw new ValidationError('Choose a valid Ethiopian region', { region: 'invalid' });
    const pick = <T>(key: string, current: T, parse: (v: unknown, f: string) => T | null): T | null =>
      body[key] !== undefined ? parse(body[key], key) : current;

    run(
      `UPDATE farms SET name=?, region=?, zone=?, woreda=?, kebele=?, village=?, latitude=?, longitude=?, altitude_m=?,
        land_size_hectares=?, ownership=?, description=?, soil_type=?, soil_ph=?, soil_organic_matter=?, soil_notes=?, updated_at=? WHERE id=?`,
      name,
      region,
      pick('zone', (existing.zone as string | null) ?? null, (v, f) => optString(v, f, 120)),
      pick('woreda', (existing.woreda as string | null) ?? null, (v, f) => optString(v, f, 120)),
      pick('kebele', (existing.kebele as string | null) ?? null, (v, f) => optString(v, f, 120)),
      pick('village', (existing.village as string | null) ?? null, (v, f) => optString(v, f, 120)),
      pick('latitude', (existing.latitude as number | null) ?? null, (v, f) => optNumber(v, f, { min: -90, max: 90 })),
      pick('longitude', (existing.longitude as number | null) ?? null, (v, f) => optNumber(v, f, { min: -180, max: 180 })),
      pick('altitude_m', (existing.altitude_m as number | null) ?? null, (v, f) => optNumber(v, f, { min: -500, max: 6000 })),
      body.land_size_hectares !== undefined
        ? (optNumber(body.land_size_hectares, 'land_size_hectares', { min: 0.01 }) ?? (existing.land_size_hectares as number))
        : (existing.land_size_hectares as number),
      pick('ownership', (existing.ownership as string | null) ?? null, (v, f) => optString(v, f, 60)),
      pick('description', (existing.description as string | null) ?? null, (v, f) => optString(v, f, 2000)),
      pick('soil_type', (existing.soil_type as string | null) ?? null, (v, f) => optString(v, f, 80)),
      pick('soil_ph', (existing.soil_ph as number | null) ?? null, (v, f) => optNumber(v, f, { min: 0, max: 14 })),
      pick('soil_organic_matter', (existing.soil_organic_matter as number | null) ?? null, (v, f) => optNumber(v, f, { min: 0, max: 100 })),
      pick('soil_notes', (existing.soil_notes as string | null) ?? null, (v, f) => optString(v, f, 2000)),
      nowIso(),
      farmId,
    );
    audit(req.user!.id, 'update', 'farm', farmId);
    res.json({ farm: one('SELECT * FROM farms WHERE id = ?', farmId) });
  }),
);

farmsRouter.delete(
  '/:farmId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    run('DELETE FROM farms WHERE id = ?', farmId);
    audit(req.user!.id, 'delete', 'farm', farmId);
    res.json({ ok: true });
  }),
);

// ------------------------------- crops ------------------------------------
farmsRouter.post(
  '/:farmId/crops',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    const body = req.body ?? {};
    const cropType = reqString(body.crop_type ?? body.cropType, 'crop_type', { min: 1, max: 120 });
    // Free-form crop names allowed; suggestions provided by client. Known list check only if strict.
    const ts = nowIso();
    const cropId = id();
    const plantingDate = optDate(body.planting_date ?? body.plantingDate, 'planting_date');
    let expectedHarvest = optDate(body.expected_harvest_date ?? body.expectedHarvestDate, 'expected_harvest_date');
    if (!expectedHarvest && plantingDate) expectedHarvest = null;
    run(
      `INSERT INTO crops (id, farm_id, crop_type, variety, area_hectares, planting_date, expected_harvest_date, season, status, health, health_notes, notes, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      cropId,
      farmId,
      cropType,
      optString(body.variety, 'variety', 120),
      optNumber(body.area_hectares ?? body.areaHectares, 'area_hectares', { min: 0, max: 1_000_000 }),
      plantingDate,
      expectedHarvest,
      optString(body.season, 'season', 40),
      oneOf(body.status, 'status', CROP_STATUSES, true) ?? 'growing',
      oneOf(body.health, 'health', HEALTH, true) ?? 'unknown',
      optString(body.health_notes ?? body.healthNotes, 'health_notes', 2000),
      optString(body.notes, 'notes', 2000),
      ts,
      ts,
    );
    audit(req.user!.id, 'create', 'crop', cropId);
    res.status(201).json({ crop: one('SELECT * FROM crops WHERE id = ?', cropId) });
  }),
);

farmsRouter.patch(
  '/:farmId/crops/:cropId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId); const cropId = String(req.params.cropId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    const existing = one('SELECT * FROM crops WHERE id = ? AND farm_id = ?', cropId, farmId);
    if (!existing) {
      const err = new ValidationError('Crop not found');
      err.status = 404;
      throw err;
    }
    const body = req.body ?? {};
    run(
      `UPDATE crops SET crop_type=?, variety=?, area_hectares=?, planting_date=?, expected_harvest_date=?, season=?, status=?, health=?, health_notes=?, notes=?, updated_at=? WHERE id=?`,
      body.crop_type !== undefined || body.cropType !== undefined
        ? reqString(body.crop_type ?? body.cropType, 'crop_type', { max: 120 })
        : (existing.crop_type as string),
      body.variety !== undefined ? (optString(body.variety, 'variety', 120) ?? null) : ((existing.variety as string | null) ?? null),
      body.area_hectares !== undefined
        ? (optNumber(body.area_hectares, 'area_hectares', { min: 0 }) ?? null)
        : ((existing.area_hectares as number | null) ?? null),
      body.planting_date !== undefined || body.plantingDate !== undefined
        ? (optDate(body.planting_date ?? body.plantingDate, 'planting_date') ?? null)
        : ((existing.planting_date as string | null) ?? null),
      body.expected_harvest_date !== undefined || body.expectedHarvestDate !== undefined
        ? (optDate(body.expected_harvest_date ?? body.expectedHarvestDate, 'expected_harvest_date') ?? null)
        : ((existing.expected_harvest_date as string | null) ?? null),
      body.season !== undefined ? (optString(body.season, 'season', 40) ?? null) : ((existing.season as string | null) ?? null),
      body.status !== undefined ? oneOf(body.status, 'status', CROP_STATUSES) : (existing.status as string),
      body.health !== undefined ? oneOf(body.health, 'health', HEALTH) : (existing.health as string),
      body.health_notes !== undefined
        ? (optString(body.health_notes, 'health_notes', 2000) ?? null)
        : ((existing.health_notes as string | null) ?? null),
      body.notes !== undefined ? (optString(body.notes, 'notes', 2000) ?? null) : ((existing.notes as string | null) ?? null),
      nowIso(),
      cropId,
    );
    audit(req.user!.id, 'update', 'crop', cropId);
    res.json({ crop: one('SELECT * FROM crops WHERE id = ?', cropId) });
  }),
);

farmsRouter.delete(
  '/:farmId/crops/:cropId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId); const cropId = String(req.params.cropId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    run('DELETE FROM crops WHERE id = ? AND farm_id = ?', cropId, farmId);
    audit(req.user!.id, 'delete', 'crop', cropId);
    res.json({ ok: true });
  }),
);

// --------------------------- harvest schedules -----------------------------
farmsRouter.post(
  '/:farmId/harvest',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    const body = req.body ?? {};
    const scheduledDate = reqDate(body.scheduled_date ?? body.scheduledDate, 'scheduled_date');
    const cropId = optString(body.crop_id ?? body.cropId, 'crop_id', 60);
    if (cropId && !one('SELECT id FROM crops WHERE id = ? AND farm_id = ?', cropId, farmId)) {
      throw new ValidationError('Crop not found on this farm', { crop_id: 'invalid' });
    }
    const hid = id();
    const ts = nowIso();
    run(
      `INSERT INTO harvest_schedules (id, farm_id, crop_id, scheduled_date, quantity_estimate, unit, status, notes, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      hid,
      farmId,
      cropId,
      scheduledDate,
      optNumber(body.quantity_estimate ?? body.quantityEstimate, 'quantity_estimate', { min: 0 }),
      optString(body.unit, 'unit', 40),
      oneOf(body.status, 'status', HARVEST_STATUS, true) ?? 'planned',
      optString(body.notes, 'notes', 2000),
      ts,
      ts,
    );
    res.status(201).json({ harvest: one('SELECT * FROM harvest_schedules WHERE id = ?', hid) });
  }),
);

farmsRouter.patch(
  '/:farmId/harvest/:harvestId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId); const harvestId = String(req.params.harvestId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    const existing = one('SELECT * FROM harvest_schedules WHERE id = ? AND farm_id = ?', harvestId, farmId);
    if (!existing) throw new ValidationError('Schedule not found');
    const body = req.body ?? {};
    run(
      `UPDATE harvest_schedules SET scheduled_date=?, quantity_estimate=?, unit=?, status=?, notes=?, updated_at=? WHERE id=?`,
      body.scheduled_date !== undefined ? reqDate(body.scheduled_date, 'scheduled_date') : (existing.scheduled_date as string),
      body.quantity_estimate !== undefined
        ? (optNumber(body.quantity_estimate, 'quantity_estimate', { min: 0 }) ?? null)
        : ((existing.quantity_estimate as number | null) ?? null),
      body.unit !== undefined ? (optString(body.unit, 'unit', 40) ?? null) : ((existing.unit as string | null) ?? null),
      body.status !== undefined ? oneOf(body.status, 'status', HARVEST_STATUS) : (existing.status as string),
      body.notes !== undefined ? (optString(body.notes, 'notes', 2000) ?? null) : ((existing.notes as string | null) ?? null),
      nowIso(),
      harvestId,
    );
    res.json({ harvest: one('SELECT * FROM harvest_schedules WHERE id = ?', harvestId) });
  }),
);

farmsRouter.delete(
  '/:farmId/harvest/:harvestId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId); const harvestId = String(req.params.harvestId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    run('DELETE FROM harvest_schedules WHERE id = ? AND farm_id = ?', harvestId, farmId);
    res.json({ ok: true });
  }),
);

// ------------------------------ irrigation ---------------------------------
farmsRouter.post(
  '/:farmId/irrigation',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    const body = req.body ?? {};
    const recId = id();
    const cropId = optString(body.crop_id ?? body.cropId, 'crop_id', 60);
    run(
      `INSERT INTO irrigation_records (id, farm_id, crop_id, irrigation_date, method, amount_mm, duration_minutes, source, notes, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      recId,
      farmId,
      cropId,
      reqDate(body.irrigation_date ?? body.irrigationDate ?? new Date().toISOString().slice(0, 10), 'irrigation_date'),
      optString(body.method, 'method', 60),
      optNumber(body.amount_mm ?? body.amountMm, 'amount_mm', { min: 0, max: 500 }),
      optNumber(body.duration_minutes ?? body.durationMinutes, 'duration_minutes', { min: 0, max: 24 * 60 }),
      optString(body.source, 'source', 120),
      optString(body.notes, 'notes', 2000),
      nowIso(),
    );
    res.status(201).json({ record: one('SELECT * FROM irrigation_records WHERE id = ?', recId) });
  }),
);

farmsRouter.delete(
  '/:farmId/irrigation/:recordId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId); const recordId = String(req.params.recordId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    run('DELETE FROM irrigation_records WHERE id = ? AND farm_id = ?', recordId, farmId);
    res.json({ ok: true });
  }),
);

// ------------------------------ fertilizer ---------------------------------
farmsRouter.post(
  '/:farmId/fertilizer',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    const body = req.body ?? {};
    const recId = id();
    run(
      `INSERT INTO fertilizer_records (id, farm_id, crop_id, applied_date, fertilizer_type, quantity_kg_per_hectare, total_quantity_kg, application_method, notes, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      recId,
      farmId,
      optString(body.crop_id ?? body.cropId, 'crop_id', 60),
      reqDate(body.applied_date ?? body.appliedDate ?? new Date().toISOString().slice(0, 10), 'applied_date'),
      reqString(body.fertilizer_type ?? body.fertilizerType, 'fertilizer_type', { min: 1, max: 120 }),
      optNumber(body.quantity_kg_per_hectare ?? body.quantityKgPerHectare, 'quantity_kg_per_hectare', { min: 0, max: 100_000 }),
      optNumber(body.total_quantity_kg ?? body.totalQuantityKg, 'total_quantity_kg', { min: 0, max: 1_000_000 }),
      optString(body.application_method ?? body.applicationMethod, 'application_method', 60),
      optString(body.notes, 'notes', 2000),
      nowIso(),
    );
    res.status(201).json({ record: one('SELECT * FROM fertilizer_records WHERE id = ?', recId) });
  }),
);

farmsRouter.delete(
  '/:farmId/fertilizer/:recordId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId); const recordId = String(req.params.recordId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    run('DELETE FROM fertilizer_records WHERE id = ? AND farm_id = ?', recordId, farmId);
    res.json({ ok: true });
  }),
);

// ------------------------------- activities --------------------------------
farmsRouter.post(
  '/:farmId/activities',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    const body = req.body ?? {};
    const activityId = id();
    const type = oneOf(body.type, 'type', ACTIVITY_TYPES, true) ?? 'other';
    run(
      `INSERT INTO farm_activities (id, farm_id, crop_id, type, title, description, activity_date, created_at)
       VALUES (?,?,?,?,?,?,?,?)`,
      activityId,
      farmId,
      optString(body.crop_id ?? body.cropId, 'crop_id', 60),
      type,
      reqString(body.title, 'title', { min: 1, max: 200 }),
      optString(body.description, 'description', 2000),
      reqDate(body.activity_date ?? body.activityDate ?? new Date().toISOString().slice(0, 10), 'activity_date'),
      nowIso(),
    );
    res.status(201).json({ activity: one('SELECT * FROM farm_activities WHERE id = ?', activityId) });
  }),
);

farmsRouter.delete(
  '/:farmId/activities/:activityId',
  asyncHandler(async (req, res) => {
    const farmId = String(req.params.farmId); const activityId = String(req.params.activityId);
    if (!ownsFarm(req.user!.id, farmId)) farm404();
    run('DELETE FROM farm_activities WHERE id = ? AND farm_id = ?', activityId, farmId);
    res.json({ ok: true });
  }),
);
