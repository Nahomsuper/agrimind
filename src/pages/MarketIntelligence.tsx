import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChartLine, Plus, Scale, MapPin, ShieldCheck } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, SkeletonTable } from '../components/ui';
import { fmtDate, fmtNum } from '../lib/format';
import type { MarketPrice } from '../lib/types';

interface Meta { marketPriceCrops: string[]; knownCrops?: string[] }

const VERIFICATION_LABEL_KEY: Record<string, string> = { verified: 'market.verification.verified', manual: 'market.verification.manual', estimated: 'market.verification.estimated', reported: 'market.verification.reported' };
const verificationTone = { verified: 'success', manual: 'warning', estimated: 'warning', reported: 'info' } as const;

export function VerificationBadge({ status }: { status: string }) {
  const { t } = useI18n();
  return <Badge tone={verificationTone[status as keyof typeof verificationTone] ?? 'neutral'}>{t(VERIFICATION_LABEL_KEY[status] ?? 'market.verification')}</Badge>;
}

export default function MarketIntelligence() {
  const { t } = useI18n(); const { user } = useAuth();
  const [prices, setPrices] = useState<MarketPrice[]>([]);
  const [crops, setCrops] = useState<string[]>([]); const [regions, setRegions] = useState<string[]>([]); const [markets, setMarkets] = useState<string[]>([]);
  const [knownCrops, setKnownCrops] = useState<string[]>([]); const [knownRegions, setKnownRegions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [crop, setCrop] = useState(''); const [region, setRegion] = useState(''); const [verification, setVerification] = useState(''); const [market, setMarket] = useState('');
  const [history, setHistory] = useState<MarketPrice[]>([]);
  const [trends, setTrends] = useState<{ crop: string; changePct: number | null; firstPrice: number; lastPrice: number; unit: string; points: number; verificationMix: string[] }[]>([]);
  const [regional, setRegional] = useState<{ region: string; price_per_unit: number; unit: string; market: string | null; price_date: string; verification_status: string; vsAveragePct: number | null }[]>([]);
  const [cmpA, setCmpA] = useState(''); const [cmpB, setCmpB] = useState(''); const [cmpMode, setCmpMode] = useState<'crops' | 'regions'>('crops'); const [cmpRows, setCmpRows] = useState<Record<string, unknown>[]>([]);
  const [showRecord, setShowRecord] = useState(false);

  const query = new URLSearchParams(); if (crop) query.set('crop', crop); if (region) query.set('region', region); if (verification) query.set('verification', verification); if (market) query.set('market', market);

  const load = useCallback(async (qs: string) => {
    setLoading(true);
    try { const d = await api<{ prices: MarketPrice[]; crops: string[]; regions: string[]; markets: string[]; knownCrops: string[]; knownRegions: string[] }>(`/market?${qs}`); setPrices(d.prices); setCrops(d.crops); setRegions(d.regions); setMarkets(d.markets); setKnownCrops(d.knownCrops); setKnownRegions(d.knownRegions); }
    catch { /* error shown in empty state */ } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(query.toString()); }, [crop, region, verification, market, load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api<Meta>('/meta').then(() => {}).catch(() => {}); }, []);

  useEffect(() => { api<{ trends: typeof trends }>('/market/trends?days=90').then((d) => setTrends(d.trends)).catch(() => {}); }, []);
  useEffect(() => { if (!crop && !knownCrops.length) return; const c = crop || knownCrops[0] || 'Teff'; api<{ regional: typeof regional }>(`/market/regional?crop=${encodeURIComponent(c)}`).then((d) => setRegional(d.regional)).catch(() => setRegional([])); }, [crop, knownCrops]);
  useEffect(() => { const qs = new URLSearchParams(); if (cmpA && cmpB) { qs.set('a', cmpA); qs.set('b', cmpB); qs.set('mode', cmpMode); if (cmpMode === 'regions' && crop) qs.set('crop', crop); api<{ rows: Record<string, unknown>[] }>(`/market/compare?${qs}`).then((d) => setCmpRows(d.rows)).catch(() => setCmpRows([])); } }, [cmpA, cmpB, cmpMode, crop]);

  useEffect(() => { const c = crop || knownCrops[0]; if (!c) return; const qs = new URLSearchParams({ crop: c }); if (region) qs.set('region', region); if (market) qs.set('market', market); api<{ history: MarketPrice[] }>(`/market/history?${qs}`).then((d) => setHistory(d.history)).catch(() => setHistory([])); }, [crop, region, market, knownCrops]);

  const historyChart = useMemo(() => history.map((h) => ({ date: h.price_date, price: h.price_per_unit, region: h.region, status: h.verification_status })), [history]);
  const unit = history[0]?.unit ?? prices[0]?.unit ?? 'quintal';
  const currency = history[0]?.currency ?? prices[0]?.currency ?? 'ETB';

  const verifiedCount = prices.filter((p) => p.verification_status === 'verified').length;
  const manualCount = prices.filter((p) => p.verification_status === 'manual').length;
  const estimatedCount = prices.filter((p) => p.verification_status === 'estimated' || p.verification_status === 'reported').length;

  return (
    <div>
      <PageHeader eyebrow={t('nav.market')} title={t('market.title')} subtitle={t('market.subtitle')} actions={<Button onClick={() => setShowRecord(true)}><Plus className="h-4 w-4" /> {t('market.recordPrice')}</Button>} />

      {/* verification legend */}
      <Card className="mb-5 p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-[var(--color-forest)]"><ShieldCheck className="h-4 w-4" /> {t('market.verification')}:</span>
          <span className="flex items-center gap-1.5"><Badge tone="success">{t('market.verification.verified')}</Badge> — checked against an authoritative source</span>
          <span className="flex items-center gap-1.5"><Badge tone="warning">{t('market.verification.manual')}</Badge> — entered by a user</span>
          <span className="flex items-center gap-1.5"><Badge tone="warning">{t('market.verification.estimated')}</Badge> — estimated</span>
          <span className="flex items-center gap-1.5"><Badge tone="info">{t('market.verification.reported')}</Badge> — reported, unverified</span>
        </div>
      </Card>

      {/* Filters */}
      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={crop} onChange={(e) => setCrop(e.target.value)} aria-label={t('common.crop')}><option value="">{t('common.all')} crops</option>{[...new Set([...knownCrops, ...crops])].map((c) => <option key={c} value={c}>{c}</option>)}</Select>
          <Select value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t('common.region')}><option value="">{t('common.all')} regions</option>{[...new Set([...knownRegions, ...regions])].map((r) => <option key={r} value={r}>{r}</option>)}</Select>
          <Select value={market} onChange={(e) => setMarket(e.target.value)} aria-label={t('market.market')}><option value="">{t('common.all')} markets</option>{markets.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
          <Select value={verification} onChange={(e) => setVerification(e.target.value)} aria-label={t('market.verification')}><option value="">{t('common.all')} verification</option><option value="verified">Verified</option><option value="manual">Manually entered</option><option value="estimated">Estimated</option><option value="reported">Reported</option></Select>
        </div>
      </Card>

      {/* Price history chart */}
      <Card className="mb-5 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><ChartLine className="h-4 w-4" /> {t('market.priceHistory')}</h2><p className="text-xs text-[var(--color-ink-muted)]">{crop || knownCrops[0] || ''} · {currency} per {unit}{region ? ` · ${region}` : ''}</p></div>
        {historyChart.length < 1 ? <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">{t('market.empty.title')}</p> : historyChart.length === 1 ? <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">Only one observation recorded. More data points are needed for a trend. <span className="block mt-1">{historyChart[0].date}: {historyChart[0].price}</span></p> : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historyChart} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} minTickGap={24} />
                <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} />
                <Tooltip />
                <Line type="monotone" dataKey="price" stroke="var(--color-forest)" strokeWidth={2} dot={{ r: 3 }} name={`Price (${currency}/${unit})`} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className="mb-5 grid gap-5 lg:grid-cols-12">
        {/* Trends */}
        <Card className="p-5 lg:col-span-6">
          <h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('market.trends')} <span className="font-normal text-[var(--color-ink-muted)]">· 90 days</span></h2>
          {trends.length === 0 ? <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('market.empty.title')}</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="py-2 pr-3">Crop</th><th className="py-2 pr-3">Change</th><th className="py-2 pr-3">First → Last</th><th className="py-2">Source mix</th></tr></thead><tbody>{trends.slice(0, 10).map((tr) => <tr key={tr.crop} className="border-b border-[var(--color-line)] last:border-0"><td className="py-2 pr-3 font-medium">{tr.crop}</td><td className={`py-2 pr-3 font-semibold ${tr.changePct === null ? '' : tr.changePct > 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-success)]'}`}>{tr.changePct === null ? '—' : `${tr.changePct > 0 ? '+' : ''}${tr.changePct}%`}</td><td className="py-2 pr-3 whitespace-nowrap">{fmtNum(tr.firstPrice, 0)} → {fmtNum(tr.lastPrice, 0)} <span className="text-xs text-[var(--color-ink-muted)]">{tr.unit}</span></td><td className="py-2"><span className="flex flex-wrap gap-1">{tr.verificationMix.map((v) => <VerificationBadge key={v} status={v} />)}</span></td></tr>)}</tbody></table></div>
          )}
        </Card>

        {/* Regional */}
        <Card className="p-5 lg:col-span-6">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><MapPin className="h-4 w-4" /> {t('market.regional')}</h2>
          <p className="mb-3 text-xs text-[var(--color-ink-muted)]">Latest price per region for {crop || knownCrops[0] || 'selected crop'}; vs. regional average.</p>
          {regional.length === 0 ? <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('market.empty.title')}</p> : (
            <div className="h-48"><ResponsiveContainer width="100%" height="100%"><BarChart data={regional.slice(0, 8)} margin={{ top: 4, right: 8, left: -16 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} /><XAxis dataKey="region" tick={{ fontSize: 9 }} interval={0} angle={-20} textAnchor="end" height={48} /><YAxis tick={{ fontSize: 10 }} /><Tooltip /><Bar dataKey="price_per_unit" fill="var(--color-accent)" radius={[4, 4, 0, 0]} name="Price" /></BarChart></ResponsiveContainer></div>
          )}
        </Card>
      </div>

      {/* Product comparison */}
      <Card className="mb-5 p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><Scale className="h-4 w-4" /> {t('market.compare')}</h2>
        <div className="mb-4 grid gap-3 sm:grid-cols-4">
          <Select value={cmpMode} onChange={(e) => { setCmpMode(e.target.value as 'crops' | 'regions'); setCmpA(''); setCmpB(''); }} aria-label="Compare mode"><option value="crops">Compare crops</option><option value="regions">Compare regions</option></Select>
          <Select value={cmpA} onChange={(e) => setCmpA(e.target.value)} aria-label="A"><option value="">A…</option>{(cmpMode === 'crops' ? knownCrops : knownRegions.concat(regions)).map((x) => <option key={x} value={x}>{x}</option>)}</Select>
          <Select value={cmpB} onChange={(e) => setCmpB(e.target.value)} aria-label="B"><option value="">B…</option>{(cmpMode === 'crops' ? knownCrops : knownRegions.concat(regions)).map((x) => <option key={x} value={x}>{x}</option>)}</Select>
          {cmpMode === 'regions' ? <Select value={crop} onChange={(e) => setCrop(e.target.value)} aria-label={t('common.crop')}><option value="">Any crop</option>{knownCrops.map((x) => <option key={x} value={x}>{x}</option>)}</Select> : <div />}
        </div>
        {cmpRows.length === 0 ? <p className="py-6 text-center text-sm text-[var(--color-ink-muted)]">Choose two {cmpMode === 'crops' ? 'crops' : 'regions'} with recorded prices.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">{Object.keys(cmpRows[0]).map((k) => <th key={k} className="py-2 pr-3">{k.replace(/_/g, ' ')}</th>)}</tr></thead><tbody>{cmpRows.slice(0, 25).map((r, i) => <tr key={i} className="border-b border-[var(--color-line)] last:border-0">{Object.entries(r).map(([k, v]) => <td key={k} className="py-2 pr-3">{k === 'verification_status' ? <VerificationBadge status={String(v)} /> : String(v ?? '—')}</td>)}</tr>)}</tbody></table></div>
        )}
      </Card>

      {/* Full table */}
      <Card className="p-5">
        <h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">Recorded prices</h2>
        {loading ? <SkeletonTable rows={5} /> : prices.length === 0 ? <EmptyState title={t('market.empty.title')} body={t('market.empty.body')} action={<Button size="sm" onClick={() => setShowRecord(true)}>{t('market.recordPrice')}</Button>} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="py-2.5 pr-3">Crop</th><th className="py-2.5 pr-3">{t('common.region')}</th><th className="py-2.5 pr-3">{t('market.market')}</th><th className="py-2.5 pr-3">Price</th><th className="py-2.5 pr-3">{t('market.priceDate')}</th><th className="py-2.5 pr-3">{t('market.source')}</th><th className="py-2.5">{t('market.verification')}</th></tr></thead>
              <tbody>{prices.map((p) => <tr key={p.id} className="border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-sage)]/40"><td className="py-2.5 pr-3 font-medium">{p.crop}</td><td className="py-2.5 pr-3">{p.region}</td><td className="py-2.5 pr-3">{p.market ?? '—'}</td><td className="py-2.5 pr-3 whitespace-nowrap">{fmtNum(p.price_per_unit, 2)} {p.currency} <span className="text-xs text-[var(--color-ink-muted)]">/{p.unit}</span></td><td className="py-2.5 pr-3 whitespace-nowrap">{fmtDate(p.price_date)}</td><td className="py-2.5 pr-3 max-w-40 truncate" title={p.source ?? ''}>{p.source ?? '—'}</td><td className="py-2.5"><VerificationBadge status={p.verification_status} /></td></tr>)}</tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-3 text-xs leading-relaxed text-[var(--color-ink-muted)]">Prices are shown only when real data has been recorded. Entries are labeled <strong>verified</strong> (checked against an authoritative source), <strong>manually entered</strong>, <strong>estimated</strong>, or <strong>reported/unverified</strong>. No prices are invented. Verified count in current view: {verifiedCount}; manually entered: {manualCount}; estimated/reported: {estimatedCount}.</p>

      <RecordPriceModal open={showRecord} onClose={() => setShowRecord(false)} knownCrops={knownCrops} knownRegions={knownRegions.length ? knownRegions : regions} onSaved={() => { setShowRecord(false); load(query.toString()); api<{ trends: typeof trends }>('/market/trends?days=90').then((d) => setTrends(d.trends)).catch(() => {}); }} canVerify={user?.role === 'admin'} />
    </div>
  );
}

function RecordPriceModal({ open, onClose, knownCrops, knownRegions, onSaved, canVerify }: { open: boolean; onClose: () => void; knownCrops: string[]; knownRegions: string[]; onSaved: () => void; canVerify: boolean }) {
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ crop: '', region: '', market: '', price_per_unit: '', unit: 'quintal', currency: 'ETB', price_date: new Date().toISOString().slice(0, 10), source: '', verification_status: 'manual', notes: '' });
  const [errors, setErrors] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  useEffect(() => { if (open) { setForm({ crop: knownCrops[0] ?? '', region: '', market: '', price_per_unit: '', unit: 'quintal', currency: 'ETB', price_date: new Date().toISOString().slice(0, 10), source: '', verification_status: 'manual', notes: '' }); setErrors({}); } }, [open, knownCrops]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.crop.trim()) errs.crop = 'Crop required.';
    if (!form.region) errs.region = 'Region required.';
    if (form.price_per_unit === '' || !Number.isFinite(Number(form.price_per_unit)) || Number(form.price_per_unit) < 0) errs.price_per_unit = 'Valid price required.';
    setErrors(errs); if (Object.keys(errs).length) return;
    setBusy(true);
    try { await api('/market', { method: 'POST', body: { ...form, price_per_unit: Number(form.price_per_unit), market: form.market || null, source: form.source || null, notes: form.notes || null } }); toast.success('Price recorded.'); onSaved(); }
    catch (e) { if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors); toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('market.recordPrice')} wide footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="price-form" loading={busy}>{t('common.add')}</Button></>}>
      <form id="price-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label={t('common.crop')} htmlFor="p-crop" required error={errors.crop}><Input id="p-crop" list="price-crops" value={form.crop} onChange={(e) => set('crop', e.target.value)} /><datalist id="price-crops">{knownCrops.map((c) => <option key={c} value={c} />)}</datalist></Field>
        <Field label={t('common.region')} htmlFor="p-region" required error={errors.region}><Select id="p-region" value={form.region} onChange={(e) => set('region', e.target.value)}><option value="">Select region…</option>{knownRegions.map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
        <Field label={t('market.market')} htmlFor="p-market"><Input id="p-market" value={form.market} onChange={(e) => set('market', e.target.value)} placeholder="e.g. Sholla market, Merkato…" /></Field>
        <Field label={t('market.priceDate')} htmlFor="p-date"><Input id="p-date" type="date" value={form.price_date} onChange={(e) => set('price_date', e.target.value)} /></Field>
        <Field label="Price per unit" htmlFor="p-price" required error={errors.price_per_unit}><Input id="p-price" type="number" min="0" step="0.01" value={form.price_per_unit} onChange={(e) => set('price_per_unit', e.target.value)} /></Field>
        <Field label={t('common.unit')} htmlFor="p-unit"><Select id="p-unit" value={form.unit} onChange={(e) => set('unit', e.target.value)}>{['quintal','kg','tonne','crate','bunch','piece','litre','sack','unit'].map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
        <Field label={t('market.currency')} htmlFor="p-currency"><Select id="p-currency" value={form.currency} onChange={(e) => set('currency', e.target.value)}><option value="ETB">ETB</option><option value="USD">USD</option></Select></Field>
        <Field label={t('market.source')} htmlFor="p-source"><Input id="p-source" value={form.source} onChange={(e) => set('source', e.target.value)} placeholder="e.g. ECX report, market survey, local trader, newspaper…" /></Field>
        <Field label={t('market.verification')} htmlFor="p-verification"><Select id="p-verification" value={form.verification_status} onChange={(e) => set('verification_status', e.target.value)}><option value="manual">Manually entered</option><option value="reported">Reported (unverified)</option><option value="estimated">Estimated</option>{canVerify ? <option value="verified">Verified</option> : null}</Select></Field>
        <Field label={t('common.notes')} htmlFor="p-notes" className="sm:col-span-2"><Input id="p-notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </form>
    </Modal>
  );
}
