import { Router } from 'express';
import { all, one } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { currentSeason, regionInfo } from '../ethiopia.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const today = new Date().toISOString().slice(0, 10);
    const in30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const farmCount = (one('SELECT COUNT(*) AS c FROM farms WHERE user_id = ?', userId) as { c: number }).c;
    const totalLand = (one('SELECT COALESCE(SUM(land_size_hectares),0) AS s FROM farms WHERE user_id = ?', userId) as { s: number }).s;

    const activeCrops = all(
      `SELECT c.*, f.name AS farm_name FROM crops c JOIN farms f ON f.id = c.farm_id
       WHERE f.user_id = ? AND c.status NOT IN ('harvested','removed','failed') ORDER BY c.created_at DESC LIMIT 50`,
      userId,
    );
    const healthBreakdown = all(
      `SELECT c.health, COUNT(*) AS count FROM crops c JOIN farms f ON f.id = c.farm_id
       WHERE f.user_id = ? AND c.status NOT IN ('harvested','removed','failed') GROUP BY c.health`,
      userId,
    );
    const cropBreakdown = all(
      `SELECT c.crop_type AS name, COUNT(*) AS count FROM crops c JOIN farms f ON f.id = c.farm_id
       WHERE f.user_id = ? AND c.status NOT IN ('harvested','removed','failed') GROUP BY c.crop_type ORDER BY count DESC LIMIT 10`,
      userId,
    );

    const recentActivities = all(
      `SELECT a.*, f.name AS farm_name FROM farm_activities a JOIN farms f ON f.id = a.farm_id
       WHERE f.user_id = ? ORDER BY a.activity_date DESC, a.created_at DESC LIMIT 12`,
      userId,
    );

    // Activity timeline last 12 weeks grouped by week
    const activityTrend = all(
      `SELECT substr(a.activity_date,1,10) AS date FROM farm_activities a JOIN farms f ON f.id = a.farm_id
       WHERE f.user_id = ? AND a.activity_date >= ? ORDER BY a.activity_date ASC`,
      userId,
      new Date(Date.now() - 84 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    ).map((r) => (r as { date: string }).date);

    const upcomingHarvest = all(
      `SELECT h.*, f.name AS farm_name, c.crop_type FROM harvest_schedules h
       JOIN farms f ON f.id = h.farm_id LEFT JOIN crops c ON c.id = h.crop_id
       WHERE f.user_id = ? AND h.status = 'planned' AND h.scheduled_date >= ? AND h.scheduled_date <= ?
       ORDER BY h.scheduled_date ASC LIMIT 8`,
      userId,
      today,
      in30,
    );

    const notificationsUnread = (one('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read = 0', userId) as { c: number }).c;
    const recentNotifications = all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 6', userId);

    // Market updates
    const marketUpdates = all(
      `SELECT * FROM market_prices ORDER BY price_date DESC, created_at DESC LIMIT 8`,
    );
    const marketplaceRecent = all(
      `SELECT m.id, m.title, m.price, m.currency, m.unit, m.category, m.region, m.created_at
       FROM marketplace_listings m WHERE m.status = 'active' ORDER BY m.created_at DESC LIMIT 6`,
    );

    const farms = all('SELECT id, name, region FROM farms WHERE user_id = ?', userId) as { id: string; name: string; region: string }[];
    const regionName = req.user!.region ?? farms[0]?.region ?? null;
    const region = regionInfo(regionName ?? '');
    const season = currentSeason();

    res.json({
      user: { name: req.user!.name, region: regionName, role: req.user!.role },
      farmOverview: { farmCount, totalLandHectares: totalLand, region: regionName, regionInfo: region ?? null },
      activeCrops,
      healthBreakdown,
      cropBreakdown,
      recentActivities,
      activityTrend,
      upcomingHarvest,
      notificationsUnread,
      recentNotifications,
      marketUpdates,
      marketplaceRecent,
      seasonalInsights: { season, region: regionName },
      seasonKey: season.key,
    });
  }),
);
