import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const DATA_DIR = resolve(process.env.DATA_DIR ?? 'data');
export const UPLOADS_DIR = resolve(DATA_DIR, 'uploads');
const DB_PATH = process.env.DATABASE_PATH ?? resolve(DATA_DIR, 'agrimind.sqlite');

mkdirSync(dirname(DB_PATH), { recursive: true });
mkdirSync(UPLOADS_DIR, { recursive: true });

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (db) return db;
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

export function id(): string {
  return randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'farmer' CHECK (role IN ('farmer','professional','business','admin')),
      region TEXT,
      woreda TEXT,
      phone TEXT,
      language TEXT NOT NULL DEFAULT 'en',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS farms (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      zone TEXT,
      woreda TEXT,
      kebele TEXT,
      village TEXT,
      latitude REAL,
      longitude REAL,
      altitude_m REAL,
      land_size_hectares REAL NOT NULL,
      ownership TEXT,
      description TEXT,
      soil_type TEXT,
      soil_ph REAL,
      soil_organic_matter REAL,
      soil_notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_farms_user ON farms(user_id);

    CREATE TABLE IF NOT EXISTS crops (
      id TEXT PRIMARY KEY,
      farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      crop_type TEXT NOT NULL,
      variety TEXT,
      area_hectares REAL,
      planting_date TEXT,
      expected_harvest_date TEXT,
      season TEXT,
      status TEXT NOT NULL DEFAULT 'growing'
        CHECK (status IN ('planned','planted','growing','flowering','fruiting','harvested','failed','removed')),
      health TEXT NOT NULL DEFAULT 'unknown'
        CHECK (health IN ('healthy','monitoring','stressed','diseased','pests','nutrient_deficiency','water_stress','unknown')),
      health_notes TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crops_farm ON crops(farm_id);

    CREATE TABLE IF NOT EXISTS harvest_schedules (
      id TEXT PRIMARY KEY,
      farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
      scheduled_date TEXT NOT NULL,
      quantity_estimate REAL,
      unit TEXT,
      status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed','missed','cancelled')),
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_harvest_farm ON harvest_schedules(farm_id);
    CREATE INDEX IF NOT EXISTS idx_harvest_date ON harvest_schedules(scheduled_date);

    CREATE TABLE IF NOT EXISTS irrigation_records (
      id TEXT PRIMARY KEY,
      farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
      irrigation_date TEXT NOT NULL,
      method TEXT,
      amount_mm REAL,
      duration_minutes REAL,
      source TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_irrigation_farm ON irrigation_records(farm_id);
    CREATE INDEX IF NOT EXISTS idx_irrigation_date ON irrigation_records(irrigation_date);

    CREATE TABLE IF NOT EXISTS fertilizer_records (
      id TEXT PRIMARY KEY,
      farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
      applied_date TEXT NOT NULL,
      fertilizer_type TEXT NOT NULL,
      quantity_kg_per_hectare REAL,
      total_quantity_kg REAL,
      application_method TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_fertilizer_farm ON fertilizer_records(farm_id);

    CREATE TABLE IF NOT EXISTS farm_activities (
      id TEXT PRIMARY KEY,
      farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      activity_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_activities_farm ON farm_activities(farm_id);
    CREATE INDEX IF NOT EXISTS idx_activities_date ON farm_activities(activity_date);

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);

    CREATE TABLE IF NOT EXISTS diagnoses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      crop_type TEXT,
      symptoms TEXT,
      image_path TEXT,
      image_mime TEXT,
      language TEXT NOT NULL DEFAULT 'en',
      status TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_diagnoses_user ON diagnoses(user_id);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN (
        'weather_alert','schedule','irrigation','crop_health','ai_recommendation','marketplace','system'
      )),
      title TEXT NOT NULL,
      body TEXT,
      link TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      dedupe_key TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_dedupe ON notifications(user_id, dedupe_key);

    CREATE TABLE IF NOT EXISTS marketplace_listings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'ETB',
      unit TEXT,
      quantity REAL,
      region TEXT,
      location TEXT,
      image_url TEXT,
      contact_phone TEXT,
      contact_email TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','sold','withdrawn','removed')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_listings_user ON marketplace_listings(user_id);
    CREATE INDEX IF NOT EXISTS idx_listings_category ON marketplace_listings(category);
    CREATE INDEX IF NOT EXISTS idx_listings_status ON marketplace_listings(status);

    CREATE TABLE IF NOT EXISTS marketplace_inquiries (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
      from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_inquiries_listing ON marketplace_inquiries(listing_id);

    CREATE TABLE IF NOT EXISTS market_prices (
      id TEXT PRIMARY KEY,
      crop TEXT NOT NULL,
      region TEXT NOT NULL,
      market TEXT,
      price_per_unit REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'quintal',
      currency TEXT NOT NULL DEFAULT 'ETB',
      price_date TEXT NOT NULL,
      source TEXT,
      verification_status TEXT NOT NULL DEFAULT 'manual'
        CHECK (verification_status IN ('verified','manual','estimated','reported')),
      recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      notes TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_prices_crop ON market_prices(crop);
    CREATE INDEX IF NOT EXISTS idx_prices_region ON market_prices(region);
    CREATE INDEX IF NOT EXISTS idx_prices_date ON market_prices(price_date);

    CREATE TABLE IF NOT EXISTS content (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      title_am TEXT,
      body TEXT NOT NULL,
      body_am TEXT,
      category TEXT NOT NULL DEFAULT 'guide',
      author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      published INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- ---------------- MasAI Pre-Prediction Farming (merged) -----------------
    CREATE TABLE IF NOT EXISTS prepredict_crops (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      variety TEXT,
      field_name TEXT,
      area_sqm REAL,
      planted_at TEXT NOT NULL,
      expected_days INTEGER NOT NULL,
      planting_notes TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','harvested','failed')),
      plan_json TEXT NOT NULL,
      plan_source TEXT NOT NULL DEFAULT 'local',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_prepredict_crops_user ON prepredict_crops(user_id);

    CREATE TABLE IF NOT EXISTS prepredict_records (
      id TEXT PRIMARY KEY,
      crop_id TEXT NOT NULL REFERENCES prepredict_crops(id) ON DELETE CASCADE,
      record_date TEXT NOT NULL,
      water_liters REAL,
      growth_cm REAL,
      leaf_colour TEXT,
      soil_moisture TEXT,
      pests_seen TEXT,
      notes TEXT,
      photo_url TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (crop_id, record_date)
    );
    CREATE INDEX IF NOT EXISTS idx_prepredict_records_crop ON prepredict_records(crop_id, record_date);

    CREATE TABLE IF NOT EXISTS prepredict_assessments (
      id TEXT PRIMARY KEY,
      crop_id TEXT NOT NULL REFERENCES prepredict_crops(id) ON DELETE CASCADE,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      health_score INTEGER NOT NULL,
      condition_label TEXT NOT NULL,
      category TEXT NOT NULL,
      damage_percent INTEGER NOT NULL DEFAULT 0,
      risk_level TEXT NOT NULL,
      summary TEXT NOT NULL,
      findings_json TEXT NOT NULL DEFAULT '[]',
      actions_json TEXT NOT NULL DEFAULT '[]',
      diagnosis_json TEXT NOT NULL DEFAULT '[]',
      predicted_harvest TEXT,
      report_updates_json TEXT NOT NULL DEFAULT '[]',
      model TEXT NOT NULL DEFAULT 'local',
      photo_url TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_prepredict_assessments_crop ON prepredict_assessments(crop_id, created_at);

    CREATE TABLE IF NOT EXISTS prepredict_scans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      crop_id TEXT REFERENCES prepredict_crops(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      detected_crop TEXT NOT NULL,
      health_score INTEGER NOT NULL,
      damage_percent INTEGER NOT NULL,
      category TEXT NOT NULL,
      condition_label TEXT NOT NULL,
      summary TEXT NOT NULL,
      stage_note TEXT,
      urgency TEXT,
      findings_json TEXT NOT NULL DEFAULT '[]',
      actions_json TEXT NOT NULL DEFAULT '[]',
      diagnosis_json TEXT NOT NULL DEFAULT '[]',
      photo_url TEXT,
      model TEXT NOT NULL DEFAULT 'ai'
    );
    CREATE INDEX IF NOT EXISTS idx_prepredict_scans_user ON prepredict_scans(user_id, created_at);

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      entity TEXT,
      entity_id TEXT,
      detail TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Lightweight column migrations for existing databases
  addColumnIfMissing(db, 'farms', 'soil_type', 'TEXT');
  addColumnIfMissing(db, 'farms', 'soil_ph', 'REAL');
  addColumnIfMissing(db, 'farms', 'soil_organic_matter', 'REAL');
  addColumnIfMissing(db, 'farms', 'soil_notes', 'TEXT');
}

function addColumnIfMissing(db: DatabaseSync, table: string, column: string, type: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

export function audit(userId: string | null, action: string, entity?: string, entityId?: string, detail?: string): void {
  try {
    getDb()
      .prepare('INSERT INTO audit_log (id, user_id, action, entity, entity_id, detail, created_at) VALUES (?,?,?,?,?,?,?)')
      .run(id(), userId, action, entity ?? null, entityId ?? null, detail ?? null, nowIso());
  } catch {
    /* audit must never break requests */
  }
}

export function getSetting(key: string, fallback = ''): string {
  const row = getDb().prepare('SELECT value FROM system_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? fallback;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO system_settings (key, value, updated_at) VALUES (?,?,?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(key, value, nowIso());
}

// ---- query helpers -------------------------------------------------------
export type Row = Record<string, unknown>;
type BindValue = string | number | null;

function bind(v: unknown): BindValue {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'bigint') return Number(v);
  if (Array.isArray(v)) return v.join(',');
  return String(v);
}

export function all(sql: string, ...params: unknown[]): Row[] {
  return getDb().prepare(sql).all(...params.map(bind)) as Row[];
}

export function one(sql: string, ...params: unknown[]): Row | undefined {
  return getDb().prepare(sql).get(...params.map(bind)) as Row | undefined;
}

export function run(sql: string, ...params: unknown[]): void {
  getDb().prepare(sql).run(...params.map(bind));
}

export function closeDb(): void {
  try { db?.close(); } catch { /* ignore */ }
  db = null;
}
