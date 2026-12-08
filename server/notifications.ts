import { id, nowIso, one, run, all } from './db.js';
import { getWeather } from './weather.js';
import { currentSeason, seasonalRecommendations } from './ethiopia.js';

export type NotificationType =
  | 'weather_alert'
  | 'schedule'
  | 'irrigation'
  | 'crop_health'
  | 'ai_recommendation'
  | 'marketplace'
  | 'system';

export function notify(opts: {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  dedupeKey?: string;
}): void {
  if (opts.dedupeKey) {
    const existing = one('SELECT id FROM notifications WHERE user_id = ? AND dedupe_key = ?', opts.userId, opts.dedupeKey);
    if (existing) return;
  }
  run(
    `INSERT INTO notifications (id, user_id, type, title, body, link, read, created_at, dedupe_key)
     VALUES (?,?,?,?,?,?,0,?,?)`,
    id(),
    opts.userId,
    opts.type,
    opts.title,
    opts.body ?? null,
    opts.link ?? null,
    nowIso(),
    opts.dedupeKey ?? null,
  );
}

const todayKey = () => new Date().toISOString().slice(0, 10);

/** Run scheduled checks for one user. Safe to call repeatedly; dedupe keys prevent duplicates. */
export async function runChecks(userId: string): Promise<{ created: number }> {
  let createdBefore = 0;
  const countCreated = () => {
    const row = one('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ?', userId) as { c: number };
    return row.c;
  };
  createdBefore = countCreated();
  const day = todayKey();

  interface FarmRow {
    id: string;
    name: string;
    region: string | null;
    latitude: number | null;
    longitude: number | null;
  }
  const farms = all('SELECT id, name, region, latitude, longitude FROM farms WHERE user_id = ?', userId) as unknown as FarmRow[];

  // --- Farming schedules: harvest schedules + crop harvest dates -----------
  const in7 = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const schedules = all(
    `SELECT hs.id, hs.scheduled_date, hs.farm_id, f.name AS farm_name, c.crop_type
     FROM harvest_schedules hs
     JOIN farms f ON f.id = hs.farm_id
     LEFT JOIN crops c ON c.id = hs.crop_id
     WHERE hs.farm_id IN (SELECT id FROM farms WHERE user_id = ?)
       AND hs.status = 'planned' AND hs.scheduled_date BETWEEN ? AND ?`,
    userId,
    day,
    in7,
  ) as { id: string; scheduled_date: string; farm_id: string; farm_name: string; crop_type: string | null }[];
  for (const s of schedules) {
    notify({
      userId,
      type: 'schedule',
      title: `Harvest scheduled: ${s.crop_type ?? 'crop'}`,
      body: `Harvest on ${s.farm_name} is scheduled for ${s.scheduled_date}. Prepare equipment, labor, drying and storage.`,
      link: `/farms/${s.farm_id}`,
      dedupeKey: `schedule:harvest:${s.id}:${day}`,
    });
  }

  const cropHarvests = all(
    `SELECT c.id, c.crop_type, c.expected_harvest_date, c.farm_id, f.name AS farm_name
     FROM crops c JOIN farms f ON f.id = c.farm_id
     WHERE f.user_id = ? AND c.expected_harvest_date BETWEEN ? AND ?
       AND c.status IN ('planted','growing','flowering','fruiting')`,
    userId,
    day,
    in7,
  ) as { id: string; crop_type: string; expected_harvest_date: string; farm_id: string; farm_name: string }[];
  for (const c of cropHarvests) {
    notify({
      userId,
      type: 'schedule',
      title: `Expected harvest approaching: ${c.crop_type}`,
      body: `${c.crop_type} on ${c.farm_name} has expected harvest ${c.expected_harvest_date}.`,
      link: `/farms/${c.farm_id}`,
      dedupeKey: `schedule:crop:${c.id}:${day}`,
    });
  }

  // --- Crop health ----------------------------------------------------------
  const unhealthy = all(
    `SELECT c.id, c.crop_type, c.health, c.health_notes, c.farm_id, f.name AS farm_name
     FROM crops c JOIN farms f ON f.id = c.farm_id
     WHERE f.user_id = ? AND c.health NOT IN ('healthy','unknown') AND c.status NOT IN ('harvested','removed','failed')`,
    userId,
  ) as { id: string; crop_type: string; health: string; health_notes: string | null; farm_id: string; farm_name: string }[];
  for (const c of unhealthy) {
    notify({
      userId,
      type: 'crop_health',
      title: `Crop health: ${c.crop_type} — ${c.health.replace(/_/g, ' ')}`,
      body: c.health_notes ?? `Inspect ${c.crop_type} on ${c.farm_name}; scouting and corrective action recommended.`,
      link: `/farms/${c.farm_id}`,
      dedupeKey: `health:${c.id}:${day}`,
    });
  }

  // --- Weather alerts + irrigation per farm ---------------------------------
  const activeCrops = all(
    `SELECT c.crop_type, c.farm_id FROM crops c
     WHERE c.farm_id IN (SELECT id FROM farms WHERE user_id = ?) AND c.status NOT IN ('harvested','removed','failed')`,
    userId,
  ) as { crop_type: string; farm_id: string }[];

  for (const farm of farms) {
    if (farm.latitude === null || farm.longitude === null) continue;
    try {
      const weather = await getWeather(farm.latitude, farm.longitude);
      for (const alert of weather.alerts.filter((a) => a.severity !== 'info').slice(0, 4)) {
        notify({
          userId,
          type: 'weather_alert',
          title: `${farm.name}: ${alert.title}`,
          body: alert.detail,
          link: `/weather?farmId=${farm.id}`,
          dedupeKey: `weather:${farm.id}:${alert.type}:${alert.date ?? day}:${day}`,
        });
      }
      // Irrigation reminder if recommended and no irrigation recorded recently
      if (weather.irrigation.action === 'irrigate') {
        const recent = one(
          `SELECT id FROM irrigation_records WHERE farm_id = ? AND irrigation_date >= ?`,
          farm.id,
          new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        );
        if (!recent) {
          notify({
            userId,
            type: 'irrigation',
            title: `${farm.name}: irrigation recommended`,
            body: weather.irrigation.reason + ' ' + weather.irrigation.suggestion,
            link: `/farms/${farm.id}`,
            dedupeKey: `irrigation:${farm.id}:${day}`,
          });
        }
      }
    } catch {
      /* weather unavailable; skip honestly */
    }
  }

  // --- MasAI Pre-Prediction Farming checks -----------------------------------
  try {
    const { buildCropView } = await import('./masai/service.js');
    const ppCrops = all(
      `SELECT * FROM prepredict_crops WHERE user_id = ? AND status = 'active'`,
      userId,
    );
    const todayLocal = new Date().toISOString().slice(0, 10); // refined inside buildCropView
    for (const crop of ppCrops as Record<string, unknown>[]) {
      const cropId = String(crop.id);
      const cropName = String(crop.name ?? 'crop');
      type PpView = { prediction?: { recordStats?: { missingToday?: boolean; streakMissed?: number }; healthScore?: number; damagePercent?: number; harvestDelayDays?: number; daysToHarvest?: number; recordPenalty?: number; isOverdue?: boolean; overdueDays?: number } };
      let view: PpView | null = null;
      try { view = buildCropView(crop as never, { includeRecords: false }) as PpView; } catch { view = null; }
      const prediction = view?.prediction ?? {};
      const recordStats = prediction.recordStats ?? {};
      const link = `/pre-prediction/${cropId}`;

      if (recordStats.missingToday) {
        notify({
          userId, type: 'schedule', title: `No record logged for ${cropName} today`,
          body: `The model treats today as unverified. Every blank day lowers the health estimate.${(recordStats.streakMissed ?? 0) >= 2 ? ` ${recordStats.streakMissed} consecutive days missing.` : ''} Add today's record; check the system.`,
          link, dedupeKey: `prepredict:missing:${cropId}:${day}`,
        });
      }
      const healthScore = Number(prediction.healthScore ?? 100);
      if (healthScore < 60 && !recordStats.missingToday) {
        notify({
          userId, type: 'crop_health', title: `${cropName}: predicted health ${healthScore}/100`,
          body: `Pre-prediction model projects ${Number(prediction.damagePercent ?? 0)}% damage and a ${Number(prediction.harvestDelayDays ?? 0)}-day harvest delay if nothing changes. Scan a photo and act on findings.`,
          link, dedupeKey: `prepredict:health:${cropId}:${day}`,
        });
      }
      const daysToHarvest = Number(prediction.daysToHarvest ?? 99);
      if (daysToHarvest >= 0 && daysToHarvest <= 5) {
        notify({ userId, type: 'schedule', title: `${cropName}: harvest window opens in ${daysToHarvest} day${daysToHarvest === 1 ? '' : 's'}`, body: 'Check ripeness signs daily from now. Prepare labour and storage.', link, dedupeKey: `prepredict:harvest:${cropId}:${day}` });
      }
      if (prediction.isOverdue) {
        notify({ userId, type: 'schedule', title: `${cropName}: ${Number(prediction.overdueDays ?? 0)} days past expected harvest`, body: 'Inspect for ripeness before quality drops.', link, dedupeKey: `prepredict:overdue:${cropId}:${day}` });
      }
    }
    void todayLocal;
  } catch { /* pre-prediction tables optional; skip honestly */ }

  // --- AI / seasonal recommendation (clearly labeled) -----------------------
  // --- AI / seasonal recommendation (clearly labeled) -----------------------
  const season = currentSeason();
  const recs = seasonalRecommendations({
    crops: activeCrops.map((c) => c.crop_type),
    region: farms.find((f) => f.region)?.region ?? undefined,
  });
  const first = recs[0];
  if (first) {
    notify({
      userId,
      type: 'ai_recommendation',
      title: `${season.name}: ${first.title}`,
      body: `${first.body} (Seasonal guidance; verify with local extension.)`,
      link: '/dashboard',
      dedupeKey: `recommendation:${season.key}:${day}`,
    });
  }

  const createdAfter = countCreated();
  return { created: Math.max(0, createdAfter - createdBefore) };
}
