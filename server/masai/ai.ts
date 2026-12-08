// MasAI Pre-Prediction Farming — AI layer ported to Agrimind.
// Uses Agrimind's provider-agnostic chatCompletion (Gemini / OpenRouter).
import { chatCompletion, type ChatMessage, type ContentPart } from '../ai.js';
import { buildLocalPlan, normalizePlan, stageForDay } from './plan.js';
import { normalizeAssessment } from './report.js';
import { matchCrop } from './crops.data.js';

// @ts-nocheck removed for our file; we type loosely.
type AnyRec = Record<string, any>;

export function languageRule(language: 'en' | 'am', opts: { keepCropName?: boolean } = {}): string {
  if (language !== 'am') return '';
  return `

LANGUAGE: Write every human-readable string value in Amharic using Ethiopic script. Keep all JSON property names, enum values (category, urgency, stage key) and snake_case identifiers in English.${opts.keepCropName ? ' Keep cropName and variety exactly as the farmer supplied them.' : ''}`;
}

async function generateJson(opts: { system: string; parts: ContentPart[]; temperature?: number; maxTokens?: number }): Promise<AnyRec> {
  const messages: ChatMessage[] = [{ role: 'system', content: opts.system }, { role: 'user', content: opts.parts }];
  const raw = await chatCompletion(messages, { json: true, temperature: opts.temperature ?? 0.3, maxTokens: opts.maxTokens ?? 2600 });
  return extractJson(raw);
}

export function extractJson(text: string): AnyRec {
  const raw = String(text ?? '').trim();
  if (!raw) throw new Error('AI returned an empty response');
  const withoutFence = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(withoutFence); } catch { /* find embedded */ }
  const start = withoutFence.search(/[[{]/);
  const end = Math.max(withoutFence.lastIndexOf('}'), withoutFence.lastIndexOf(']'));
  if (start === -1 || end <= start) throw new Error('AI response was not valid JSON');
  return JSON.parse(withoutFence.slice(start, end + 1));
}

// ------------------------------- Care plan ----------------------------------
const PLAN_SYSTEM = `You are Agrimind's agronomist (MasAI Pre-Prediction Farming). You turn a farmer's crop declaration into a precise care plan for that specific crop grown in Ethiopia and East Africa. Be practical, quantitative and specific: litres, centimetres, days, pH ranges. Consider Ethiopian region, season, altitude and local smallholder practice where known. Never invent pests that do not attack the crop. Answer with JSON only.`;

function planSchemaPrompt(input: AnyRec, local: AnyRec): string {
  return `Crop: ${input.name}
Variety: ${input.variety || 'unspecified'}
Field area: ${input.areaSqm ? `${input.areaSqm} m2` : 'not given'}
Planted on: ${input.plantedAt}
Region: ${input.region || 'Ethiopia'}
Farmer notes: ${input.notes || 'none'}

Reference values from our agronomy database (treat as a sanity floor, refine for this variety and region, do not drift more than 25% without a reason):
${JSON.stringify({
    expectedDaysToHarvest: local.expectedDaysToHarvest,
    waterLitresPerSqmPerDay: local.waterLitresPerSqmPerDay,
    spacingCm: local.spacingCm,
    ph: [local.soil.phLow, local.soil.phHigh],
    stages: local.stages.map((stage: AnyRec) => `${stage.label}: day ${stage.startDay}-${stage.endDay}`),
  }, null, 2)}

Return JSON with exactly this shape:
{
  "cropName": string,
  "expectedDaysToHarvest": integer,
  "waterLitresPerSqmPerDay": number,
  "waterLitresPerDay": number,
  "wateringNote": string (max 200 chars, when and how to water),
  "sunlightHours": string like "6-8",
  "spacingCm": number,
  "soil": { "phLow": number, "phHigh": number, "texture": string, "note": string },
  "feedSchedule": [{ "day": integer, "task": string }] (4-8 entries across the cycle),
  "stages": [{
    "key": string snake_case,
    "label": string,
    "startDay": integer,
    "endDay": integer,
    "waterMultiplier": number (0.5-1.4),
    "waterLitresPerSqmPerDay": number,
    "focus": string,
    "watchFor": [string] (3-5 concrete warning signs for THIS stage)
  }] (3-6 stages, contiguous, must cover day 0 to expectedDaysToHarvest),
  "commonPests": [{ "name": string, "signs": string, "treatment": string }] (3-5),
  "harvestSigns": [string] (2-4),
  "riskNotes": [string] (2-4)
}`;
}

export async function createCropPlan(input: AnyRec, language: 'en' | 'am' = 'en'): Promise<{ plan: AnyRec; source: string; warning?: string | null; model?: string }> {
  const local = buildLocalPlan(input as never) as AnyRec;
  try {
    const raw = await generateJson({ system: `${PLAN_SYSTEM}${languageRule(language, { keepCropName: true })}`, parts: [{ type: 'text', text: planSchemaPrompt(input, local) }], temperature: 0.3, maxTokens: 3000 });
    const plan = normalizePlan({ ...raw, source: 'gemini' }, local) as AnyRec;
    if (plan.source !== 'gemini') return { plan: local, source: 'local', warning: 'AI reply was unusable, using the built-in plan' };
    plan.source = 'ai';
    return { plan, source: 'ai', warning: null };
  } catch (error) {
    return { plan: local, source: 'local', warning: (error as Error).message };
  }
}

// ------------------------------- Record -------------------------------------
const ANALYST_SYSTEM = `You are Agrimind's Pre-Prediction Farming analyst (MasAI), an agronomist watching a smallholder field in Ethiopia. You receive the crop plan, the stage the plant is in, the farmer's daily record and recent history. Judge real condition from evidence; be blunt when evidence points to damage. Never invent observations the farmer did not report. Answer with JSON only.`;

const RECORD_SCHEMA = `Return JSON:
{
  "healthScore": integer 1-100,
  "damagePercent": integer 0-100,
  "category": one of ["healthy","stressed","needs_attention","recovering","damaged","diseased","pest"],
  "conditionLabel": short verdict, e.g. "Mild water stress" (max 60 chars),
  "summary": 2-3 sentences explaining the verdict from the record (max 400 chars),
  "stageNote": one sentence about whether this is normal for the stage (max 200 chars),
  "findings": [string] (2-5 concrete observations drawn from the record),
  "actions": [string] (2-4 ordered things to do today or in the next 2 days),
  "urgency": "immediate" | "this week" | "routine",
  "expectedRecoveryDays": integer,
  "diagnosis": [{ "name": string, "confidence": number 0-1, "treatment": string }]
}`;

const historyLines = (history: AnyRec[]): string =>
  history.length
    ? history.map((item) => `  ${item.record_date}: water ${item.water_liters ?? '-'}L, leaves ${item.leaf_colour ?? '-'}, soil ${item.soil_moisture ?? '-'}, pests ${item.pests_seen ?? '-'}${item.notes ? `, notes "${item.notes}"` : ''}`).join('\n')
    : '  no earlier records';

function recordPrompt({ crop, plan, record, prediction, history }: AnyRec): string {
  const stage = stageForDay(plan, prediction.dayNumber);
  return `CROP: ${crop.name}${crop.variety ? ` (${crop.variety})` : ''}
PLANTED: ${crop.planted_at} - today is growth day ${prediction.dayNumber} of ${prediction.expectedDays}
CURRENT STAGE: ${stage?.label ?? 'unknown'} - ${stage?.focus ?? ''}
WATER TARGET TODAY: about ${prediction.water.expectedToday} litres for the whole field

FARMER RECORD FOR ${record.record_date}
  water given: ${record.water_liters ?? 'not recorded'} L
  plant height: ${record.growth_cm ?? 'not recorded'} cm
  leaf colour: ${record.leaf_colour ?? 'not recorded'}
  soil moisture: ${record.soil_moisture ?? 'not recorded'}
  pests seen: ${record.pests_seen ?? 'none reported'}
  free notes: ${record.notes ?? 'none'}

MODEL STATE BEFORE THIS RECORD
  predicted health ${prediction.healthScore}/100, record completeness ${prediction.recordStats.completenessPct}%,
  ${prediction.recordStats.streakMissed} consecutive days missing, water balance ${prediction.water.balancePct}% of target

LAST 7 RECORDS
${historyLines(history)}

${RECORD_SCHEMA}`;
}

function localRecordAssessment({ prediction, record }: AnyRec): AnyRec {
  // Deterministic fallback (MasAI local-rules) when no AI provider or AI fails.
  const findings: string[] = []; const actions: string[] = []; let score = 84;
  const leaf = String(record.leaf_colour ?? '').toLowerCase();
  if (/yellow|pale/.test(leaf)) { score -= 14; findings.push('Leaves reported as yellow or pale, a classic sign of nitrogen or water stress.'); actions.push('Side-dress with nitrogen and check the irrigation line for blockages.'); }
  else if (/brown|dry|scorch|wilt/.test(leaf)) { score -= 24; findings.push('Leaves reported brown, dry or wilting, which points to water stress or root damage.'); actions.push('Water deeply this evening and shade the plants if the heat continues.'); }
  else if (/dark green|healthy/.test(leaf)) { score += 4; findings.push('Leaf colour reported as healthy and even.'); }
  const pests = String(record.pests_seen ?? '').toLowerCase();
  if (pests && !/^(none|no|nothing|0)?$/.test(pests)) { score -= 20; findings.push(`Pests reported: ${record.pests_seen}.`); actions.push('Scout the field at dusk, remove what you can by hand and treat the rest.'); }
  const moisture = String(record.soil_moisture ?? '').toLowerCase();
  if (/dry|cracked/.test(moisture)) { score -= 12; findings.push('Soil moisture reported dry.'); actions.push(`Irrigate about ${prediction.water.expectedToday} L today, then re-check at midday tomorrow.`); }
  else if (/wet|waterlog|soggy/.test(moisture)) { score -= 10; findings.push('Soil reported wet or waterlogged.'); actions.push('Skip irrigation and open a drainage channel away from the beds.'); }
  const water = Number(record.water_liters);
  if (Number.isFinite(water) && water > 0) { const ratio = water / Math.max(1, prediction.water.expectedToday); if (ratio < 0.6) { score -= 8; findings.push(`Water given (${water} L) is below the ${prediction.water.expectedToday} L target.`); } else if (ratio > 1.8) { score -= 6; findings.push(`Water given (${water} L) is well above the ${prediction.water.expectedToday} L target.`); } else { score += 4; findings.push('Water given matches the plan for this stage.'); } }
  const healthScore = Math.max(5, Math.min(100, Math.round(score)));
  const category = healthScore >= 82 ? 'healthy' : healthScore >= 66 ? 'stressed' : healthScore >= 50 ? 'needs_attention' : 'damaged';
  if (!actions.length) actions.push(`Keep the daily record going and water about ${prediction.water.expectedToday} L tomorrow.`);
  if (!findings.length) findings.push('All reported indicators look normal for this stage.');
  return normalizeAssessment({ healthScore, damagePercent: Math.max(0, 100 - healthScore - 12), category, conditionLabel: category === 'healthy' ? 'Steady and on plan' : category === 'stressed' ? 'Mild stress reported' : 'Needs intervention', summary: `Checked against the plan using the numbers entered. Record completeness is ${prediction.recordStats.completenessPct}%.`, stageNote: '', findings, actions, urgency: healthScore < 55 ? 'immediate' : healthScore < 72 ? 'this week' : 'routine', expectedRecoveryDays: category === 'healthy' ? 0 : 5, diagnosis: [] });
}

export async function analyzeRecord({ crop, plan, record, prediction, history }: AnyRec, language: 'en' | 'am' = 'en'): Promise<{ assessment: AnyRec; source: string; warning?: string | null }> {
  try {
    const raw = await generateJson({ system: `${ANALYST_SYSTEM}${languageRule(language)}`, parts: [{ type: 'text', text: recordPrompt({ crop, plan, record, prediction, history }) }], temperature: 0.3, maxTokens: 1800 });
    return { assessment: normalizeAssessment(raw, { fallbackScore: prediction.healthScore }), source: 'ai', warning: null };
  } catch (error) {
    return { assessment: localRecordAssessment({ plan, record, prediction }), source: 'local-rules', warning: (error as Error).message };
  }
}

// -------------------------------- Photo -------------------------------------
const PHOTO_SYSTEM = `You are Agrimind's Pre-Prediction Farming vision agronomist (MasAI). You look at a photo of a crop in an Ethiopian / East African smallholder field and describe exactly what is visible: leaf colour, lesions, wilting, holes, insects, fruit condition, soil condition. Identify diseases and pests only when visual evidence supports it; calibrate confidence. If the photo does not show a plant, say so instead of guessing. Answer with JSON only.`;

const PHOTO_SCHEMA = `Return JSON:
{
  "detectedCrop": string (what plant you actually see, or "not a crop"),
  "healthScore": integer 1-100,
  "damagePercent": integer 0-100,
  "category": one of ["healthy","stressed","needs_attention","recovering","damaged","diseased","pest"],
  "conditionLabel": short verdict, e.g. "Early blight on lower leaves" (max 60 chars),
  "summary": 2-3 sentences on what you see and what it means for the harvest (max 400 chars),
  "stageNote": one sentence on whether this condition is expected at this stage (max 200 chars),
  "findings": [string] (3-6 concrete visual observations, say where on the plant),
  "actions": [string] (3-5 ordered treatments or checks),
  "urgency": "immediate" | "this week" | "routine",
  "expectedRecoveryDays": integer,
  "diagnosis": [{ "name": string, "confidence": number 0-1, "treatment": string }] (max 4)
}`;

function photoPrompt({ crop, plan, prediction, note, dayNumber }: AnyRec): string {
  const stage = stageForDay(plan, dayNumber);
  return `CROP: ${crop.name}${crop.variety ? ` (${crop.variety})` : ''}, growth day ${dayNumber} of ${prediction.expectedDays}
STAGE: ${stage?.label ?? 'unknown'} - normal signs to watch at this stage: ${(stage?.watchFor ?? []).join('; ') || 'none listed'}
FIELD: ${crop.area_sqm ? `${crop.area_sqm} m2` : 'size unknown'}, ${crop.field_name || 'unnamed field'}
MODEL STATE BEFORE THIS PHOTO: predicted health ${prediction.healthScore}/100, damage ${prediction.damagePercent}%, ${prediction.recordStats.streakMissed} days without a record
FARMER NOTE: ${note || 'none'}

Look at the attached photo, then answer.
${PHOTO_SCHEMA}`;
}

export async function diagnosePhoto({ crop, plan, prediction, imageBase64, mimeType, note, dayNumber }: AnyRec, language: 'en' | 'am' = 'en'): Promise<{ detectedCrop: string; assessment: AnyRec; source: string }> {
  const raw = await generateJson({
    system: `${PHOTO_SYSTEM}${languageRule(language)}`,
    parts: [{ type: 'text', text: photoPrompt({ crop, plan, prediction, note, dayNumber }) }, { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } }],
    temperature: 0.2, maxTokens: 2200,
  });
  return { detectedCrop: String(raw?.detectedCrop ?? crop.name).slice(0, 80), assessment: normalizeAssessment(raw, { fallbackScore: 60, fallbackLabel: 'Photo diagnosis' }), source: 'ai' };
}

export async function diagnoseStandalonePhoto({ imageBase64, mimeType, note, cropHint }: AnyRec, language: 'en' | 'am' = 'en'): Promise<{ detectedCrop: string; assessment: AnyRec; source: string }> {
  const raw = await generateJson({
    system: `${PHOTO_SYSTEM}${languageRule(language)}`,
    parts: [{ type: 'text', text: `No crop record is attached to this photo. Identify what is visible and judge its condition.\n${cropHint ? `The farmer says this is: ${cropHint}` : 'The farmer did not say which crop this is.'}\nFARMER NOTE: ${note || 'none'}\n\n${PHOTO_SCHEMA}` }, { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } }],
    temperature: 0.2, maxTokens: 2200,
  });
  return { detectedCrop: String(raw?.detectedCrop ?? cropHint ?? 'Unknown').slice(0, 80), assessment: normalizeAssessment(raw, { fallbackScore: 60, fallbackLabel: 'Photo diagnosis' }), source: 'ai' };
}

// re-export matchCrop convenience
export { matchCrop };
