import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Droplets, Leaf, Gauge, Activity, ScanLine, Sprout, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, ConfirmDialog, Field, Input, PageHeader, Select, Skeleton, Textarea } from '../components/ui';
import { fmtDate, fmtNum } from '../lib/format';
import { ScanCard, SectionList, ReportUpdates, CATEGORY_TONE, categoryLabel, sevLabel, type PpScan, type PpWarning, type ReportUpdate } from './PrePrediction';

interface PlanStage { key: string; label: string; startDay: number; endDay: number; waterMultiplier: number; waterLitresPerSqmPerDay: number; focus: string; watchFor: string[] }
interface CarePlan { cropName?: string; expectedDaysToHarvest?: number; waterLitresPerSqmPerDay?: number; waterLitresPerDay?: number | null; wateringNote?: string; sunlightHours?: string; spacingCm?: number; soil?: { phLow?: number; phHigh?: number; texture?: string; note?: string }; feedSchedule?: { day: number; task: string }[]; stages?: PlanStage[]; commonPests?: { name: string; signs: string; treatment: string }[]; harvestSigns?: string[]; riskNotes?: string[]; source?: string }
interface CropView {
  crop: { id: string; name: string; variety?: string | null; fieldName?: string | null; areaSqm?: number | null; plantedAt: string; expectedDays: number; notes?: string | null; status: string; plan: CarePlan; planSource?: string; createdAt?: string };
  prediction: {
    dayNumber: number; expectedDays: number; progressPercent: number; stage?: PlanStage | null; nextStage?: PlanStage | null; healthScore: number; healthLabel: string; healthStatus: string; damagePercent: number; riskLevel: string; confidencePct: number; predictedHarvestDate: string; harvestDelayDays: number; daysToHarvest: number; isOverdue?: boolean; overdueDays?: number; recordStats: { logged?: number; expectedRecords?: number; completenessPct?: number; missingToday?: boolean; streakMissed?: number; missedLast14?: number; lastRecordDate?: string | null; daysSinceLastRecord?: number | null }; water: { requiredLast7Days: number; loggedLast7Days: number; balancePct: number; expectedToday: number }; baseHealth?: number; recordPenalty?: number; yieldForecastPct?: number; trend?: { date: string; health: number }[]; daysSinceAssessment?: number | null; hasAssessment?: boolean;
  };
  warnings: PpWarning[]; topSeverity?: string; latestAssessment?: { conditionLabel: string; category: string; summary?: string; findings?: string[]; actions?: string[]; healthScore?: number; damagePercent?: number; createdAt?: string } | null; assessments?: { id: string; createdAt: string; conditionLabel: string; category: string; healthScore: number; damagePercent: number; summary: string }[]; records?: PrepredictRecord[];
}
interface PrepredictRecord { id: string; recordDate: string; waterLiters: number | null; growthCm: number | null; leafColour: string | null; soilMoisture: string | null; pestsSeen: string | null; notes: string | null; photoUrl: string | null; createdAt?: string }

function fileToDataUrl(file: File): Promise<string> { return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('Could not read image')); r.readAsDataURL(file); }); }

const healthTone = (score: number) => (score >= 70 ? 'success' : score >= 55 ? 'warning' : 'danger');
const sevTone: Record<string, 'danger' | 'warning' | 'info' | 'neutral'> = { critical: 'danger', high: 'danger', medium: 'warning', low: 'info', info: 'info', none: 'neutral' };

export default function PrePredictionCrop() {
  const { cropId } = useParams(); const { t } = useI18n(); const toast = useToast(); const navigate = useNavigate();
  const [data, setData] = useState<CropView | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(''); const [confirmDelete, setConfirmDelete] = useState(false); const [lastReportUpdates, setLastReportUpdates] = useState<ReportUpdate[]>([]); const [lastScan, setLastScan] = useState<PpScan | null>(null);

  const load = useCallback(async () => { if (!cropId) return; setLoading(true); setError(null); try { const d = await api<CropView>(`/prepredict/${cropId}`); setData(d); } catch (e) { setError((e as Error).message); } finally { setLoading(false); } }, [cropId]);
  useEffect(() => { load(); }, [load]);

  const remove = async () => { if (!cropId) return; try { await api(`/prepredict/${cropId}`, { method: 'DELETE' }); toast.success(t('pp.removed')); navigate('/pre-prediction'); } catch (e) { toast.error((e as Error).message); } };
  const replan = async () => { if (!cropId) return; setBusy('replan'); try { const d = await api<CropView & { aiWarning?: string | null }>(`/prepredict/${cropId}/replan`, { method: 'POST' }); if (d.aiWarning) toast.info(`${t('pp.aiNoteShort')}: ${d.aiWarning}`); else toast.success(t('pp.regenerated')); await load(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(''); } };
  const setStatus = async (status: string) => { if (!cropId) return; try { await api(`/prepredict/${cropId}`, { method: 'PATCH', body: { status } }); await load(); } catch (e) { toast.error((e as Error).message); } };

  if (loading) return <Skeleton lines={8} />;
  if (error) return <p className="rounded-lg border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]">{error}</p>;
  if (!data || !cropId) return null;

  const p = data.prediction; const plan = data.crop.plan ?? {}; const stage = p.stage;

  return (
    <div>
      <div className="mb-4"><Link to="/pre-prediction" className="inline-flex items-center gap-1 text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-forest)]"><ArrowLeft className="h-4 w-4" /> {t('pp.back')}</Link></div>
      <PageHeader eyebrow={p.stage?.label ?? t('pp.tracked')} title={data.crop.name + (data.crop.variety ? ` · ${data.crop.variety}` : '')} subtitle={`${data.crop.fieldName ?? t('pp.field')} · ${t('pp.planted')} ${fmtDate(data.crop.plantedAt)} · ${t('pp.dayOf', { n: p.dayNumber, total: p.expectedDays })}${data.crop.areaSqm ? ` · ${fmtNum(data.crop.areaSqm, 0)} ${t('pp.m2')}` : ''}`} actions={<><Button variant="secondary" onClick={replan} loading={busy === 'replan'}><RefreshCw className="h-4 w-4" /> {t('pp.regenerate')}</Button><Button variant="danger" onClick={() => setConfirmDelete(true)}>{t('pp.remove')}</Button></>} />

      {/* Prediction header */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4"><p className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">{t('pp.predictedHealth')}</p><p className="mt-1.5 text-2xl font-semibold" style={{ fontFamily: 'var(--font-display)', color: healthTone(p.healthScore) === 'danger' ? 'var(--color-danger)' : healthTone(p.healthScore) === 'warning' ? 'var(--color-warning)' : 'var(--color-success)' }}>{p.healthScore}/100</p><p className="text-xs text-[var(--color-ink-muted)]">{p.healthLabel} · {p.riskLevel} {t('pp.risk')}</p></Card>
        <Card className="p-4"><p className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">{t('pp.damageEstimate')}</p><p className="mt-1.5 text-2xl font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{p.damagePercent}%</p><p className="text-xs text-[var(--color-ink-muted)]">{t('pp.confidence')} {p.confidencePct}%</p></Card>
        <Card className="p-4"><p className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">{t('pp.predictedHarvest')}</p><p className="mt-1.5 text-lg font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{fmtDate(p.predictedHarvestDate)}</p><p className="text-xs text-[var(--color-ink-muted)]">{p.daysToHarvest >= 0 ? t('pp.inDays', { n: p.daysToHarvest }) : `${p.daysToHarvest}d`}{p.harvestDelayDays > 0 ? ` · ${t('pp.delay', { n: p.harvestDelayDays })}` : ''}</p></Card>
        <Card className="p-4"><p className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">{t('pp.recordCompleteness')}</p><p className="mt-1.5 text-2xl font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{p.recordStats.completenessPct ?? 0}%</p><p className="text-xs text-[var(--color-ink-muted)]">{p.recordStats.logged ?? 0}/{p.recordStats.expectedRecords ?? p.dayNumber} {t('pp.days')}</p></Card>
      </div>

      {/* Condition + stage + progress */}
      <Card className="mb-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold text-[var(--color-forest)]">{t('pp.condition')}</h2><p className="mt-1 text-sm">{data.latestAssessment?.conditionLabel ?? t('pp.noBaseline')}</p></div>{data.latestAssessment ? <Badge tone={CATEGORY_TONE[data.latestAssessment.category] ?? 'warning'}>{categoryLabel(data.latestAssessment.category, t)}</Badge> : <Badge tone="warning">{t('pp.noBaselineShort')}</Badge>}<div className="flex items-center gap-2"><label className="text-xs text-[var(--color-ink-muted)]" htmlFor="pp-status">{t('pp.status')}</label><Select id="pp-status" value={data.crop.status} onChange={(e) => setStatus(e.target.value)} className="py-1.5 text-xs" aria-label={t('pp.status')}><option value="active">{t('pp.active')}</option><option value="harvested">{t('pp.harvested')}</option><option value="failed">{t('pp.failed')}</option></Select></div></div>
        {data.latestAssessment?.summary ? <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">{data.latestAssessment.summary}</p> : null}
        <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-[var(--color-ink-muted)]"><span>{t('pp.growthProgress')}</span><span>{p.progressPercent}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[var(--color-sage)]"><div className="h-full rounded-full bg-[var(--color-forest)]" style={{ width: `${p.progressPercent}%` }} /></div></div>
        {p.recordStats.missingToday ? <p className="mt-3 rounded-lg bg-[var(--color-warning-soft)] p-3 text-xs text-[var(--color-warning)]"><AlertTriangleInline /> {t('pp.missingToday')}{(p.recordStats.streakMissed ?? 0) >= 2 ? ` ${t('pp.streakMissed', { n: p.recordStats.streakMissed ?? 0 })}` : ''} {t('pp.logToday')}</p> : null}
      </Card>

      <div className="mb-5 grid gap-5 lg:grid-cols-12">
        {/* Water */}
        <Card className="p-5 lg:col-span-4">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><Droplets className="h-4 w-4" /> {t('pp.waterBalance')}</h2>
          <p className="text-2xl font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{p.water.balancePct}%</p>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{t('pp.last7dTarget')}</p>
          <dl className="mt-4 grid gap-2 text-sm"><Row k={t('pp.given7d')} v={`${fmtNum(p.water.loggedLast7Days)} L`} /><Row k={t('pp.required7d')} v={`${fmtNum(p.water.requiredLast7Days)} L`} /><Row k={t('pp.expectedToday')} v={`${fmtNum(p.water.expectedToday)} L`} /></dl>
          {p.water.balancePct > 0 && p.water.balancePct < 70 ? <p className="mt-3 rounded-lg bg-[var(--color-warning-soft)] p-3 text-xs text-[var(--color-warning)]">{t('pp.waterDeficit', { n: fmtNum(p.water.expectedToday) })}</p> : p.water.balancePct > 145 ? <p className="mt-3 rounded-lg bg-[var(--color-warning-soft)] p-3 text-xs text-[var(--color-warning)]">{t('pp.waterExcess')}</p> : null}
        </Card>

        {/* Stage + trend */}
        <Card className="p-5 lg:col-span-4">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><Gauge className="h-4 w-4" /> {t('pp.currentStage')}</h2>
          {stage ? <><p className="text-sm font-semibold">{stage.label}</p><p className="mt-1 text-xs text-[var(--color-ink-muted)]">{t('pp.daysRange', { a: stage.startDay, b: stage.endDay })} · {t('pp.waterMultiplier', { n: stage.waterMultiplier })}</p><p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">{stage.focus}</p><div className="mt-3"><p className="text-xs font-semibold text-[var(--color-accent-deep)]">{t('pp.watchFor')}</p><ul className="mt-1.5 space-y-1 text-xs text-[var(--color-ink-muted)]">{(stage.watchFor ?? []).slice(0, 5).map((w, i) => <li key={i}>· {w}</li>)}</ul></div>{p.nextStage ? <p className="mt-3 border-t border-[var(--color-line)] pt-2 text-xs text-[var(--color-ink-muted)]">{t('pp.next')}: <strong>{p.nextStage.label}</strong> ({t('pp.day')} {p.nextStage.startDay})</p> : null}</> : <p className="text-sm text-[var(--color-ink-muted)]">{t('pp.noStage')}</p>}
        </Card>

        <Card className="p-5 lg:col-span-4">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><Activity className="h-4 w-4" /> {t('pp.healthTrend')}</h2>
          {(p.trend?.length ?? 0) < 2 ? <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('pp.notEnoughHistory')}</p> : <div className="h-52"><ResponsiveContainer width="100%" height="100%"><LineChart data={p.trend} margin={{ top: 4, right: 8, left: -20 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 9 }} minTickGap={28} /><YAxis domain={[0, 100]} tick={{ fontSize: 9 }} /><Tooltip /><Line type="monotone" dataKey="health" stroke="var(--color-forest)" dot={false} strokeWidth={2} /></LineChart></ResponsiveContainer></div>}
        </Card>
      </div>

      {/* Warnings */}
      <Card className="mb-5 p-5"><h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('pp.warningsPre')} ({data.warnings.length})</h2>{data.warnings.length === 0 ? <p className="py-4 text-center text-sm text-[var(--color-ink-muted)]">{t('pp.noWarnings')}</p> : <ul className="flex flex-col gap-2.5">{data.warnings.map((w) => <li key={w.id} className="rounded-lg border border-[var(--color-line)] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{warningTitle(w, p, data.crop.name, t)}</p><Badge tone={sevTone[w.severity] ?? 'neutral'}>{sevLabel(w.severity, t)}</Badge></div><p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">{warningDetail(w, p, data.crop.name, t)}</p>{w.action ? <p className="mt-1.5 text-xs font-medium text-[var(--color-accent-deep)]">→ {warningAction(w, p, t)}</p> : null}</li>)}</ul>}</Card>

      {/* Record + scan + history */}
      <DailyRecord cropId={cropId} plantedAt={data.crop.plantedAt} onSaved={(updates) => { setLastReportUpdates(updates); load(); }} />
      <PhotoScan cropId={cropId} onScanned={(scan, updates) => { setLastScan(scan); setLastReportUpdates(updates); load(); }} />
      {lastScan ? <div className="mb-5"><ScanCard scan={lastScan} /></div> : null}
      {lastReportUpdates.length ? <div className="mb-5"><ReportUpdates updates={lastReportUpdates} /></div> : null}

      {/* Care plan */}
      <Card className="mb-5 p-5 sm:p-6"><h2 className="mb-4 text-base font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{t('pp.carePlan')} <span className="text-xs font-normal text-[var(--color-ink-muted)]">· {data.crop.planSource === 'ai' ? t('pp.aiGenerated') : t('pp.builtIn')}</span></h2><CarePlanView plan={plan} expectedDays={data.crop.expectedDays} /></Card>

      {/* Records */}
      <Card className="mb-5 p-5"><h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('pp.dailyRecords')}</h2>{(data.records ?? []).length === 0 ? <p className="py-4 text-center text-sm text-[var(--color-ink-muted)]">{t('pp.noRecords')}</p> : <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="py-2 pr-3">{t('pp.colDate')}</th><th className="py-2 pr-3">{t('pp.colWater')}</th><th className="py-2 pr-3">{t('pp.colHeight')}</th><th className="py-2 pr-3">{t('pp.colLeaves')}</th><th className="py-2 pr-3">{t('pp.colSoil')}</th><th className="py-2 pr-3">{t('pp.colPests')}</th><th className="py-2">{t('pp.colNotes')}</th></tr></thead><tbody>{(data.records ?? []).slice(0, 30).map((r) => <tr key={r.id} className="border-b border-[var(--color-line)] last:border-0"><td className="py-2 pr-3 whitespace-nowrap">{fmtDate(r.recordDate)}</td><td className="py-2 pr-3">{r.waterLiters ?? '—'} L</td><td className="py-2 pr-3">{r.growthCm ?? '—'} cm</td><td className="py-2 pr-3">{r.leafColour ?? '—'}</td><td className="py-2 pr-3">{r.soilMoisture ?? '—'}</td><td className="py-2 pr-3">{r.pestsSeen ?? '—'}</td><td className="py-2 max-w-40 truncate">{r.notes ?? ''}</td></tr>)}</tbody></table></div>}</Card>

      {/* Assessments */}
      {(data.assessments ?? []).length > 0 ? <Card className="p-5"><h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('pp.assessmentHistory')}</h2><ul className="flex flex-col divide-y divide-[var(--color-line)]">{(data.assessments ?? []).slice(0, 10).map((a) => <li key={a.id} className="py-2.5 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{a.conditionLabel}</span><span className="flex items-center gap-2"><Badge tone={CATEGORY_TONE[a.category] ?? 'warning'}>{categoryLabel(a.category, t)}</Badge><span className="text-xs text-[var(--color-ink-muted)]">{t('pp.health')} {a.healthScore} · {t('pp.damage')} {a.damagePercent}%</span></span></div><p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{fmtDate(a.createdAt)}</p></li>)}</ul></Card> : null}

      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={remove} title={t('pp.removeCrop')} message={t('pp.removeCropConfirm')} confirmLabel={t('pp.remove')} />
    </div>
  );
}


export interface WarnPrediction {
  recordStats?: { missingToday?: boolean; streakMissed?: number; completenessPct?: number; logged?: number; expectedRecords?: number };
  water?: { requiredLast7Days?: number; loggedLast7Days?: number; balancePct?: number; expectedToday?: number };
  overdueDays?: number; daysToHarvest?: number; healthScore?: number; recordPenalty?: number; damagePercent?: number; harvestDelayDays?: number; expectedDays?: number;
}

type PpT = (k: string, p?: Record<string, string | number>) => string;
function ppNum(s: string, fallback = 0): number { const m = s.match(/\d+/); return m ? Number(m[0]) : fallback; }

export function warningTitle(w: PpWarning, p: WarnPrediction, cropName: string, t: PpT): string {
  const n = p.recordStats ?? {};
  switch (w.code) {
    case 'record_missing_today': return t('pp.warn.record_missing_today', { crop: cropName });
    case 'record_streak': return t('pp.warn.record_streak', { n: n.streakMissed ?? ppNum(w.title) });
    case 'no_baseline': return t('pp.warn.no_baseline');
    case 'stale_assessment': return t('pp.warn.stale_assessment', { n: ppNum(w.title) });
    case 'water_deficit': return t('pp.warn.water_deficit', { n: 100 - (p.water?.balancePct ?? 0) });
    case 'water_excess': return t('pp.warn.water_excess');
    case 'past_harvest_window': return t('pp.warn.past_harvest_window', { n: p.overdueDays ?? ppNum(w.title) });
    case 'harvest_window': return t('pp.warn.harvest_window', { n: p.daysToHarvest ?? ppNum(w.title, 1), s: (p.daysToHarvest ?? ppNum(w.title, 1)) === 1 ? '' : 's' });
    case 'low_health': return t('pp.warn.low_health', { n: p.healthScore ?? ppNum(w.title) });
    case 'damage_detected': return w.title;
    default: return w.title;
  }
}

export function warningDetail(w: PpWarning, p: WarnPrediction, cropName: string, t: PpT): string {
  switch (w.code) {
    case 'record_missing_today': return t('pp.warn.record_missing_today.detail', { crop: cropName });
    case 'record_streak': return t('pp.warn.record_streak.detail', { n: p.recordPenalty ?? ppNum(w.detail) });
    case 'no_baseline': return t('pp.warn.no_baseline.detail');
    case 'stale_assessment': return t('pp.warn.stale_assessment.detail');
    case 'water_deficit': return t('pp.warn.water_deficit.detail', { logged: fmtNum(p.water?.loggedLast7Days ?? 0), required: fmtNum(p.water?.requiredLast7Days ?? 0) });
    case 'water_excess': return t('pp.warn.water_excess.detail', { logged: fmtNum(p.water?.loggedLast7Days ?? 0), required: fmtNum(p.water?.requiredLast7Days ?? 0) });
    case 'past_harvest_window': return t('pp.warn.past_harvest_window.detail', { crop: cropName, n: p.expectedDays ?? ppNum(w.detail) });
    case 'low_health': return t('pp.warn.low_health.detail', { damage: p.damagePercent ?? 0, delay: p.harvestDelayDays ?? 0 });
    default: return w.detail;
  }
}

export function warningAction(w: PpWarning, p: WarnPrediction, t: PpT): string {
  const a = w.action ?? '';
  const irrigate = /Irrigate about ([\d.]+) L today/.exec(a);
  if (w.code === 'water_deficit' && irrigate) return t('pp.warn.water_deficit.action', { n: irrigate[1] });
  if (w.code === 'water_deficit') return t('pp.warn.water_deficit.action', { n: fmtNum(p.water?.expectedToday ?? 0) });
  const key = ({
    record_missing_today: 'pp.warn.record_missing_today.action',
    record_streak: 'pp.warn.record_streak.action',
    no_baseline: 'pp.warn.no_baseline.action',
    stale_assessment: 'pp.warn.stale_assessment.action',
    damage_detected: 'pp.warn.damage_detected.action',
    water_excess: 'pp.warn.water_excess.action',
    past_harvest_window: 'pp.warn.past_harvest_window.action',
    harvest_window: 'pp.warn.harvest_window.action',
    low_health: 'pp.warn.low_health.action',
  } as Record<string, string>)[w.code ?? ''];
  if (key) return t(key);
  return a;
}

function AlertTriangleInline() { return <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-[var(--color-warning)]" aria-hidden />; }
function Row({ k, v }: { k: string; v: string }) { return <div className="flex justify-between border-b border-[var(--color-line)] pb-2 last:border-0"><dt className="text-[var(--color-ink-muted)]">{k}</dt><dd className="font-medium">{v}</dd></div>; }

function CarePlanView({ plan, expectedDays }: { plan: CarePlan; expectedDays: number }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-3"><div><p className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">{t('pp.expectedDays')}</p><p className="mt-1 font-semibold">{plan.expectedDaysToHarvest ?? expectedDays}</p></div><div><p className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">{t('pp.water')}</p><p className="mt-1 font-semibold">{plan.waterLitresPerSqmPerDay ?? '—'} {t('pp.waterPerDay')}</p>{plan.waterLitresPerDay ? <p className="text-xs text-[var(--color-ink-muted)]">{plan.waterLitresPerDay} {t('pp.totalWater')}</p> : null}</div><div><p className="text-xs uppercase tracking-wide text-[var(--color-ink-muted)]">{t('pp.spacing')}</p><p className="mt-1 font-semibold">{plan.spacingCm ?? '—'} cm</p></div></div>
      {plan.wateringNote ? <p className="rounded-lg bg-[var(--color-sage)] p-3 text-sm text-[var(--color-forest)]"><Droplets className="mr-1 inline h-4 w-4" />{plan.wateringNote}</p> : null}
      <div className="grid gap-4 sm:grid-cols-2"><div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-accent-deep)]">{t('pp.conditions')}</h3><dl className="flex flex-col gap-1.5 text-sm"><Row k={t('pp.sunlight')} v={`${plan.sunlightHours ?? '—'} h`} /><Row k={t('pp.soilPh')} v={plan.soil?.phLow !== undefined ? `${plan.soil.phLow}–${plan.soil?.phHigh}` : '—'} /><Row k={t('pp.soilTexture')} v={plan.soil?.texture ?? '—'} /></dl>{plan.soil?.note ? <p className="mt-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">{plan.soil.note}</p> : null}</div><div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-accent-deep)]">{t('pp.harvestSigns')}</h3><SectionList title="" items={plan.harvestSigns ?? []} /></div></div>
      {(plan.stages?.length ?? 0) > 0 ? <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-accent-deep)]">{t('pp.stages')}</h3><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="py-2 pr-3">{t('pp.stages')}</th><th className="py-2 pr-3">{t('pp.days')}</th><th className="py-2 pr-3">{t('pp.waterBalance')}</th><th className="py-2">{t('pp.focus')}</th></tr></thead><tbody>{(plan.stages ?? []).map((st) => <tr key={st.key} className="border-b border-[var(--color-line)] last:border-0"><td className="py-2 pr-3 font-medium">{st.label}</td><td className="py-2 pr-3">{st.startDay}–{st.endDay}</td><td className="py-2 pr-3">{st.waterLitresPerSqmPerDay}</td><td className="py-2 text-[var(--color-ink-muted)]">{st.focus}</td></tr>)}</tbody></table></div></div> : null}
      {(plan.feedSchedule?.length ?? 0) > 0 ? <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-accent-deep)]">{t('pp.feedSchedule')}</h3><ul className="flex flex-col gap-1.5 text-sm">{(plan.feedSchedule ?? []).map((f, i) => <li key={i} className="flex gap-2"><Badge tone="earth">{t('pp.day')} {f.day}</Badge><span>{f.task}</span></li>)}</ul></div> : null}
      {(plan.commonPests?.length ?? 0) > 0 ? <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-accent-deep)]">{t('pp.commonPests')}</h3><ul className="flex flex-col gap-2">{(plan.commonPests ?? []).map((pest, i) => <li key={i} className="rounded-lg border border-[var(--color-line)] p-3 text-sm"><p className="font-semibold">{pest.name}</p><p className="mt-1 text-xs text-[var(--color-ink-muted)]"><strong>{t('pp.signs')}:</strong> {pest.signs}</p><p className="mt-1 text-xs text-[var(--color-ink-muted)]"><strong>{t('pp.care')}:</strong> {pest.treatment}</p></li>)}</ul></div> : null}
      {(plan.riskNotes?.length ?? 0) > 0 ? <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-accent-deep)]">{t('pp.risks')}</h3><SectionList title="" items={plan.riskNotes ?? []} /></div> : null}
    </div>
  );
}

// ----------------------------- Daily record ----------------------------------
function DailyRecord({ cropId, plantedAt, onSaved }: { cropId: string; plantedAt: string; onSaved: (updates: ReportUpdate[]) => void }) {
  const { t } = useI18n(); const toast = useToast();
  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ recordDate: todayStr, waterLiters: '', growthCm: '', leafColour: '', soilMoisture: '', pestsSeen: '', notes: '' });
  const [busy, setBusy] = useState(false); const [aiNote, setAiNote] = useState<string | null>(null); const [resultAssessment, setResultAssessment] = useState<{ conditionLabel?: string; category?: string } | null>(null);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setAiNote(null); try { const d = await api<{ assessment?: { conditionLabel?: string; category?: string } | null; reportUpdates?: ReportUpdate[]; aiWarning?: string | null; aiSource?: string }>(`/prepredict/${cropId}/records`, { method: 'POST', body: { recordDate: form.recordDate, waterLiters: form.waterLiters ? Number(form.waterLiters) : null, growthCm: form.growthCm ? Number(form.growthCm) : null, leafColour: form.leafColour || null, soilMoisture: form.soilMoisture || null, pestsSeen: form.pestsSeen || null, notes: form.notes || null } }); if (d.aiWarning) setAiNote(d.aiWarning + ' ' + t('pp.localFallback')); setResultAssessment(d.assessment ?? null); toast.success(t('pp.recordSaved')); setForm((f) => ({ ...f, waterLiters: '', growthCm: '', leafColour: '', soilMoisture: '', pestsSeen: '', notes: '' })); onSaved(d.reportUpdates ?? []); } catch (e) { toast.error(e instanceof ApiError ? e.message : (e as Error).message); } finally { setBusy(false); } };

  return (
    <Card className="mb-5 p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><Leaf className="h-4 w-4" /> {t('pp.logTodayTitle')}</h2>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label={t('pp.recordDate')} htmlFor="ppr-date"><Input id="ppr-date" type="date" value={form.recordDate} onChange={(e) => set('recordDate', e.target.value)} min={plantedAt} max={todayStr} /></Field>
        <Field label={t('pp.waterGiven')} htmlFor="ppr-water"><Input id="ppr-water" type="number" min="0" step="0.1" value={form.waterLiters} onChange={(e) => set('waterLiters', e.target.value)} /></Field>
        <Field label={t('pp.plantHeight')} htmlFor="ppr-height"><Input id="ppr-height" type="number" min="0" step="0.1" value={form.growthCm} onChange={(e) => set('growthCm', e.target.value)} /></Field>
        <Field label={t('pp.leafColour')} htmlFor="ppr-leaf"><Input id="ppr-leaf" value={form.leafColour} onChange={(e) => set('leafColour', e.target.value)} placeholder={t('pp.leafPlaceholder')} maxLength={40} /></Field>
        <Field label={t('pp.soilMoisture')} htmlFor="ppr-soil"><Select id="ppr-soil" value={form.soilMoisture} onChange={(e) => set('soilMoisture', e.target.value)}><option value="">—</option>{['dry','cracked','moist','wet','soggy','waterlogged'].map((m) => <option key={m} value={m}>{t('pp.soil.' + m)}</option>)}</Select></Field>
        <Field label={t('pp.pestsSeen')} htmlFor="ppr-pests"><Input id="ppr-pests" value={form.pestsSeen} onChange={(e) => set('pestsSeen', e.target.value)} placeholder={t('pp.pestsPlaceholder')} maxLength={200} /></Field>
        <Field label={t('pp.notes')} htmlFor="ppr-notes" className="sm:col-span-2"><Textarea id="ppr-notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={1000} rows={2} /></Field>
        <div className="sm:col-span-2 flex justify-end"><Button type="submit" loading={busy}><CheckCircle2 className="h-4 w-4" /> {t('pp.saveAssess')}</Button></div>
      </form>
      {resultAssessment ? <p className="mt-3 rounded-lg bg-[var(--color-sage)] p-3 text-sm"><strong>{resultAssessment.conditionLabel}</strong>{resultAssessment.category ? <Badge tone={CATEGORY_TONE[resultAssessment.category] ?? 'warning'} className="ml-2">{categoryLabel(resultAssessment.category, t)}</Badge> : null}</p> : null}
      {aiNote ? <p className="mt-2 text-xs text-[var(--color-ink-muted)]">{aiNote}</p> : null}
      <p className="mt-2 text-[0.68rem] text-[var(--color-ink-muted)]">{t('pp.recordReminder')}</p>
    </Card>
  );
}

// ------------------------------- Photo scan ----------------------------------
function PhotoScan({ cropId, onScanned }: { cropId: string; onScanned: (scan: PpScan, updates: ReportUpdate[]) => void }) {
  const { t } = useI18n(); const toast = useToast(); const [image, setImage] = useState<string | null>(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);

  const submit = async () => { if (!image) return; setBusy(true); setError(null); try { const d = await api<{ scan: PpScan; reportUpdates?: ReportUpdate[] }>(`/prepredict/${cropId}/scan`, { method: 'POST', body: { image, note: note || null } }); onScanned(d.scan, d.reportUpdates ?? []); toast.success(t('pp.scanned')); setImage(null); setNote(''); } catch (e) { setError(e instanceof ApiError ? e.message : (e as Error).message); } finally { setBusy(false); } };

  return (
    <Card className="mb-5 p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><ScanLine className="h-4 w-4" /> {t('pp.photoScan')}</h2>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4"><label className="block"><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 6 * 1024 * 1024) { toast.error(t('pp.imageTooLarge')); return; } try { setImage(await fileToDataUrl(f)); } catch { /* ignore */ } }} /><span className="btn btn-secondary btn-md w-full"><ScanLine className="h-4 w-4" /> {t('pp.choosePhoto')}</span></label>{image ? <img src={image} alt="Selected" className="mt-3 max-h-48 rounded-lg object-contain" /> : null}</div>
        <div className="lg:col-span-8"><Field label={t('pp.note')} htmlFor="pps-note"><Textarea id="pps-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder={t('pp.whatChecked')} /></Field><div className="mt-3"><Button onClick={submit} loading={busy} disabled={!image}><Sprout className="h-4 w-4" /> {t('pp.analyzeUpdate')}</Button></div>{error ? <p className="mt-3 rounded-lg border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]" role="alert">{error}</p> : null}</div>
      </div>
    </Card>
  );
}
