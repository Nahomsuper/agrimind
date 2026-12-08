// Pre-Prediction Farming persistence + views, scoped to Agrimind users.
import { id as newId, nowIso, one, all, run, type Row } from '../db.js';
// @ts-nocheck-injected engine pieces
import { computePrediction } from './prediction.js';
import { buildWarnings } from './warnings.js';
import { buildReportUpdates } from './report.js';
import { stageForDay } from './plan.js';

// Use MasAI's local-date helpers (ported) for correct day math.
import { todayISO as todayLocal, addDays, daysBetween } from './dates.js';

export { addDays, daysBetween };
export const today = () => todayLocal();

const fromJson = (value: unknown, fallback: unknown): unknown => {
  if (value === null || value === undefined || value === '') return fallback;
  try { return JSON.parse(String(value)); } catch { return fallback; }
};

export function mapCrop(row: Row): Record<string, unknown> {
  return {
    id: row.id,
    name: row.name,
    variety: row.variety,
    fieldName: row.field_name,
    areaSqm: row.area_sqm,
    plantedAt: row.planted_at,
    expectedDays: row.expected_days,
    notes: row.planting_notes,
    status: row.status,
    plan: fromJson(row.plan_json, {}),
    planSource: row.plan_source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapRecord(row: Row): Record<string, unknown> {
  return {
    id: row.id, cropId: row.crop_id, recordDate: row.record_date, waterLiters: row.water_liters, growthCm: row.growth_cm,
    leafColour: row.leaf_colour, soilMoisture: row.soil_moisture, pestsSeen: row.pests_seen, notes: row.notes,
    photoUrl: row.photo_url, createdAt: row.created_at,
  };
}

export function mapAssessment(row: Row | null): Record<string, unknown> | null {
  if (!row) return null;
  return {
    id: row.id, cropId: row.crop_id, source: row.source, createdAt: row.created_at, healthScore: row.health_score,
    conditionLabel: row.condition_label, category: row.category, damagePercent: row.damage_percent, riskLevel: row.risk_level,
    summary: row.summary, findings: fromJson(row.findings_json, []), actions: fromJson(row.actions_json, []),
    diagnosis: fromJson(row.diagnosis_json, []), predictedHarvest: row.predicted_harvest, reportUpdates: fromJson(row.report_updates_json, []),
    model: row.model, photoUrl: row.photo_url,
  };
}

export function getCropRow(cropId: string, userId: string): Row {
  const row = one('SELECT * FROM prepredict_crops WHERE id = ? AND user_id = ?', cropId, userId);
  if (!row) { const e = new Error('That crop was not found on your farm'); (e as { status?: number }).status = 404; throw e; }
  return row;
}

export function getRecords(cropId: string, { limit = 400 }: { limit?: number } = {}): Row[] {
  return all('SELECT * FROM prepredict_records WHERE crop_id = ? ORDER BY record_date DESC LIMIT ?', cropId, limit).reverse();
}

export function getAssessments(cropId: string, { limit = 40 }: { limit?: number } = {}): Row[] {
  return all('SELECT * FROM prepredict_assessments WHERE crop_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?', cropId, limit);
}

export function buildCropView(cropRow: Row, { today = todayLocal(), includeRecords = true }: { today?: string; includeRecords?: boolean } = {}): Record<string, unknown> {
  const records = getRecords(String(cropRow.id));
  const assessmentRows = getAssessments(String(cropRow.id));
  const latest = assessmentRows[0] ?? null;
  const plan = (fromJson(cropRow.plan_json, {}) ?? {}) as Record<string, unknown>;
  const prediction = computePrediction({ crop: cropRow, plan, records, assessment: latest, today });
  const { warnings, topSeverity } = buildWarnings({ crop: cropRow, plan, prediction, records, assessment: latest, today });
  return {
    crop: mapCrop(cropRow),
    prediction,
    warnings,
    topSeverity,
    latestAssessment: mapAssessment(latest),
    assessments: assessmentRows.slice(0, 12).map((a) => mapAssessment(a)),
    records: includeRecords ? records.slice(-45).reverse().map(mapRecord) : [],
  };
}

export function insertAssessment(opts: {
  cropId: string; source: string; assessment: Record<string, unknown>; reportUpdates?: unknown[]; predictedHarvest?: string | null; model?: string; photoUrl?: string | null; createdAt?: string;
}): Row {
  const assessmentId = newId();
  const createdAt = opts.createdAt ?? nowIso();
  run(
    `INSERT INTO prepredict_assessments (
       id, crop_id, source, created_at, health_score, condition_label, category, damage_percent,
       risk_level, summary, findings_json, actions_json, diagnosis_json, predicted_harvest, report_updates_json, model, photo_url
     ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    assessmentId, opts.cropId, opts.source, createdAt,
    Number(opts.assessment.healthScore ?? 0), String(opts.assessment.conditionLabel ?? 'Unverified'), String(opts.assessment.category ?? 'needs_attention'),
    Number(opts.assessment.damagePercent ?? 0), String(opts.assessment.riskLevel ?? 'moderate'), String(opts.assessment.summary ?? ''),
    JSON.stringify(opts.assessment.findings ?? []), JSON.stringify(opts.assessment.actions ?? []), JSON.stringify(opts.assessment.diagnosis ?? []),
    opts.predictedHarvest ?? null, JSON.stringify(opts.reportUpdates ?? []), opts.model ?? opts.source, opts.photoUrl ?? null,
  );
  return one('SELECT * FROM prepredict_assessments WHERE id = ?', assessmentId)!;
}

export function insertScan(opts: { userId: string; cropId?: string | null; detectedCrop: string; assessment: Record<string, unknown>; photoUrl?: string | null; model?: string }): Row {
  const scanId = newId();
  run(
    `INSERT INTO prepredict_scans (id, user_id, crop_id, created_at, detected_crop, health_score, damage_percent, category, condition_label, summary, stage_note, urgency, findings_json, actions_json, diagnosis_json, photo_url, model)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    scanId, opts.userId, opts.cropId ?? null, nowIso(), opts.detectedCrop, Number(opts.assessment.healthScore ?? 0), Number(opts.assessment.damagePercent ?? 0),
    String(opts.assessment.category ?? 'needs_attention'), String(opts.assessment.conditionLabel ?? 'Photo diagnosis'), String(opts.assessment.summary ?? ''),
    String(opts.assessment.stageNote ?? ''), String(opts.assessment.urgency ?? 'routine'), JSON.stringify(opts.assessment.findings ?? []), JSON.stringify(opts.assessment.actions ?? []),
    JSON.stringify(opts.assessment.diagnosis ?? []), opts.photoUrl ?? null, opts.model ?? 'ai',
  );
  return one('SELECT * FROM prepredict_scans WHERE id = ?', scanId)!;
}

export function mapScan(row: Row): Record<string, unknown> {
  return {
    id: row.id, cropId: row.crop_id, createdAt: row.created_at, detectedCrop: row.detected_crop, healthScore: row.health_score,
    damagePercent: row.damage_percent, category: row.category, conditionLabel: row.condition_label, summary: row.summary,
    stageNote: row.stage_note, urgency: row.urgency, findings: fromJson(row.findings_json, []), actions: fromJson(row.actions_json, []),
    diagnosis: fromJson(row.diagnosis_json, []), photoUrl: row.photo_url, model: row.model,
  };
}

export function applyAssessmentToCrop(opts: { cropRow: Row; assessment: Record<string, unknown>; photoUrl?: string | null; source: string; model?: string }): { updates: unknown[]; assessment: Row; before: Record<string, unknown> } {
  const before = buildCropView(opts.cropRow, { includeRecords: false });
  const plan = (fromJson(opts.cropRow.plan_json, {}) ?? {}) as Record<string, unknown>;
  const previousRaw = getAssessments(String(opts.cropRow.id))[0] ?? null; // raw snake_case for buildReportUpdates
  const { updates, harvestTo } = buildReportUpdates({ crop: opts.cropRow, plan, assessment: opts.assessment, previous: previousRaw, today: todayLocal() });
  const inserted = insertAssessment({ cropId: String(opts.cropRow.id), source: opts.source, assessment: opts.assessment, reportUpdates: updates as unknown[], predictedHarvest: harvestTo, model: opts.model ?? opts.source, photoUrl: opts.photoUrl });
  return { updates: updates as unknown[], assessment: inserted, before };
}

export { stageForDay };
