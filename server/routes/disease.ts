import { Router } from 'express';
import { writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { id, nowIso, one, all, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { optString, ValidationError } from '../validation.js';
import { chatCompletion, aiConfigured, type ContentPart } from '../ai.js';
import { UPLOADS_DIR } from '../db.js';

export const diseaseRouter = Router();
diseaseRouter.use(requireAuth);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
type AllowedMime = (typeof ALLOWED_MIME)[number];

export interface DiseaseDiagnosis {
  status: 'identified' | 'uncertain' | 'insufficient_evidence' | 'unavailable';
  crop: string | null;
  observedSymptoms: string[];
  identification: string | null; // possible disease / pest / disorder name
  scientificName: string | null;
  confidence: 'low' | 'medium' | 'high' | 'insufficient';
  confidenceScore: number | null; // model-estimated 0..1 when provided; not a laboratory guarantee
  confidenceNote: string;
  evidence: string[]; // visible evidence supporting assessment
  possibleCauses: string[];
  treatment: string[]; // recommendations
  prevention: string[];
  severity: 'low' | 'moderate' | 'high' | 'unknown';
  recommendedNextSteps: string[];
  uncertainty: string; // explicit uncertainty statement
  disclaimer: string;
  imageAssessed: boolean;
  source: 'ai' | 'none';
  model?: string;
}

const DISCLAIMER =
  'This is AI-assisted preliminary guidance, not a laboratory diagnosis or a substitute for a qualified agricultural professional. Confirm with your local extension officer, regional Bureau of Agriculture, or plant clinic before applying treatment. Follow product labels, local regulations, safety instructions, and pre-harvest intervals.';

function emptyDiagnosis(status: DiseaseDiagnosis['status'], note: string, opts: { crop?: string | null; symptoms?: string[]; imageAssessed?: boolean } = {}): DiseaseDiagnosis {
  return {
    status,
    crop: opts.crop ?? null,
    observedSymptoms: opts.symptoms ?? [],
    identification: null,
    scientificName: null,
    confidence: 'insufficient',
    confidenceScore: null,
    confidenceNote: 'Insufficient evidence for a reliable identification.',
    evidence: [],
    possibleCauses: [],
    treatment: [],
    prevention: [],
    severity: 'unknown',
    recommendedNextSteps: [
      'Take clear close-up photos of affected leaves, stems, fruit or roots plus a whole-plant photo.',
      'Note when symptoms started, spread pattern, affected crops, field location and recent inputs/weather.',
      'Ask a local agricultural extension officer or qualified agricultural professional to inspect the field.',
    ],
    uncertainty: note,
    disclaimer: DISCLAIMER,
    imageAssessed: opts.imageAssessed ?? false,
    source: 'none',
  };
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim()).slice(0, 12);
}

function extractJson(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    /* find embedded json */
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

function normalizeConfidence(v: unknown): DiseaseDiagnosis['confidence'] {
  return v === 'low' || v === 'medium' || v === 'high' || v === 'insufficient' ? v : 'low';
}

function normalizeSeverity(v: unknown): DiseaseDiagnosis['severity'] {
  return v === 'low' || v === 'moderate' || v === 'high' || v === 'unknown' ? v : 'unknown';
}

function normalizeResult(raw: Record<string, unknown>, opts: { crop?: string | null; imageAssessed: boolean }): DiseaseDiagnosis {
  const statusRaw = typeof raw.status === 'string' ? raw.status : '';
  const status: DiseaseDiagnosis['status'] =
    statusRaw === 'identified' || statusRaw === 'uncertain' || statusRaw === 'insufficient_evidence' ? statusRaw : 'uncertain';
  const confidence = normalizeConfidence(raw.confidence);
  const scoreRaw = typeof raw.confidenceScore === 'number' ? raw.confidenceScore : null;
  const confidenceScore = scoreRaw !== null && Number.isFinite(scoreRaw) ? Math.max(0, Math.min(1, scoreRaw)) : null;

  return {
    status: confidence === 'insufficient' ? 'insufficient_evidence' : status,
    crop: typeof raw.crop === 'string' && raw.crop.trim() ? raw.crop.trim() : (opts.crop ?? null),
    observedSymptoms: asStringArray(raw.observedSymptoms ?? raw.observed_symptoms ?? raw.symptoms),
    identification:
      typeof raw.identification === 'string' && raw.identification.trim()
        ? raw.identification.trim()
        : typeof raw.disease === 'string' && raw.disease.trim()
          ? raw.disease.trim()
          : null,
    scientificName: typeof raw.scientificName === 'string' && raw.scientificName.trim() ? raw.scientificName.trim() : null,
    confidence,
    confidenceScore,
    confidenceNote:
      typeof raw.confidenceNote === 'string' && raw.confidenceNote.trim()
        ? raw.confidenceNote.trim()
        : 'Confidence is model-estimated, not a laboratory guarantee; verify in the field.',
    evidence: asStringArray(raw.evidence),
    possibleCauses: asStringArray(raw.possibleCauses ?? raw.possible_causes ?? raw.causes),
    treatment: asStringArray(raw.treatment ?? raw.treatmentRecommendations ?? raw.recommendations),
    prevention: asStringArray(raw.prevention ?? raw.preventionStrategies ?? raw.prevention_strategies),
    severity: normalizeSeverity(raw.severity),
    recommendedNextSteps: asStringArray(raw.recommendedNextSteps ?? raw.recommended_next_steps ?? raw.nextSteps),
    uncertainty:
      typeof raw.uncertainty === 'string' && raw.uncertainty.trim()
        ? raw.uncertainty.trim()
        : 'A photograph and field inspection may not provide enough evidence for certain identification.',
    disclaimer: DISCLAIMER,
    imageAssessed: opts.imageAssessed,
    source: 'ai',
  };
}

function diseasePrompt(opts: { crop?: string | null; symptoms?: string | null; language: 'en' | 'am'; hasImage: boolean }): string {
  return `You are Agrimind's crop disease & pest diagnostic specialist for Ethiopian agriculture. Analyze ${opts.hasImage ? 'the attached crop photograph' : 'no photograph'}${opts.symptoms ? ` and these reported symptoms: "${opts.symptoms}"` : ''}.${opts.crop ? ` Crop reported: ${opts.crop}.` : ' Crop type not reported.'}

Rules:
- Respond in ${opts.language === 'am' ? 'Amharic (አማርኛ), keeping scientific names in parentheses' : 'English'}.
- Be honest about uncertainty. If the image is blurry, too close/too wide, shows nothing diagnostic, contradicts symptoms, or evidence is insufficient, set status="insufficient_evidence" (or "uncertain"), confidence="low"/"insufficient", identification=null or a clearly-labeled possibility, and explain precisely what additional evidence is needed. NEVER invent a disease name just to fill fields. If you cannot tell, say so.
- Separate observed evidence from inference. List only symptoms/signs actually visible or reported.
- Consider Ethiopian conditions: highland/lowland, kiremt/belg/bega, nutrient deficiency, waterlogging, drought, poor seed, sanitation, local pests (fall armyworm, stalk borer, aphids, whitefly, thrips, spider mites, coffee berry disease, rusts, blights, mosaic, bacterial wilt, etc. where plausible for the crop) — only include causes supported by evidence.
- Treatment recommendations: prioritize cultural + biological + IPM; sanitation; resistant varieties; correct water/fertilizer; safe handling. Do NOT invent pesticide/fungicide/herbicide product names, concentrations or dosages. For chemicals say to consult a local extension officer for registered, locally available products and follow the label; protective equipment; re-entry and pre-harvest intervals; avoid spraying in heat/wind; record applications.
- Prevention strategies are required.
- Confidence levels: insufficient | low | medium | high. confidenceScore 0..1 model-estimated if possible. Note it is not a laboratory guarantee.
- Recommend confirmation by qualified local agricultural extension officer / plant clinic; suggest laboratory testing when appropriate.
- Severity: low | moderate | high | unknown.

Return ONLY a JSON object with this exact shape:
{
  "status": "identified" | "uncertain" | "insufficient_evidence",
  "crop": string | null,
  "observedSymptoms": string[],
  "identification": string | null,
  "scientificName": string | null,
  "confidence": "insufficient" | "low" | "medium" | "high",
  "confidenceScore": number | null,
  "confidenceNote": string,
  "evidence": string[],
  "possibleCauses": string[],
  "treatment": string[],
  "prevention": string[],
  "severity": "low" | "moderate" | "high" | "unknown",
  "recommendedNextSteps": string[],
  "uncertainty": string
}`;
}

function validateImage(dataUrl: string): { mime: AllowedMime; buffer: Buffer; base64: string } {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) throw new ValidationError('Image must be a base64 data URL', { image: 'invalid' });
  const mime = match[1].toLowerCase();
  if (!ALLOWED_MIME.includes(mime as AllowedMime)) {
    throw new ValidationError('Unsupported image type. Use JPEG, PNG or WebP.', { image: 'mime' });
  }
  const base64 = match[2];
  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    throw new ValidationError('Invalid image data', { image: 'invalid' });
  }
  if (buffer.length === 0) throw new ValidationError('Image is empty', { image: 'empty' });
  if (buffer.length > MAX_IMAGE_BYTES) throw new ValidationError('Image too large. Maximum size is 5 MB.', { image: 'size' });

  // Magic-byte checks
  const okMagic =
    (mime === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
    (mime === 'image/png' && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) ||
    (mime === 'image/webp' && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP');
  if (!okMagic) throw new ValidationError('Image content does not match its type.', { image: 'magic' });

  return { mime: mime as AllowedMime, buffer, base64 };
}

const extFor: Record<AllowedMime, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

diseaseRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {};
    const cropType = optString(body.crop_type ?? body.cropType ?? body.crop, 'crop', 120);
    const symptoms = optString(body.symptoms, 'symptoms', 4000);
    const language: 'en' | 'am' = body.language === 'am' ? 'am' : 'en';
    const imageDataUrl = typeof body.image === 'string' && body.image ? body.image : null;

    if (!imageDataUrl && !symptoms) throw new ValidationError('Provide a crop photograph, symptoms, or both.');
    if (imageDataUrl && imageDataUrl.length > MAX_IMAGE_BYTES * 1.4) throw new ValidationError('Image too large. Maximum size is 5 MB.');

    let imagePath: string | null = null;
    let imageMime: string | null = null;
    let validatedImage: { mime: AllowedMime; buffer: Buffer; base64: string } | null = null;
    if (imageDataUrl) {
      validatedImage = validateImage(imageDataUrl);
      imageMime = validatedImage.mime;
    }

    const diagnosisId = id();
    let diagnosis: DiseaseDiagnosis;
    let statusForDb = 'unavailable';

    if (!aiConfigured()) {
      diagnosis = emptyDiagnosis('unavailable', 'No AI provider is configured, so no diagnosis could be generated. No identification has been invented. Add a Gemini or OpenRouter API key and restart, or consult a local agricultural extension officer.', { crop: cropType, imageAssessed: false });
      statusForDb = 'unavailable';
    } else {
      const contentParts: ContentPart[] = [{ type: 'text', text: diseasePrompt({ crop: cropType, symptoms, language, hasImage: Boolean(validatedImage) }) }];
      if (validatedImage) contentParts.push({ type: 'image_url', image_url: { url: `data:${validatedImage.mime};base64,${validatedImage.base64}` } });

      let rawText: string;
      try {
        rawText = await chatCompletion([{ role: 'user', content: contentParts }], { vision: true, json: true, maxTokens: 3000, temperature: 0.2 });
      } catch (e) {
        // Save history with honest unavailable status, then rethrow for the client.
        run(
          `INSERT INTO diagnoses (id, user_id, crop_type, symptoms, image_path, image_mime, language, status, result_json, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
          diagnosisId,
          req.user!.id,
          cropType,
          symptoms,
          null,
          imageMime,
          language,
          'unavailable',
          JSON.stringify(emptyDiagnosis('unavailable', `AI analysis failed: ${(e as Error).message}`, { crop: cropType, imageAssessed: Boolean(validatedImage) })),
          nowIso(),
        );
        throw e;
      }

      const parsed = extractJson(rawText);
      diagnosis = parsed
        ? normalizeResult(parsed, { crop: cropType, imageAssessed: Boolean(validatedImage) })
        : { ...emptyDiagnosis('insufficient_evidence', 'The AI response could not be read reliably; no diagnosis has been invented. Try again with clearer photos or consult an extension officer.', { crop: cropType, imageAssessed: Boolean(validatedImage) }), source: 'ai' };
      statusForDb = diagnosis.status;
    }

    // Persist image (if any) + history
    if (validatedImage) {
      const dir = resolve(UPLOADS_DIR, 'diagnoses');
      const { mkdirSync } = await import('node:fs');
      mkdirSync(dir, { recursive: true });
      const fileName = `${diagnosisId}.${extFor[validatedImage.mime]}`;
      const abs = resolve(dir, fileName);
      await writeFile(abs, validatedImage.buffer);
      imagePath = abs;
    }

    run(
      `INSERT INTO diagnoses (id, user_id, crop_type, symptoms, image_path, image_mime, language, status, result_json, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      diagnosisId,
      req.user!.id,
      cropType,
      symptoms,
      imagePath,
      imageMime,
      language,
      statusForDb,
      JSON.stringify(diagnosis),
      nowIso(),
    );

    res.status(201).json({ id: diagnosisId, diagnosis });
  }),
);

diseaseRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const rows = all(
      'SELECT id, crop_type, symptoms, status, created_at, result_json, image_mime FROM diagnoses WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
      req.user!.id,
    ) as { result_json: string }[];
    const diagnoses = rows.map((r) => ({ ...r, diagnosis: safeParse(r.result_json) }));
    res.json({ diagnoses });
  }),
);

function safeParse(s: string): unknown {
  try { return JSON.parse(s); } catch { return null; }
}

diseaseRouter.get(
  '/:diagnosisId',
  asyncHandler(async (req, res) => {
    const row = one('SELECT * FROM diagnoses WHERE id = ? AND user_id = ?', String(req.params.diagnosisId), req.user!.id) as
      | { result_json: string; image_path: string | null; image_mime: string | null }
      | undefined;
    if (!row) {
      const err = new ValidationError('Diagnosis not found');
      err.status = 404;
      throw err;
    }
    res.json({ diagnosisRecord: { ...row, diagnosis: safeParse(row.result_json) } });
  }),
);

diseaseRouter.get(
  '/:diagnosisId/image',
  asyncHandler(async (req, res) => {
    const row = one('SELECT image_path, image_mime FROM diagnoses WHERE id = ? AND user_id = ?', String(req.params.diagnosisId), req.user!.id) as
      | { image_path: string | null; image_mime: string | null }
      | undefined;
    if (!row?.image_path) {
      const err = new ValidationError('No image for this diagnosis');
      err.status = 404;
      throw err;
    }
    // Safety: only serve files inside uploads dir
    const abs = resolve(row.image_path);
    if (!abs.startsWith(resolve(UPLOADS_DIR))) {
      const err = new ValidationError('Not found');
      err.status = 404;
      throw err;
    }
    const data = await readFile(abs);
    res.setHeader('Content-Type', row.image_mime ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(data);
  }),
);

diseaseRouter.delete(
  '/:diagnosisId',
  asyncHandler(async (req, res) => {
    const row = one('SELECT image_path FROM diagnoses WHERE id = ? AND user_id = ?', String(req.params.diagnosisId), req.user!.id) as
      | { image_path: string | null }
      | undefined;
    if (!row) {
      const err = new ValidationError('Diagnosis not found');
      err.status = 404;
      throw err;
    }
    run('DELETE FROM diagnoses WHERE id = ?', String(req.params.diagnosisId));
    res.json({ ok: true });
  }),
);

