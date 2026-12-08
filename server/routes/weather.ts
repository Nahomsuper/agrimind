import { Router } from 'express';
import { one } from '../db.js';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { getWeather } from '../weather.js';
import { regionInfo, REGIONS } from '../ethiopia.js';
import { ValidationError } from '../validation.js';

export const weatherRouter = Router();
weatherRouter.use(requireAuth);

/** GET /api/weather/regions — real region reference + coordinates for choosing a location. */
weatherRouter.get('/regions', (_req, res) => {
  res.json({ regions: REGIONS });
});

weatherRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const farmId = typeof req.query.farmId === 'string' ? req.query.farmId : null;
    const regionName = typeof req.query.region === 'string' ? req.query.region : null;

    let latitude: number | null = null;
    let longitude: number | null = null;
    let locationName: string | null = null;

    if (typeof req.query.latitude === 'string' && typeof req.query.longitude === 'string') {
      latitude = Number(req.query.latitude);
      longitude = Number(req.query.longitude);
      locationName = typeof req.query.name === 'string' ? req.query.name : null;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new ValidationError('Invalid coordinates');
      if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) throw new ValidationError('Coordinates out of range');
    } else if (farmId) {
      const farm = one(
        'SELECT name, region, latitude, longitude FROM farms WHERE id = ? AND user_id = ?',
        farmId,
        req.user!.id,
      ) as { name: string; region: string; latitude: number | null; longitude: number | null } | undefined;
      if (!farm) {
        const err = new ValidationError('Farm not found');
        err.status = 404;
        throw err;
      }
      locationName = farm.name;
      if (farm.latitude !== null && farm.longitude !== null) {
        latitude = farm.latitude;
        longitude = farm.longitude;
      } else {
        const region = regionInfo(farm.region);
        if (region) { latitude = region.latitude; longitude = region.longitude; locationName = `${farm.name} (${region.capital})`; }
      }
      if (latitude === null || longitude === null) throw new ValidationError('Farm has no location. Add coordinates or choose a region.');
    } else if (regionName) {
      const region = regionInfo(regionName);
      if (!region) throw new ValidationError('Unknown region', { region: 'invalid' });
      latitude = region.latitude;
      longitude = region.longitude;
      locationName = region.capital;
    } else {
      // Default: user's first farm with coordinates, else their region, else Addis Ababa
      const farm = one(
        `SELECT name, region, latitude, longitude FROM farms WHERE user_id = ? ORDER BY created_at ASC LIMIT 1`,
        req.user!.id,
      ) as { name: string; region: string; latitude: number | null; longitude: number | null } | undefined;
      if (farm) {
        locationName = farm.name;
        if (farm.latitude !== null && farm.longitude !== null) { latitude = farm.latitude; longitude = farm.longitude; }
        else {
          const region = regionInfo(farm.region);
          if (region) { latitude = region.latitude; longitude = region.longitude; locationName = region.capital; }
        }
      }
      if (latitude === null || longitude === null) {
        const userRegion = req.user!.region;
        const region = userRegion ? regionInfo(userRegion) : regionInfo('Addis Ababa');
        if (region) { latitude = region.latitude; longitude = region.longitude; locationName = region.capital; }
      }
    }

    if (latitude === null || longitude === null) throw new ValidationError('No location available. Add a farm or choose a region.');

    const weather = await getWeather(latitude, longitude);
    res.json({ ...weather, locationName });
  }),
);
