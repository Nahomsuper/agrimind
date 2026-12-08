// MasAI Pre-Prediction Farming, merged into Agrimind under Agrimind authentication.
import { Router, type Request } from 'express';
import { id, nowIso, one, all, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { optNumber, optString, reqString, ValidationError } from '../validation.js';
import { createCropPlan, diagnosePhoto, diagnoseStandalonePhoto, matchCrop } from '../masai/ai.js';
import { buildLocalPlan } from '../masai/plan.js';
import { listCrops } from '../masai/crops.data.js';
import { today, daysBetween, buildCropView, getCropRow, getAssessments, insertAssessment, insertScan, mapAssessment, mapRecord, mapScan, applyAssessmentToCrop } from '../masai/service.js';
import { buildReportUpdates } from '../masai/report.js';
import { parseDataUrl, saveImage, readSavedPhoto } from '../masai/uploads.js';
import { notify } from '../notifications.js';

export const prepredictRouter = Router();
prepredictRouter.use(requireAuth);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ['active', 'harvested', 'failed'];

function badRequest(message: string, field?: string): ValidationError { const e = new ValidationError(message, field ? { [field]: 'invalid' } : {}); return e; }
function notFound(message: string): ValidationError { const e = new ValidationError(message); e.status = 404; return e; }

function requestLanguage(req: Request): 'en' | 'am' {
  const header = String(req.get?.('x-agrimind-language') ?? req.get?.('x-masai-language') ?? req.headers?.['x-masai-language'] ?? '').toLowerCase();
  const bodyLang = typeof req.body?.language === 'string' ? req.body.language.toLowerCase() : '';
  return header.startsWith('am') || bodyLang.startsWith('am') ? 'am' : 'en';
}

function requireDate(value: unknown, field: string, opts: { notFuture?: boolean; after?: string } = {}): string {
  const v = reqString(value, field, { max: 10 });
  if (!ISO_DATE.test(v)) throw badRequest(`${field} must be a YYYY-MM-DD date`, field);
  const d = new Date(v + 'T12:00:00'); if (Number.isNaN(d.getTime())) throw badRequest(`${field} is not a valid date`, field);
  if (opts.notFuture && daysBetween(v, today()) < 0) throw badRequest('The date cannot be in the future', field);
  if (opts.after && daysBetween(opts.after, v) < 0) throw badRequest(`${field} is before this crop was planted`, field);
  return v;
}

function readMeasurements(body: Record<string, unknown>): { waterLiters: number | null; growthCm: number | null } {
  const waterLiters = optNumber(body.waterLiters ?? body.water_liters, 'waterLiters', { min: 0, max: 100000 });
  const growthCm = optNumber(body.growthCm ?? body.growth_cm, 'growthCm', { min: 0, max: 2000 });
  return { waterLiters, growthCm };
}

function getCropRowFor(req: Request, cropId: string) { return getCropRow(cropId, req.user!.id); }

// ------------------------------ library ------------------------------------
prepredictRouter.get('/library', (_req, res) => { res.json({ crops: listCrops() }); });

// ------------------------------- scans --------------------------------------
prepredictRouter.get('/scans', asyncHandler(async (req, res) => {
  const rows = all('SELECT * FROM prepredict_scans WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 30', req.user!.id);
  res.json({ scans: rows.map(mapScan) });
}));

prepredictRouter.delete('/scans/:scanId', asyncHandler(async (req, res) => {
  const row = one('SELECT id FROM prepredict_scans WHERE id = ? AND user_id = ?', String(req.params.scanId), req.user!.id);
  if (!row) throw notFound('That scan was not found');
  run('DELETE FROM prepredict_scans WHERE id = ?', String(req.params.scanId));
  res.json({ ok: true });
}));

prepredictRouter.post('/scans/:scanId/attach', asyncHandler(async (req, res) => {
  const scanRow = one('SELECT * FROM prepredict_scans WHERE id = ? AND user_id = ?', String(req.params.scanId), req.user!.id);
  if (!scanRow) throw notFound('That scan was not found');
  if (scanRow.crop_id) throw badRequest('That scan is already attached to a crop');
  const cropId = reqString((req.body ?? {}).cropId, 'cropId');
  const cropRow = getCropRow(cropId, req.user!.id);
  const scan = mapScan(scanRow) as Record<string, unknown>;

  const assessment = {
    healthScore: scan.healthScore, damagePercent: scan.damagePercent, category: scan.category, conditionLabel: scan.conditionLabel,
    summary: scan.summary, stageNote: (scan.stageNote as string) ?? '', findings: scan.findings, actions: scan.actions, diagnosis: scan.diagnosis,
    riskLevel: (scan.healthScore as number) >= 80 ? 'low' : (scan.healthScore as number) >= 62 ? 'moderate' : (scan.healthScore as number) >= 45 ? 'high' : 'severe',
    urgency: (scan.urgency as string) ?? 'routine', expectedRecoveryDays: null,
  };

  const applied = applyAssessmentToCrop({ cropRow, assessment, photoUrl: (scan.photoUrl as string) ?? null, source: 'photo', model: (scan.model as string) ?? 'ai' });
  run('UPDATE prepredict_scans SET crop_id = ? WHERE id = ?', cropId, String(scanRow.id));
  const view = buildCropView(getCropRow(cropId, req.user!.id));
  res.json({ ...view, reportUpdates: applied.updates, scan: { ...scan, cropId } });
}));

prepredictRouter.get('/photos/:file', asyncHandler(async (req, res) => {
  const photo = readSavedPhoto(String(req.params.file));
  if (!photo) throw notFound('Photo not found');
  // Ownership check: photo referenced by one of my records/scans/assessments
  const refs = one('SELECT id FROM prepredict_scans WHERE user_id = ? AND photo_url LIKE ? LIMIT 1', req.user!.id, `%${String(req.params.file)}`);
  const recRefs = refs ?? one(
    `SELECT r.id FROM prepredict_records r JOIN prepredict_crops c ON c.id = r.crop_id WHERE c.user_id = ? AND r.photo_url LIKE ? LIMIT 1`,
    req.user!.id, `%${String(req.params.file)}`,
  );
  const assessmentRefs = recRefs ?? one(
    `SELECT a.id FROM prepredict_assessments a JOIN prepredict_crops c ON c.id = a.crop_id WHERE c.user_id = ? AND a.photo_url LIKE ? LIMIT 1`,
    req.user!.id, `%${String(req.params.file)}`,
  );
  if (!assessmentRefs && req.user!.role !== 'admin') throw notFound('Photo not found');
  res.setHeader('Content-Type', photo.mime); res.setHeader('Cache-Control', 'private, max-age=3600'); res.send(photo.data);
}));

// Standalone photo scan (no crop attached)
prepredictRouter.post('/scan', asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const image = parseDataUrl(body.image);
  if (!image) throw badRequest('Attach a photo to scan', 'image');
  const note = typeof body.note === 'string' ? body.note.slice(0, 500) : null;
  const cropHint = typeof body.cropHint === 'string' ? body.cropHint.slice(0, 60) : null;
  const photoUrl = saveImage(image);

  const { detectedCrop, assessment } = await diagnoseStandalonePhoto({ imageBase64: image.base64, mimeType: image.mimeType, note, cropHint }, requestLanguage(req));
  const scanRow = insertScan({ userId: req.user!.id, cropId: null, detectedCrop, assessment, photoUrl, model: 'ai' });
  res.status(201).json({ scan: mapScan(scanRow), detectedCrop, reportUpdates: [] });
}));

// ------------------------------- crops --------------------------------------
prepredictRouter.get('/', asyncHandler(async (req, res) => {
  const rows = all("SELECT * FROM prepredict_crops WHERE user_id = ? ORDER BY (status = 'active') DESC, planted_at DESC", req.user!.id);
  const views = rows.map((row) => buildCropView(row, { includeRecords: false }));
  res.json({ crops: views });
}));

prepredictRouter.post('/', asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const name = reqString(body.name, 'name', { min: 1, max: 60 });
  const plantedAt = requireDate(body.plantedAt ?? body.planted_at, 'plantedAt', { notFuture: true });
  // planted_at can't be more than 2 years ago (MasAI rule)
  if (daysBetween(plantedAt, today()) > 730) throw badRequest('That planting date is more than two years ago', 'plantedAt');
  const variety = optString(body.variety, 'variety', 60);
  const fieldName = optString(body.fieldName ?? body.field_name, 'fieldName', 60);
  const notes = optString(body.notes, 'notes', 600);
  const areaSqm = optNumber(body.areaSqm ?? body.area_sqm, 'areaSqm', { min: 0, max: 100000 });
  if (areaSqm !== null && areaSqm <= 0) throw badRequest('Field area must be between 0 and 100000 m²', 'areaSqm');

  const { plan, source, warning } = await createCropPlan({ name, variety, areaSqm, plantedAt, notes, region: req.user!.region ?? 'Ethiopia' }, requestLanguage(req));
  const expectedDays = Number(plan.expectedDaysToHarvest) || matchCrop(name).entry.days || 90;
  const timestamp = nowIso(); const cropId = id();
  run(
    `INSERT INTO prepredict_crops (id, user_id, name, variety, field_name, area_sqm, planted_at, expected_days, planting_notes, status, plan_json, plan_source, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,'active',?,?,?,?)`,
    cropId, req.user!.id, plan.cropName || name, variety, fieldName, areaSqm, plantedAt, expectedDays, notes, JSON.stringify(plan), source === 'ai' ? 'ai' : 'local', timestamp, timestamp,
  );
  const view = buildCropView(getCropRow(cropId, req.user!.id));
  res.status(201).json({ ...view, aiWarning: warning ?? null, planSource: source });
}));

// Preview plan (no save)
prepredictRouter.post('/plan-preview', asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const name = reqString(body.name, 'name', { max: 60 });
  const plantedAt = optString(body.plantedAt ?? body.planted_at, 'plantedAt', 10) ?? today();
  const areaSqm = optNumber(body.areaSqm ?? body.area_sqm, 'areaSqm', { min: 0, max: 100000 });
  const { plan, source, warning } = await createCropPlan({ name, variety: optString(body.variety, 'variety', 60), areaSqm, plantedAt, notes: optString(body.notes, 'notes', 600), region: req.user!.region ?? 'Ethiopia' }, requestLanguage(req));
  res.json({ plan, source, warning: warning ?? null });
}));

// Local plan preview without AI (offline): buildLocalPlan
prepredictRouter.post('/plan-preview-local', asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const name = reqString(body.name, 'name', { max: 60 });
  const plan = buildLocalPlan({ name, variety: body.variety ?? null, areaSqm: body.areaSqm ?? null, plantedAt: body.plantedAt ?? today() });
  res.json({ plan, source: 'local', warning: null });
}));

prepredictRouter.get('/:id', asyncHandler(async (req, res) => { res.json(buildCropView(getCropRowFor(req, String(req.params.id)))); }));

prepredictRouter.patch('/:id', asyncHandler(async (req, res) => {
  const row = getCropRowFor(req, String(req.params.id));
  const body = req.body ?? {};
  const fieldName = body.fieldName !== undefined ? (optString(body.fieldName, 'fieldName', 60) ?? null) : ((row.field_name as string | null) ?? null);
  const variety = body.variety !== undefined ? (optString(body.variety, 'variety', 60) ?? null) : ((row.variety as string | null) ?? null);
  const notes = body.notes !== undefined ? (optString(body.notes, 'notes', 600) ?? null) : ((row.planting_notes as string | null) ?? null);
  const status = body.status !== undefined ? reqString(body.status, 'status', { max: 20 }) : (row.status as string);
  if (!STATUSES.includes(status)) throw badRequest('Status must be active, harvested or failed', 'status');
  run(`UPDATE prepredict_crops SET field_name = ?, variety = ?, planting_notes = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?`, fieldName, variety, notes, status, nowIso(), String(row.id), req.user!.id);
  res.json(buildCropView(getCropRow(String(row.id), req.user!.id)));
}));

prepredictRouter.post('/:id/replan', asyncHandler(async (req, res) => {
  const row = getCropRowFor(req, String(req.params.id));
  const { plan, source, warning } = await createCropPlan({ name: row.name, variety: row.variety, areaSqm: row.area_sqm, plantedAt: row.planted_at, notes: row.planting_notes, region: req.user!.region ?? 'Ethiopia' }, requestLanguage(req));
  run(`UPDATE prepredict_crops SET plan_json = ?, plan_source = ?, expected_days = ?, updated_at = ? WHERE id = ?`, JSON.stringify(plan), source === 'ai' ? 'ai' : 'local', Number(plan.expectedDaysToHarvest) || row.expected_days, nowIso(), String(row.id));
  res.json({ ...buildCropView(getCropRow(String(row.id), req.user!.id)), aiWarning: warning ?? null });
}));

prepredictRouter.delete('/:id', asyncHandler(async (req, res) => { const row = getCropRowFor(req, String(req.params.id)); run('DELETE FROM prepredict_crops WHERE id = ?', String(row.id)); res.json({ ok: true }); }));

// ------------------------------- records ------------------------------------
prepredictRouter.post('/:id/records', asyncHandler(async (req, res) => {
  const cropRow = getCropRowFor(req, String(req.params.id));
  const body = req.body ?? {};
  const recordDate = body.recordDate ?? body.record_date ? requireDate(body.recordDate ?? body.record_date, 'recordDate', { notFuture: true, after: String(cropRow.planted_at) }) : (() => { const t = today(); if (daysBetween(String(cropRow.planted_at), t) < 0) throw badRequest('That date is before this crop was planted', 'recordDate'); return t; })();
  const { waterLiters, growthCm } = readMeasurements(body);
  const image = parseDataUrl(body.image);
  const photoUrl = saveImage(image);

  const payload = {
    recordDate,
    water_liters: waterLiters,
    growth_cm: growthCm,
    leaf_colour: optString(body.leafColour ?? body.leaf_colour, 'leafColour', 40),
    soil_moisture: optString(body.soilMoisture ?? body.soil_moisture, 'soilMoisture', 40),
    pests_seen: optString(body.pestsSeen ?? body.pests_seen, 'pestsSeen', 200),
    notes: optString(body.notes, 'notes', 1000),
  };

  // snapshot before
  const before = buildCropView(cropRow, { includeRecords: false });
  const history = all('SELECT * FROM prepredict_records WHERE crop_id = ? ORDER BY record_date DESC LIMIT 7', String(cropRow.id));

  // Upsert daily record
  const existing = one('SELECT id, photo_url FROM prepredict_records WHERE crop_id = ? AND record_date = ?', String(cropRow.id), recordDate);
  if (existing) {
    run(`UPDATE prepredict_records SET water_liters=?, growth_cm=?, leaf_colour=?, soil_moisture=?, pests_seen=?, notes=?, photo_url=? WHERE id=?`, payload.water_liters, payload.growth_cm, payload.leaf_colour, payload.soil_moisture, payload.pests_seen, payload.notes, photoUrl ?? (existing.photo_url as string | null) ?? null, String(existing.id));
  } else {
    run(`INSERT INTO prepredict_records (id, crop_id, record_date, water_liters, growth_cm, leaf_colour, soil_moisture, pests_seen, notes, photo_url, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, id(), String(cropRow.id), recordDate, payload.water_liters, payload.growth_cm, payload.leaf_colour, payload.soil_moisture, payload.pests_seen, payload.notes, photoUrl, nowIso());
  }

  // AI / local analysis
  const { analyzeRecord } = await import('../masai/ai.js');
  const plan = ((before as { crop?: { plan?: unknown } }).crop?.plan ?? {}) as Record<string, unknown>;
  const prediction = (before as { prediction: Record<string, unknown> }).prediction;
  const { assessment, source, warning } = await analyzeRecord({ crop: cropRow, plan, record: { ...payload, record_date: recordDate }, prediction, history }, requestLanguage(req));
  const { updates, harvestTo } = buildReportUpdates({ crop: cropRow, plan, assessment, previous: getAssessments(String(cropRow.id))[0] ?? null, today: today() });

  const inserted = insertAssessment({ cropId: String(cropRow.id), source, assessment, reportUpdates: updates as unknown[], predictedHarvest: harvestTo, model: source === 'ai' ? 'ai' : 'local-rules', photoUrl });

  const after = buildCropView(getCropRow(String(cropRow.id), req.user!.id));
  const storedRecord = one('SELECT * FROM prepredict_records WHERE crop_id = ? AND record_date = ?', String(cropRow.id), recordDate);
  res.status(existing ? 200 : 201).json({ ...after, record: storedRecord ? mapRecord(storedRecord) : null, assessment: mapAssessment(inserted), reportUpdates: updates, aiSource: source, aiWarning: warning ?? null });
}));

prepredictRouter.get('/:id/records', asyncHandler(async (req, res) => { const cropRow = getCropRowFor(req, String(req.params.id)); const view = buildCropView(cropRow); res.json({ records: view.records, prediction: view.prediction }); }));

prepredictRouter.delete('/:id/records/:recordId', asyncHandler(async (req, res) => {
  const cropRow = getCropRowFor(req, String(req.params.id));
  const record = one('SELECT * FROM prepredict_records WHERE id = ? AND crop_id = ?', String(req.params.recordId), String(cropRow.id));
  if (!record) throw notFound('That record was not found');
  run('DELETE FROM prepredict_records WHERE id = ?', String(record.id));
  res.json(buildCropView(getCropRow(String(cropRow.id), req.user!.id)));
}));

// ----------------------------- photo on crop --------------------------------
prepredictRouter.post('/:id/scan', asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const cropRow = getCropRowFor(req, String(req.params.id));
  const image = parseDataUrl(body.image);
  if (!image) throw badRequest('Attach a photo to scan', 'image');
  const note = typeof body.note === 'string' ? body.note.slice(0, 500) : null;
  const photoUrl = saveImage(image);

  const before = buildCropView(cropRow, { includeRecords: false });
  const plan = ((before as { crop?: { plan?: unknown } }).crop?.plan ?? {}) as Record<string, unknown>;
  const prediction = (before as { prediction: { dayNumber?: number } }).prediction;
  const { detectedCrop, assessment } = await diagnosePhoto({ crop: cropRow, plan, prediction, imageBase64: image.base64, mimeType: image.mimeType, note, dayNumber: prediction.dayNumber ?? 1 }, requestLanguage(req));
  const applied = applyAssessmentToCrop({ cropRow, assessment, photoUrl, source: 'photo', model: 'ai' });
  const scanRow = insertScan({ userId: req.user!.id, cropId: String(cropRow.id), detectedCrop, assessment, photoUrl, model: 'ai' });

  // Surface serious findings as an Agrimind notification
  if (['damaged', 'diseased', 'pest'].includes(String(assessment.category))) {
    notify({ userId: req.user!.id, type: 'crop_health', title: `${String(cropRow.name)}: ${String(assessment.conditionLabel)}`, body: String(assessment.summary ?? '').slice(0, 300), link: `/pre-prediction/${String(cropRow.id)}`, dedupeKey: `prepredict:${String(cropRow.id)}:${new Date().toISOString().slice(0, 10)}` });
  }

  const view = buildCropView(getCropRow(String(cropRow.id), req.user!.id));
  res.status(201).json({ scan: mapScan(scanRow), detectedCrop, reportUpdates: applied.updates, crop: (view as { crop: unknown }).crop, prediction: (view as { prediction: unknown }).prediction, warnings: (view as { warnings: unknown }).warnings, latestAssessment: (view as { latestAssessment: unknown }).latestAssessment });
}));
