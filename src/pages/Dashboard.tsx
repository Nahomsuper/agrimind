import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sprout, MapPin, HeartPulse, CloudRain, Thermometer, Droplets, Wind, Cloud, Sun, Store, BookOpen, ArrowRight, CalendarDays, Scale, FlaskConical, Leaf } from 'lucide-react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonCards, Skeleton } from '../components/ui';
import { fmtDate, fmtNum, titleCase, fmtRelative } from '../lib/format';
import type { WeatherReport, MarketPrice, Activity, Crop, HarvestSchedule, NotificationItem } from '../lib/types';

interface DashboardData {
  user: { name: string; region: string | null; role: string };
  farmOverview: { farmCount: number; totalLandHectares: number; region: string | null; regionInfo: { name: string; conditions: string; commonCrops: string[] } | null };
  activeCrops: Crop[];
  healthBreakdown: { health: string; count: number }[];
  cropBreakdown: { name: string; count: number }[];
  recentActivities: Activity[];
  activityTrend: string[];
  upcomingHarvest: HarvestSchedule[];
  notificationsUnread: number;
  recentNotifications: NotificationItem[];
  marketUpdates: MarketPrice[];
  marketplaceRecent: { id: string; title: string; price: number; currency: string; unit: string | null; category: string; region: string | null; created_at: string }[];
  seasonalInsights: { season: { key: string; name: string; description: string }; region: string | null };
  seasonKey: string;
}

interface Recommendations { source: 'ai' | 'seasonal_rules'; season: string; recommendations: { title: string; body: string; category: string }[]; disclaimer: string }

const HEALTH_COLORS: Record<string, string> = {
  healthy: '#2f6b44', monitoring: '#c2a15b', stressed: '#b48328', diseased: '#a53f34', pests: '#b06a45',
  nutrient_deficiency: '#8a5c2b', water_stress: '#3a6b7a', unknown: '#8a958a',
};

const CROP_COLORS = ['#14331f', '#2f6b44', '#b07c3e', '#c2a15b', '#3a6b7a', '#b06a45', '#1e4630', '#8a958a', '#a53f34', '#c9d4c2'];


function weatherIcon(code: number | null): React.ReactNode {
  if (code === null) return <Cloud className="h-6 w-6" />;
  if (code === 0) return <Sun className="h-6 w-6 text-[var(--color-accent)]" />;
  if (code <= 3) return <Cloud className="h-6 w-6 text-[var(--color-ink-muted)]" />;
  if (code >= 51) return <CloudRain className="h-6 w-6 text-[var(--color-info)]" />;
  return <Cloud className="h-6 w-6 text-[var(--color-ink-muted)]" />;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [recs, setRecs] = useState<Recommendations | null>(null);
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [farms, setFarms] = useState<{ id: string; name: string; region: string; soil_type: string | null; soil_ph: number | null; soil_organic_matter: number | null; soil_notes: string | null; soil?: unknown }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const d = await api<DashboardData>('/dashboard');
      setData(d);
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api<Recommendations>(`/recommendations?language=${lang}`).then(setRecs).catch(() => setRecs(null));
  }, [lang]);

  useEffect(() => {
    api<{ farms: { id: string; name: string; region: string; soil_type: string | null; soil_ph: number | null; soil_organic_matter: number | null; soil_notes: string | null }[] }>('/farms')
      .then((d) => setFarms(d.farms)).catch(() => setFarms([]));
  }, []);

  useEffect(() => {
    if (!data || data.farmOverview.farmCount === 0) return;
    api<WeatherReport>('/weather').then((w) => { setWeather(w); setWeatherError(null); }).catch((e: Error) => setWeatherError(e.message));
  }, [data]);

  // Run scheduled checks once per day visit
  useEffect(() => {
    const key = `agrimind.checks.${new Date().toISOString().slice(0, 10)}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* ignore */ }
    api('/notifications/run-checks', { method: 'POST' }).catch(() => {});
  }, []);

  const healthData = useMemo(() => (data?.healthBreakdown ?? []).map((h) => ({ name: titleCase(h.health), value: Number(h.count), key: h.health })), [data]);
  const cropMix = useMemo(() => (data?.cropBreakdown ?? []).map((c) => ({ name: c.name, count: Number(c.count) })), [data]);
  const activityWeekly = useMemo(() => {
    const dates = data?.activityTrend ?? [];
    const weeks = new Map<string, number>();
    for (const d of dates) {
      const date = new Date(d + 'T00:00:00');
      const weekStart = new Date(date); weekStart.setDate(date.getDate() - date.getDay());
      const key = weekStart.toISOString().slice(0, 10);
      weeks.set(key, (weeks.get(key) ?? 0) + 1);
    }
    return [...weeks.entries()].map(([week, count]) => ({ week: fmtDate(week, { month: 'short', day: 'numeric' }), count })).slice(-12);
  }, [data]);

  const soilFarm = farms.find((f) => f.soil_type || f.soil_ph !== null || f.soil_organic_matter !== null || f.soil_notes) ?? farms[0];

  if (loading) return <><PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} /><SkeletonCards count={4} /><div className="mt-4 grid gap-4 lg:grid-cols-2"><Card className="p-5"><Skeleton lines={5} /></Card><Card className="p-5"><Skeleton lines={5} /></Card></div></>;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const noFarms = data.farmOverview.farmCount === 0;

  return (
    <div>
      <PageHeader
        eyebrow={t('dashboard.season') + ' · ' + (data.seasonalInsights.season.name ?? '')}
        title={`${t('dashboard.welcome')}, ${user?.name?.split(' ')[0] ?? ''}`}
        subtitle={noFarms ? t('dashboard.subtitle') : `${data.farmOverview.region ?? ''} · ${fmtNum(data.farmOverview.totalLandHectares)} ${t('dashboard.hectares')}`}
        actions={noFarms ? <Link to="/farms"><Button>{t('dashboard.emptyFarm.action')}</Button></Link> : <Link to="/assistant"><Button variant="secondary">{t('nav.assistant')}</Button></Link>}
      />

      {noFarms ? (
        <EmptyState icon={<Sprout className="h-6 w-6" />} title={t('dashboard.emptyFarm.title')} body={t('dashboard.emptyFarm.body')} action={<Link to="/farms"><Button>{t('dashboard.emptyFarm.action')}</Button></Link>} className="mb-8" />
      ) : (
        <>
          {/* Farm overview strip */}
          <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <OverviewStat icon={<Sprout className="h-5 w-5" />} label={t('dashboard.farms')} value={String(data.farmOverview.farmCount)} sub={data.farmOverview.region ?? undefined} />
            <OverviewStat icon={<Scale className="h-5 w-5" />} label={t('dashboard.hectares')} value={fmtNum(data.farmOverview.totalLandHectares)} />
            <OverviewStat icon={<Leaf className="h-5 w-5" />} label={t('dashboard.activeCrops')} value={String(data.activeCrops.length)} sub={cropMix.slice(0, 3).map((c) => c.name).join(', ') || undefined} />
            <OverviewStat icon={<MapPin className="h-5 w-5" />} label={t('common.region')} value={data.farmOverview.region ?? '—'} sub={data.farmOverview.regionInfo?.conditions.slice(0, 60)} />
          </section>

          {/* Main grid */}
          <div className="mb-8 grid gap-5 lg:grid-cols-12">
            {/* Crop health */}
            <Card className="p-5 lg:col-span-5">
              <CardTitle icon={<HeartPulse className="h-4.5 w-4.5" />} title={t('dashboard.cropHealth')} />
              {healthData.length === 0 ? <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('common.empty')}</p> : (
                <>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={healthData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={78} paddingAngle={2} stroke="none">
                          {healthData.map((h) => <Cell key={h.key} fill={HEALTH_COLORS[h.key] ?? '#8a958a'} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                    {healthData.map((h) => <li key={h.key} className="flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)]"><span className="h-2.5 w-2.5 rounded-full" style={{ background: HEALTH_COLORS[h.key] ?? '#8a958a' }} />{h.name} · {h.value}</li>)}
                  </ul>
                </>
              )}
            </Card>

            {/* Crop mix */}
            <Card className="p-5 lg:col-span-4">
              <CardTitle icon={<Sprout className="h-4.5 w-4.5" />} title={t('dashboard.cropMix')} />
              {cropMix.length === 0 ? <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('common.empty')}</p> : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={cropMix} layout="vertical" margin={{ left: 8, right: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                      <YAxis type="category" dataKey="name" width={78} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[0, 4, 4, 0]}>{cropMix.map((_, i) => <Cell key={i} fill={CROP_COLORS[i % CROP_COLORS.length]} />)}</Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Weather */}
            <Card className="p-5 lg:col-span-3">
              <CardTitle icon={<CloudRain className="h-4.5 w-4.5" />} title={t('dashboard.weather')} />
              {weather ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between"><span className="text-3xl font-semibold tracking-tight text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{weather.current.temperature !== null ? `${fmtNum(weather.current.temperature)}°` : '—'}</span>{weatherIcon(weather.current.weatherCode)}</div>
                  <p className="-mt-2 text-sm text-[var(--color-ink-muted)]">{weather.current.condition} · {weather.locationName ?? ''}</p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <span className="flex items-center gap-1.5"><Droplets className="h-3.5 w-3.5 text-[var(--color-info)]" />{weather.current.humidity ?? '—'}%</span>
                    <span className="flex items-center gap-1.5"><Wind className="h-3.5 w-3.5" />{weather.current.windSpeed !== null ? fmtNum(weather.current.windSpeed, 0) : '—'} km/h</span>
                    <span className="flex items-center gap-1.5"><CloudRain className="h-3.5 w-3.5 text-[var(--color-info)]" />{weather.current.precipitation ?? '—'} mm</span>
                    <span className="flex items-center gap-1.5"><Thermometer className="h-3.5 w-3.5 text-[var(--color-accent)]" />{weather.daily[0]?.maxTemp !== null && weather.daily[0]?.maxTemp !== undefined ? `${fmtNum(weather.daily[0].maxTemp, 0)}°` : '—'} max</span>
                  </div>
                  {weather.alerts.length > 0 ? <Badge tone={weather.alerts.some((a) => a.severity === 'critical') ? 'danger' : 'warning'}>{weather.alerts.length} alert{weather.alerts.length === 1 ? '' : 's'}</Badge> : <Badge tone="success">No active alerts</Badge>}
                  <Link to="/weather" className="text-xs font-medium text-[var(--color-accent-deep)] hover:underline">{t('common.viewAll')} →</Link>
                </div>
              ) : weatherError ? <p className="py-6 text-center text-xs text-[var(--color-ink-muted)]">{t('weather.notAvailable')}</p> : <Skeleton lines={4} />}
            </Card>
          </div>

          {/* Activity trend + recent + harvest */}
          <div className="mb-8 grid gap-5 lg:grid-cols-12">
            <Card className="p-5 lg:col-span-5">
              <CardTitle icon={<CalendarDays className="h-4.5 w-4.5" />} title={t('dashboard.activityTrend')} subtitle={t('dashboard.activityTrend.subtitle')} />
              {activityWeekly.length === 0 ? <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('common.empty')}</p> : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activityWeekly} margin={{ top: 8, right: 8, left: -12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                      <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill="var(--color-forest)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-5 lg:col-span-4">
              <CardTitle icon={<BookOpen className="h-4.5 w-4.5" />} title={t('dashboard.activities')} />
              {data.recentActivities.length === 0 ? <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('common.empty')}</p> : (
                <ul className="flex flex-col divide-y divide-[var(--color-line)]">
                  {data.recentActivities.slice(0, 6).map((a) => (
                    <li key={a.id} className="py-2.5">
                      <p className="text-sm font-medium leading-snug">{a.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{fmtDate(a.activity_date)} · {titleCase(a.type)} · {a.farm_name}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5 lg:col-span-3">
              <CardTitle icon={<FlaskConical className="h-4.5 w-4.5" />} title={t('dashboard.upcomingHarvest')} />
              {data.upcomingHarvest.length === 0 ? <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('common.empty')}</p> : (
                <ul className="flex flex-col gap-2.5">
                  {data.upcomingHarvest.slice(0, 5).map((h) => (
                    <li key={h.id} className="text-sm">
                      <p className="font-medium">{h.crop_type ?? 'Crop'}</p>
                      <p className="text-xs text-[var(--color-ink-muted)]">{fmtDate(h.scheduled_date)} · {h.farm_name}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      {/* Soil information */}
      <div className="mb-8 grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4">
          <CardTitle icon={<FlaskConical className="h-4.5 w-4.5" />} title={t('dashboard.soil')} />
          {!soilFarm ? <p className="py-6 text-center text-sm text-[var(--color-ink-muted)]">{t('common.empty')}</p> : (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div><dt className="text-xs text-[var(--color-ink-muted)]">Soil type</dt><dd className="font-medium">{soilFarm.soil_type ?? '—'}</dd></div>
              <div><dt className="text-xs text-[var(--color-ink-muted)]">pH</dt><dd className="font-medium">{soilFarm.soil_ph ?? '—'}</dd></div>
              <div><dt className="text-xs text-[var(--color-ink-muted)]">Organic matter %</dt><dd className="font-medium">{soilFarm.soil_organic_matter ?? '—'}</dd></div>
              <div className="col-span-2"><dt className="text-xs text-[var(--color-ink-muted)]">Notes</dt><dd className="font-medium">{soilFarm.soil_notes ?? '—'}</dd></div>
              {!soilFarm.soil_type && soilFarm.soil_ph === null && soilFarm.soil_organic_matter === null && !soilFarm.soil_notes ? <p className="col-span-2 text-xs text-[var(--color-ink-muted)]">No soil test data recorded. Add soil type, pH or a recent soil test note to your farm.</p> : null}
            </dl>
          )}
        </Card>

        {/* Seasonal insights */}
        <Card className="p-5 lg:col-span-4">
          <CardTitle icon={<CalendarDays className="h-4.5 w-4.5" />} title={t('dashboard.seasonal')} />
          <p className="text-sm font-semibold text-[var(--color-forest)]">{data.seasonalInsights.season.name}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">{data.seasonalInsights.season.description}</p>
          {data.farmOverview.regionInfo?.commonCrops?.length ? (
            <div className="mt-4">
              <p className="text-xs font-medium text-[var(--color-ink-muted)]">Common in {data.farmOverview.region}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">{data.farmOverview.regionInfo.commonCrops.slice(0, 8).map((c) => <Badge key={c} tone="forest">{c}</Badge>)}</div>
            </div>
          ) : null}
        </Card>

        {/* Market updates */}
        <Card className="p-5 lg:col-span-4">
          <CardTitle icon={<Store className="h-4.5 w-4.5" />} title={t('dashboard.market')} />
          {data.marketUpdates.length === 0 && data.marketplaceRecent.length === 0 ? <p className="py-6 text-center text-sm text-[var(--color-ink-muted)]">{t('market.empty.title')}</p> : (
            <ul className="flex flex-col gap-2.5 text-sm">
              {data.marketUpdates.slice(0, 4).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2"><span className="truncate">{m.crop} · {m.region}</span><span className="shrink-0 font-medium">{fmtNum(m.price_per_unit, 0)} <span className="text-xs text-[var(--color-ink-muted)]">{m.currency}/{m.unit}</span></span></li>
              ))}
              {data.marketUpdates.length === 0 && data.marketplaceRecent.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2"><Link to={`/marketplace/${l.id}`} className="truncate hover:underline">{l.title}</Link><span className="shrink-0 font-medium">{fmtNum(l.price, 0)} {l.currency}</span></li>
              ))}
            </ul>
          )}
          <Link to="/market-intelligence" className="mt-4 inline-block text-xs font-medium text-[var(--color-accent-deep)] hover:underline">{t('common.viewAll')} →</Link>
        </Card>
      </div>

      {/* Recommendations */}
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <CardTitle icon={<SparklesIcon />} title={t('dashboard.recommendations')} subtitle={recs ? recs.season : undefined} />
          {recs ? <Badge tone={recs.source === 'ai' ? 'earth' : 'neutral'}>{recs.source === 'ai' ? 'AI-generated' : 'Seasonal guidance'}</Badge> : null}
        </div>
        {!recs ? <Skeleton lines={4} /> : recs.recommendations.length === 0 ? <p className="text-sm text-[var(--color-ink-muted)]">{t('common.empty')}</p> : (
          <ol className="grid gap-4 md:grid-cols-2">
            {recs.recommendations.map((r, i) => (
              <li key={i} className="rounded-xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
                <div className="flex items-baseline gap-3">
                  <span className="font-display text-lg text-[var(--color-accent)]" style={{ fontFamily: 'var(--font-display)' }}>{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="text-sm font-semibold leading-snug text-[var(--color-forest)]">{r.title}</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">{r.body}</p>
                {r.category ? <p className="mt-2 text-[0.68rem] font-semibold uppercase tracking-wide text-[var(--color-ink-faint)]">{titleCase(r.category)}</p> : null}
              </li>
            ))}
          </ol>
        )}
        {recs?.disclaimer ? <p className="mt-4 border-t border-[var(--color-line)] pt-3 text-xs leading-relaxed text-[var(--color-ink-muted)]">{recs.disclaimer}</p> : null}
        <div className="mt-4"><Link to="/assistant" className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-accent-deep)] hover:underline">{t('nav.assistant')} <ArrowRight className="h-4 w-4" /></Link></div>
      </Card>

      {/* Recent notifications summary */}
      {data.recentNotifications.length > 0 ? (
        <Card className="mt-5 p-5">
          <div className="mb-3 flex items-center justify-between"><CardTitle icon={<BellIcon />} title={t('dashboard.notifications')} /><Link to="/notifications" className="text-xs font-medium text-[var(--color-accent-deep)] hover:underline">{t('common.viewAll')}</Link></div>
          <ul className="flex flex-col divide-y divide-[var(--color-line)]">
            {data.recentNotifications.slice(0, 5).map((n) => (
              <li key={n.id} className={`py-2.5 ${n.read ? 'opacity-60' : ''}`}>
                <p className="text-sm font-medium leading-snug">{n.title}</p>
                <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{fmtRelative(n.created_at)} · {titleCase(n.type)}</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function OverviewStat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-[var(--color-ink-muted)]">{icon}<span className="text-xs font-medium uppercase tracking-wide">{label}</span></div>
      <p className="mt-2 truncate text-xl font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }} title={value}>{value}</p>
      {sub ? <p className="mt-1 line-clamp-1 text-xs text-[var(--color-ink-muted)]">{sub}</p> : null}
    </Card>
  );
}

function CardTitle({ icon, title, subtitle }: { icon?: React.ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]">{icon}{title}</h2>
      {subtitle ? <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{subtitle}</p> : null}
    </div>
  );
}

function SparklesIcon() { return <Leaf className="h-4.5 w-4.5" />; }
function BellIcon() { return <CalendarDays className="h-4.5 w-4.5" />; }