import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CloudRain, Droplets, Thermometer, Wind, Cloud, Sun, CloudSun, AlertTriangle, Droplet, RefreshCw, MapPin } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Select, Skeleton } from '../components/ui';
import { fmtNum, fmtDate } from '../lib/format';
import type { WeatherReport, Farm } from '../lib/types';

interface RegionOption { name: string; capital: string; latitude: number; longitude: number }

function icon(code: number | null, className = 'h-5 w-5') {
  if (code === null) return <Cloud className={className} />;
  if (code === 0) return <Sun className={className} />;
  if (code <= 3) return <CloudSun className={className} />;
  if (code >= 51 && code <= 67) return <CloudRain className={className} />;
  if (code >= 80 && code <= 99) return <CloudRain className={className} />;
  return <Cloud className={className} />;
}

const severityTone = { info: 'info', warning: 'warning', critical: 'danger' } as const;
const irrigationTone = { irrigate: 'info', reduce: 'warning', delay: 'warning', monitor: 'success' } as const;

export default function Weather() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [source, setSource] = useState<'farm' | 'region' | 'coords'>('farm');
  const [farmId, setFarmId] = useState(params.get('farmId') ?? '');
  const [region, setRegion] = useState(params.get('region') ?? '');

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      let query = '';
      if (source === 'farm' && farmId) query = `farmId=${farmId}`;
      else if (source === 'region' && region) query = `region=${encodeURIComponent(region)}`;
      else if (source === 'region') query = `region=${encodeURIComponent(region || 'Addis Ababa')}`;
      const w = await api<WeatherReport>(`/weather?${query}`);
      setWeather(w);
    } catch (e) { setError((e as Error).message); setWeather(null); }
    finally { setLoading(false); }
  }, [source, farmId, region]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api<{ farms: Farm[] }>('/farms').then((d) => setFarms(d.farms)).catch(() => {}); api<{ regions: RegionOption[] }>('/weather/regions').then((d) => setRegions(d.regions)).catch(() => {}); }, []);

  const chooseSource = (s: 'farm' | 'region') => { setSource(s); if (s === 'farm') setParams(farmId ? { farmId } : {}); else setParams(region ? { region } : {}); };

  return (
    <div>
      <PageHeader eyebrow={t('nav.weather')} title={t('weather.title')} subtitle={t('weather.subtitle')} actions={<Button variant="secondary" onClick={load}><RefreshCw className="h-4 w-4" /> {t('common.refresh')}</Button>} />

      {/* Location picker */}
      <Card className="mb-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-1" role="tablist" aria-label={t('weather.chooseLocation')}>
            <button type="button" role="tab" aria-selected={source === 'farm'} className={`rounded-md px-3 py-1.5 text-sm font-medium ${source === 'farm' ? 'bg-[var(--color-forest)] text-[var(--color-ivory)]' : 'text-[var(--color-ink-muted)]'}`} onClick={() => chooseSource('farm')}>My farms</button>
            <button type="button" role="tab" aria-selected={source === 'region'} className={`rounded-md px-3 py-1.5 text-sm font-medium ${source === 'region' ? 'bg-[var(--color-forest)] text-[var(--color-ivory)]' : 'text-[var(--color-ink-muted)]'}`} onClick={() => chooseSource('region')}>Region</button>
          </div>
          {source === 'farm' ? (
            <div className="min-w-52 flex-1">
              <label className="field-label" htmlFor="w-farm">Farm</label>
              <Select id="w-farm" value={farmId} onChange={(e) => { setFarmId(e.target.value); setParams(e.target.value ? { farmId: e.target.value } : {}); }}>
                <option value="">Automatic / regional</option>
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </div>
          ) : (
            <div className="min-w-52 flex-1">
              <label className="field-label" htmlFor="w-region">{t('common.region')}</label>
              <Select id="w-region" value={region || 'Addis Ababa'} onChange={(e) => { setRegion(e.target.value); setParams({ region: e.target.value }); }}>
                {regions.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
              </Select>
            </div>
          )}
        </div>
      </Card>

      {loading ? <Skeleton lines={8} /> : error ? <ErrorState message={error} onRetry={load} /> : !weather ? <EmptyState icon={<CloudRain className="h-6 w-6" />} title={t('weather.notAvailable')} body="Add a farm location or choose a region." /> : (
        <>
          {/* Current */}
          <Card className="mb-5 p-5 sm:p-6">
            <h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('weather.current')}</h2>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-1.5 text-sm text-[var(--color-ink-muted)]"><MapPin className="h-3.5 w-3.5" />{weather.locationName ?? `${fmtNum(weather.location.latitude, 2)}, ${fmtNum(weather.location.longitude, 2)}`}</p>
                <p className="mt-2 flex items-center gap-3">
                  {icon(weather.current.weatherCode, 'h-9 w-9 text-[var(--color-accent)]')}
                  <span className="text-4xl font-semibold tracking-tight text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{weather.current.temperature !== null ? `${fmtNum(weather.current.temperature)}°C` : '—'}</span>
                </p>
                <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{weather.current.condition} · {weather.current.time}</p>
              </div>
              <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
                <Stat icon={<Droplets className="h-4 w-4 text-[var(--color-info)]" />} label={t('weather.humidity')} value={weather.current.humidity !== null ? `${weather.current.humidity}%` : '—'} />
                <Stat icon={<CloudRain className="h-4 w-4 text-[var(--color-info)]" />} label={t('weather.rainfall')} value={weather.current.precipitation !== null ? `${weather.current.precipitation} mm` : '—'} />
                <Stat icon={<Wind className="h-4 w-4" />} label={t('weather.wind')} value={weather.current.windSpeed !== null ? `${fmtNum(weather.current.windSpeed, 0)} km/h` : '—'} />
                <Stat icon={<Thermometer className="h-4 w-4 text-[var(--color-accent)]" />} label={t('weather.forecast')} value={weather.daily[0] ? `${fmtNum(weather.daily[0].minTemp ?? 0, 0)}–${fmtNum(weather.daily[0].maxTemp ?? 0, 0)}°C` : '—'} />
              </div>
            </div>
          </Card>

          <div className="mb-5 grid gap-5 lg:grid-cols-12">
            {/* Forecast */}
            <Card className="p-5 lg:col-span-8">
              <h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('weather.forecast')}</h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="py-2 pr-3">{t('common.date')}</th><th className="py-2 pr-3"></th><th className="py-2 pr-3">Conditions</th><th className="py-2 pr-3">Min / Max</th><th className="py-2 pr-3">{t('weather.rainfall')}</th><th className="py-2">{t('weather.wind')}</th></tr></thead>
                  <tbody>
                    {weather.daily.map((d) => (
                      <tr key={d.date} className="border-b border-[var(--color-line)] last:border-0">
                        <td className="py-2.5 pr-3 whitespace-nowrap font-medium">{fmtDate(d.date, { weekday: 'short', month: 'short', day: 'numeric' })}</td>
                        <td className="py-2.5 pr-3">{icon(d.weatherCode)}</td>
                        <td className="py-2.5 pr-3">{d.condition}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{d.minTemp !== null ? fmtNum(d.minTemp, 0) : '—'}° / {d.maxTemp !== null ? fmtNum(d.maxTemp, 0) : '—'}°C</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{d.precipitationSum !== null ? `${fmtNum(d.precipitationSum)} mm` : '—'}</td>
                        <td className="py-2.5 whitespace-nowrap">{d.maxWindSpeed !== null ? `${fmtNum(d.maxWindSpeed, 0)} km/h` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Irrigation */}
            <Card className="p-5 lg:col-span-4">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><Droplet className="h-4 w-4" /> {t('weather.irrigation')}</h2>
              <Badge tone={irrigationTone[weather.irrigation.action]} className="mb-3">{weather.irrigation.title}</Badge>
              <p className="text-sm leading-relaxed text-[var(--color-ink-muted)]">{weather.irrigation.reason}</p>
              <p className="mt-3 rounded-lg bg-[var(--color-sage)] p-3 text-xs leading-relaxed text-[var(--color-forest)]"><strong>Suggestion: </strong>{weather.irrigation.suggestion}</p>
              <p className="mt-3 text-[0.68rem] leading-relaxed text-[var(--color-ink-faint)]">Based on forecast rainfall and temperature only; check actual soil moisture in your field. Crop-specific needs vary.</p>
            </Card>
          </div>

          {/* Alerts */}
          <Card className="p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><AlertTriangle className="h-4 w-4 text-[var(--color-accent)]" /> {t('weather.alerts')}</h2>
            {weather.alerts.length === 0 ? <p className="py-4 text-center text-sm text-[var(--color-ink-muted)]">{t('weather.empty.alerts')}</p> : (
              <ul className="flex flex-col gap-3">
                {weather.alerts.map((a, i) => (
                  <li key={i} className="rounded-xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{a.title}</p><div className="flex items-center gap-2"><Badge tone={severityTone[a.severity]}>{a.severity}</Badge>{a.date ? <span className="text-xs text-[var(--color-ink-muted)]">{fmtDate(a.date)}</span> : null}</div></div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">{a.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Source */}
          <p className="mt-4 text-xs text-[var(--color-ink-muted)]">{t('weather.source')}: <a href={weather.sourceUrl} target="_blank" rel="noreferrer" className="underline hover:text-[var(--color-forest)]">Open-Meteo</a> · real forecast data for the selected coordinates; generated {weather.fetchedAt.slice(0, 16).replace('T', ' ')} UTC. Alerts are agricultural interpretations of forecast data, not official warnings.</p>
        </>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) { return <div className="flex items-center gap-2"><span className="text-[var(--color-ink-muted)]">{icon}</span><div><p className="text-[0.68rem] uppercase tracking-wide text-[var(--color-ink-muted)]">{label}</p><p className="font-medium">{value}</p></div></div>; }
