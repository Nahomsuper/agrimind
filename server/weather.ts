// Real weather from Open-Meteo (free, no API key). Never fabricate weather.
// If OPENWEATHER_API_KEY / WEATHER_API_URL are configured we still use Open-Meteo
// unless WEATHER_PROVIDER=openweather is set; see README.

export class WeatherError extends Error {
  code: 'network' | 'provider' | 'invalid_response';
  constructor(code: WeatherError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

export const WMO_CONDITIONS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Freezing drizzle',
  57: 'Freezing drizzle',
  61: 'Light rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Freezing rain',
  71: 'Light snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Light showers',
  81: 'Moderate showers',
  82: 'Violent showers',
  85: 'Snow showers',
  86: 'Snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Thunderstorm with hail',
};

export function conditionFor(code: number): string {
  return WMO_CONDITIONS[code] ?? 'Unknown';
}

export interface DailyWeather {
  date: string;
  maxTemp: number | null;
  minTemp: number | null;
  precipitationSum: number | null;
  weatherCode: number | null;
  condition: string;
  maxWindSpeed: number | null;
}

export interface AgriculturalAlert {
  type:
    | 'heavy_rain'
    | 'rain_forecast'
    | 'dry_spell'
    | 'heat'
    | 'frost'
    | 'wind'
    | 'disease_pressure'
    | 'thunderstorm';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  /** Date the alert applies to, when known */
  date?: string;
}

export interface IrrigationRecommendation {
  action: 'irrigate' | 'reduce' | 'delay' | 'monitor';
  title: string;
  reason: string;
  /** Suggested water depth guidance, not a fabricated measurement */
  suggestion: string;
}

export interface WeatherReport {
  location: { latitude: number; longitude: number; timezone: string | null };
  current: {
    time: string;
    temperature: number | null;
    humidity: number | null;
    precipitation: number | null;
    weatherCode: number | null;
    condition: string;
    windSpeed: number | null;
  };
  daily: DailyWeather[];
  alerts: AgriculturalAlert[];
  irrigation: IrrigationRecommendation;
  source: 'open-meteo';
  sourceUrl: string;
  fetchedAt: string;
}

const cache = new Map<string, { at: number; data: WeatherReport }>();
const CACHE_MS = 10 * 60 * 1000;

export async function getWeather(latitude: number, longitude: number): Promise<WeatherReport> {
  const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data;

  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',
    daily: 'precipitation_sum,temperature_2m_max,temperature_2m_min,weather_code,wind_speed_10m_max',
    timezone: 'auto',
    forecast_days: '7',
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params}`;

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new WeatherError('network', `Could not reach weather service: ${(e as Error).message}`);
  }
  if (!res.ok) throw new WeatherError('provider', `Weather service error (${res.status}).`);
  let payload: unknown;
  try {
    payload = await res.json();
  } catch {
    throw new WeatherError('invalid_response', 'Weather service returned invalid data.');
  }

  const p = payload as {
    current?: {
      time?: string;
      temperature_2m?: number;
      relative_humidity_2m?: number;
      precipitation?: number;
      weather_code?: number;
      wind_speed_10m?: number;
    };
    daily?: {
      time?: string[];
      precipitation_sum?: (number | null)[];
      temperature_2m_max?: (number | null)[];
      temperature_2m_min?: (number | null)[];
      weather_code?: (number | null)[];
      wind_speed_10m_max?: (number | null)[];
    };
    timezone?: string;
  };

  const dailyRaw = p.daily ?? {};
  const times = dailyRaw.time ?? [];
  const daily: DailyWeather[] = times.map((date, i) => {
    const code = dailyRaw.weather_code?.[i] ?? null;
    return {
      date,
      maxTemp: dailyRaw.temperature_2m_max?.[i] ?? null,
      minTemp: dailyRaw.temperature_2m_min?.[i] ?? null,
      precipitationSum: dailyRaw.precipitation_sum?.[i] ?? null,
      weatherCode: code,
      condition: code === null ? 'Unknown' : conditionFor(code),
      maxWindSpeed: dailyRaw.wind_speed_10m_max?.[i] ?? null,
    };
  });

  const currentCode = p.current?.weather_code ?? null;
  const current = {
    time: p.current?.time ?? new Date().toISOString(),
    temperature: p.current?.temperature_2m ?? null,
    humidity: p.current?.relative_humidity_2m ?? null,
    precipitation: p.current?.precipitation ?? null,
    weatherCode: currentCode,
    condition: currentCode === null ? 'Unknown' : conditionFor(currentCode),
    windSpeed: p.current?.wind_speed_10m ?? null,
  };

  const report: WeatherReport = {
    location: { latitude, longitude, timezone: p.timezone ?? null },
    current,
    daily,
    alerts: deriveAlerts(current, daily),
    irrigation: assessIrrigation(daily, current.temperature),
    source: 'open-meteo',
    sourceUrl: 'https://open-meteo.com',
    fetchedAt: new Date().toISOString(),
  };
  cache.set(key, { at: Date.now(), data: report });
  return report;
}

function deriveAlerts(current: WeatherReport['current'], daily: DailyWeather[]): AgriculturalAlert[] {
  const alerts: AgriculturalAlert[] = [];
  const next3 = daily.slice(0, 3);
  const next7 = daily.slice(0, 7);

  for (const d of daily) {
    const rain = d.precipitationSum ?? 0;
    if (rain >= 50) {
      alerts.push({
        type: 'heavy_rain',
        severity: 'critical',
        title: 'Heavy rainfall expected',
        detail: `Forecast rainfall of ${rain.toFixed(1)} mm on ${d.date}. Clear drainage, protect seedlings and harvested produce, avoid field operations on wet soil, and scout for waterlogging and fungal disease.`,
        date: d.date,
      });
    } else if (rain >= 25) {
      alerts.push({
        type: 'heavy_rain',
        severity: 'warning',
        title: 'Significant rainfall expected',
        detail: `Forecast rainfall of ${rain.toFixed(1)} mm on ${d.date}. Check drainage and delay irrigation.`,
        date: d.date,
      });
    }
    if (d.weatherCode !== null && d.weatherCode >= 95) {
      alerts.push({
        type: 'thunderstorm',
        severity: 'warning',
        title: 'Thunderstorms forecast',
        detail: `Thunderstorms forecast for ${d.date}. Secure equipment, protect workers, avoid spraying, and check field drainage afterward.`,
        date: d.date,
      });
    }
    if (d.minTemp !== null && d.minTemp <= 4) {
      alerts.push({
        type: 'frost',
        severity: d.minTemp <= 0 ? 'critical' : 'warning',
        title: 'Low temperature / frost risk',
        detail: `Minimum ${d.minTemp.toFixed(1)}°C forecast on ${d.date}. Protect nurseries and sensitive seedlings; consider harvesting exposed produce; avoid irrigation late in the evening.`,
        date: d.date,
      });
    }
    if (d.maxTemp !== null && d.maxTemp >= 32) {
      alerts.push({
        type: 'heat',
        severity: d.maxTemp >= 35 ? 'critical' : 'warning',
        title: 'High temperature',
        detail: `Maximum ${d.maxTemp.toFixed(1)}°C forecast on ${d.date}. Increase irrigation checks, irrigate in early morning or evening, shade nurseries, and protect workers.`,
        date: d.date,
      });
    }
    if ((d.maxWindSpeed ?? 0) >= 40) {
      alerts.push({
        type: 'wind',
        severity: 'warning',
        title: 'Strong winds',
        detail: `Winds up to ${(d.maxWindSpeed ?? 0).toFixed(0)} km/h forecast on ${d.date}. Secure stakes, shade nets and equipment; delay spraying.`,
        date: d.date,
      });
    }
  }

  const rainNext3 = next3.reduce((s, d) => s + (d.precipitationSum ?? 0), 0);
  const rainNext7 = next7.reduce((s, d) => s + (d.precipitationSum ?? 0), 0);
  if (rainNext7 < 3 && daily.length >= 5) {
    alerts.push({
      type: 'dry_spell',
      severity: 'warning',
      title: 'Dry spell in forecast',
      detail: `Only ${rainNext7.toFixed(1)} mm of rain forecast over the next 7 days. Consider irrigation scheduling, mulching, and checking water sources.`,
    });
  } else if (rainNext3 < 3 && rainNext7 < 10) {
    alerts.push({ type: 'dry_spell', severity: 'info', title: 'Dry period ahead', detail: 'Little rain in the first half of the forecast; monitor soil moisture.' });
  }

  if ((current.humidity ?? 0) >= 80 && (current.temperature ?? 0) >= 18) {
    alerts.push({
      type: 'disease_pressure',
      severity: 'info',
      title: 'Elevated fungal disease pressure',
      detail: 'Warm, humid conditions favor fungal and bacterial diseases. Scout leaves, improve airflow, avoid overhead irrigation, and remove infected material.',
    });
  }

  // De-duplicate by type+title+date keeping highest severity
  const seen = new Map<string, AgriculturalAlert>();
  const rank = { info: 0, warning: 1, critical: 2 };
  for (const a of alerts) {
    const k = `${a.type}|${a.title}|${a.date ?? ''}`;
    const existing = seen.get(k);
    if (!existing || rank[a.severity] > rank[existing.severity]) seen.set(k, a);
  }
  return [...seen.values()].slice(0, 12);
}

export function assessIrrigation(daily: DailyWeather[], currentTemp: number | null): IrrigationRecommendation {
  const rain3 = daily.slice(0, 3).reduce((s, d) => s + (d.precipitationSum ?? 0), 0);
  const rain7 = daily.slice(0, 7).reduce((s, d) => s + (d.precipitationSum ?? 0), 0);
  const maxTemps = daily.slice(0, 3).map((d) => d.maxTemp ?? currentTemp ?? 0);
  const avgMax = maxTemps.length ? maxTemps.reduce((a, b) => a + b, 0) / maxTemps.length : currentTemp ?? 0;

  if (rain3 >= 25) {
    return {
      action: 'delay',
      title: 'Delay irrigation',
      reason: `Forecast rainfall totals ${rain3.toFixed(1)} mm over the next 3 days. Skip irrigation and verify drainage to avoid waterlogging.`,
      suggestion: 'Do not irrigate until soil moisture at root depth has dropped; check field drainage.',
    };
  }
  if (rain3 >= 10) {
    return {
      action: 'reduce',
      title: 'Reduce irrigation',
      reason: `Forecast rainfall totals ${rain3.toFixed(1)} mm over the next 3 days. Reduce irrigation volumes and re-check soil moisture.`,
      suggestion: 'Apply less water per event; reassess after rainfall.',
    };
  }
  if (rain7 < 3 && avgMax >= 25) {
    return {
      action: 'irrigate',
      title: 'Irrigation recommended',
      reason: `Little rain (${rain7.toFixed(1)} mm over 7 days) with warm temperatures (3-day average high ${avgMax.toFixed(1)}°C). Crops at root depth likely need water.`,
      suggestion: 'Check soil moisture 10–15 cm deep; irrigate in early morning or evening; apply water at crop root zone. Crop-specific needs vary.',
    };
  }
  if (avgMax >= 32 && rain3 < 3) {
    return {
      action: 'irrigate',
      title: 'Heat irrigation check',
      reason: `High temperatures (3-day average high ${avgMax.toFixed(1)}°C) and little rain. Verify soil moisture and irrigate if dry.`,
      suggestion: 'Short, frequent irrigation in cool hours; mulch to reduce evaporation.',
    };
  }
  return {
    action: 'monitor',
    title: 'Monitor soil moisture',
    reason: 'Forecast does not show strong rainfall or drought pressure. Check soil moisture before irrigating.',
    suggestion: 'Irrigate only when root-zone soil is drying; avoid routine irrigation.',
  };
}
