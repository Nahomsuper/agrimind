import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, ScanLine, Sprout, AlertTriangle, Trash2, CalendarDays } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Select, SkeletonCards, Textarea } from '../components/ui';
import { fmtDate, titleCase } from '../lib/format';
import { warningTitle, warningDetail, warningAction } from './PrePredictionCrop';

export interface PpWarning { id: string; code: string; severity: string; title: string; detail: string; action?: string; dueBy?: string; cropName?: string; cropId?: string }
export interface PpPrediction { healthScore: number; healthLabel: string; healthStatus: string; damagePercent: number; dayNumber: number; expectedDays: number; progressPercent: number; stage?: { label?: string } | null; recordStats: { missingToday?: boolean; streakMissed?: number; completenessPct?: number }; }
export interface PpCropView { crop: { id: string; name: string; variety?: string | null; fieldName?: string | null; plantedAt: string; expectedDays: number; status: string; planSource?: string }; prediction: PpPrediction; warnings: PpWarning[]; topSeverity?: string; latestAssessment?: { conditionLabel: string; category: string } | null }
export interface PpScan { id: string; cropId: string | null; createdAt: string; detectedCrop: string; healthScore: number; damagePercent: number; category: string; conditionLabel: string; summary: string; stageNote?: string; urgency?: string; findings: string[]; actions: string[]; diagnosis: { name: string; confidence: number; treatment: string }[]; photoUrl: string | null; model: string }
export interface ReportUpdate { field: string; label: string; from: string | null; to: string | null }

const severityTone: Record<string, 'danger' | 'warning' | 'info' | 'neutral' | 'success'> = { critical: 'danger', high: 'danger', medium: 'warning', low: 'info', info: 'info', none: 'neutral' };
const healthTone = (score: number) => (score >= 70 ? 'success' : score >= 55 ? 'warning' : 'danger');
export const CATEGORY_TONE: Record<string, 'success' | 'warning' | 'danger' | 'info'> = { healthy: 'success', recovering: 'success', stressed: 'warning', needs_attention: 'warning', damaged: 'danger', diseased: 'danger', pest: 'danger' };

function fileToDataUrl(file: File): Promise<string> { return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('Could not read image')); r.readAsDataURL(file); }); }

export default function PrePrediction() {
  const { t } = useI18n(); const toast = useToast(); const navigate = useNavigate();
  const [crops, setCrops] = useState<PpCropView[]>([]); const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false); const [deleteId, setDeleteId] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [library, setLibrary] = useState<{ key: string; label: string }[]>([]);
  // standalone scan
  const [scanImage, setScanImage] = useState<string | null>(null); const [scanNote, setScanNote] = useState(''); const [scanHint, setScanHint] = useState(''); const [scanBusy, setScanBusy] = useState(false); const [scanResult, setScanResult] = useState<PpScan | null>(null); const [scanError, setScanError] = useState<string | null>(null); const [scans, setScans] = useState<PpScan[]>([]); const [scanAttachTarget, setScanAttachTarget] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => { setLoading(true); try { const d = await api<{ crops: PpCropView[] }>('/prepredict'); setCrops(d.crops); } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); } }, [toast]);
  const loadScans = useCallback(async () => { try { const d = await api<{ scans: PpScan[] }>('/prepredict/scans'); setScans(d.scans); } catch { /* ignore */ } }, []);
  useEffect(() => { load(); loadScans(); api<{ crops: { key: string; label: string }[] }>('/prepredict/library').then((d) => setLibrary(d.crops)).catch(() => {}); }, [load, loadScans]);

  const active = crops.filter((c) => c.crop.status === 'active');
  const alerts = active.flatMap((c) => c.warnings.map((w) => ({ ...w, cropName: c.crop.name, cropId: c.crop.id, prediction: c.prediction }))).sort((a, b) => sevWeight(a.severity) - sevWeight(b.severity)).slice(0, 12);
  const avgHealth = active.length ? Math.round(active.reduce((s, c) => s + c.prediction.healthScore, 0) / active.length) : 0;
  const pendingToday = active.filter((c) => c.prediction.recordStats.missingToday);

  const removeCrop = async (id: string) => { setBusy(true); try { await api(`/prepredict/${id}`, { method: 'DELETE' }); toast.success(t('pp.removed')); setDeleteId(null); await load(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };

  const runScan = async () => { if (!scanImage) return; setScanBusy(true); setScanError(null); setScanResult(null); try { const d = await api<{ scan: PpScan }>('/prepredict/scan', { method: 'POST', body: { image: scanImage, note: scanNote || null, cropHint: scanHint || null } }); setScanResult(d.scan); await loadScans(); } catch (e) { setScanError(e instanceof ApiError ? e.message : (e as Error).message); } finally { setScanBusy(false); } };
  const attachScan = async (scanId: string, cropId: string) => { if (!cropId) return; try { await api(`/prepredict/scans/${scanId}/attach`, { method: 'POST', body: { cropId } }); toast.success(t('pp.photoScanAttached')); await load(); await loadScans(); } catch (e) { toast.error((e as Error).message); } };
  const removeScan = async (id: string) => { try { await api(`/prepredict/scans/${id}`, { method: 'DELETE' }); await loadScans(); } catch (e) { toast.error((e as Error).message); } };

  return (
    <div>
      <PageHeader eyebrow={t('pp.eyebrow')} title={t('pp.title')} subtitle={t('pp.subtitle')} actions={<Button onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" /> {t('pp.addCrop')}</Button>} />

      {/* Summary */}
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label={t('pp.activeCrops')} value={active.length} icon={<Sprout className="h-4.5 w-4.5" />} />
        <Stat label={t('pp.averageHealth')} value={active.length ? `${avgHealth}/100` : '—'} tone={healthTone(avgHealth)} />
        <Stat label={t('pp.pendingToday')} value={pendingToday.length} icon={<CalendarDays className="h-4.5 w-4.5" />} />
        <Stat label={t('pp.criticalAlerts')} value={alerts.filter((a) => a.severity === 'critical').length} icon={<AlertTriangle className="h-4.5 w-4.5" />} />
      </div>

      {loading ? <SkeletonCards count={4} /> : (
        <div className="mb-8 grid gap-5 lg:grid-cols-12">
          {/* Crops */}
          <div className="lg:col-span-8">
            <Card className="p-5">
              <h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('pp.trackedCrops')}</h2>
              {crops.length === 0 ? <EmptyState icon={<Sprout className="h-6 w-6" />} title={t('pp.noCrops')} body={t('pp.noCropsBody')} action={<Button size="sm" onClick={() => setShowCreate(true)}>{t('pp.addCrop')}</Button>} /> : (
                <ul className="flex flex-col divide-y divide-[var(--color-line)]">
                  {crops.map((c) => <li key={c.crop.id} className="py-3"><CropRow view={c} onDelete={() => setDeleteId(c.crop.id)} /></li>)}
                </ul>
              )}
            </Card>
          </div>

          {/* Farm alerts */}
          <div className="lg:col-span-4">
            <Card className="p-5">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--color-forest)]"><AlertTriangle className="h-4 w-4 text-[var(--color-accent)]" /> {t('pp.farmAlerts')}</h2>
              {alerts.length === 0 ? <p className="py-4 text-center text-sm text-[var(--color-ink-muted)]">{t('pp.noActiveWarnings')}</p> : <ul className="flex flex-col gap-2.5">{alerts.slice(0, 8).map((a) => <li key={a.id} className="rounded-lg border border-[var(--color-line)] bg-[var(--color-ivory)] p-3 text-xs leading-relaxed"><div className="flex items-center justify-between gap-2"><span className="font-semibold">{warningTitle(a, a.prediction, a.cropName ?? '', t)}</span><Badge tone={severityTone[a.severity] ?? 'neutral'}>{sevLabel(a.severity, t)}</Badge></div><p className="mt-1 text-[var(--color-ink-muted)]">{warningDetail(a, a.prediction, a.cropName ?? '', t)}</p>{a.action ? <p className="mt-1 font-medium text-[var(--color-accent-deep)]">→ {warningAction(a, a.prediction, t)}</p> : null}<Link to={`/pre-prediction/${a.cropId}`} className="mt-1 inline-block text-[var(--color-forest)] hover:underline">{a.cropName}</Link></li>)}</ul>}
            </Card>
          </div>
        </div>
      )}

      {/* Missing-today list */}
      {pendingToday.length > 0 ? (
        <Card className="mb-8 p-5"><h2 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">{t('pp.missingTodayTitle')}</h2><p className="mb-3 text-xs text-[var(--color-ink-muted)]">{t('pp.missingTodayBody')}</p><ul className="flex flex-wrap gap-2">{pendingToday.map((c) => <li key={c.crop.id}><Link to={`/pre-prediction/${c.crop.id}`}><Button size="sm" variant="secondary">{c.crop.name}{(c.prediction.recordStats.streakMissed ?? 0) >= 2 ? ` · ${c.prediction.recordStats.streakMissed}d` : ''}</Button></Link></li>)}</ul></Card>
      ) : null}

      {/* Standalone photo scan */}
      <Card className="mb-8 p-5 sm:p-6">
        <h2 className="mb-1 text-base font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{t('pp.standaloneScan')}</h2>
        <p className="mb-4 text-xs text-[var(--color-ink-muted)]">{t('pp.standaloneScanBody')}</p>
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <label className="block"><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 6 * 1024 * 1024) { toast.error(t('pp.imageTooLarge')); return; } try { setScanImage(await fileToDataUrl(f)); setScanResult(null); } catch { /* ignore */ } }} /><span className="btn btn-secondary btn-md w-full"><ScanLine className="h-4 w-4" /> {t('pp.choosePhoto')}</span></label>
            {scanImage ? <img src={scanImage} alt="Selected crop" className="mt-3 max-h-48 rounded-lg object-contain" /> : null}
            <div className="mt-3 flex flex-col gap-2"><Input value={scanHint} onChange={(e) => setScanHint(e.target.value)} placeholder={t('pp.cropHint')} maxLength={60} /><Textarea value={scanNote} onChange={(e) => setScanNote(e.target.value)} placeholder={t('pp.note')} maxLength={500} rows={2} /><Button onClick={runScan} loading={scanBusy} disabled={!scanImage}>{t('pp.analyzePhoto')}</Button></div>
          </div>
          <div className="lg:col-span-8">{scanError ? <p className="rounded-lg border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]" role="alert">{scanError}</p> : scanResult ? <ScanCard scan={scanResult} /> : <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">{t('pp.resultsAppear')}</p>}</div>
        </div>
      </Card>

      {/* Scan history */}
      <Card className="p-5">
        <h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('pp.scanHistory')}</h2>
        {scans.length === 0 ? <p className="py-4 text-center text-sm text-[var(--color-ink-muted)]">{t('pp.noScans')}</p> : <ul className="flex flex-col divide-y divide-[var(--color-line)]">{scans.map((sc) => <li key={sc.id} className="py-3"><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{sc.conditionLabel} <span className="text-[var(--color-ink-muted)]">· {sc.detectedCrop}</span></p><p className="text-xs text-[var(--color-ink-muted)]">{fmtDate(sc.createdAt)} · {t('pp.health')} {sc.healthScore} · {t('pp.damage')} {sc.damagePercent}% · <Badge tone={CATEGORY_TONE[sc.category] ?? 'warning'}>{categoryLabel(sc.category, t)}</Badge></p></div><div className="flex items-center gap-2">{sc.photoUrl ? <a href={sc.photoUrl} target="_blank" rel="noreferrer" className="text-xs text-[var(--color-accent-deep)] hover:underline">{t('pp.photo')}</a> : null}{!sc.cropId ? <div className="flex items-center gap-1"><Select value={scanAttachTarget[sc.id] ?? ''} onChange={(e) => setScanAttachTarget((m) => ({ ...m, [sc.id]: e.target.value }))} className="py-1.5 text-xs" aria-label={t('pp.attachToCrop')}><option value="">{t('pp.attachTo')}</option>{active.map((c) => <option key={c.crop.id} value={c.crop.id}>{c.crop.name}</option>)}</Select><Button size="sm" variant="secondary" onClick={() => attachScan(sc.id, scanAttachTarget[sc.id] ?? '')} disabled={!scanAttachTarget[sc.id]}>{t('pp.attach')}</Button></div> : <Badge tone="forest">{t('pp.attached')}</Badge>}<Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={() => removeScan(sc.id)} aria-label={t('pp.deleteScan')}><Trash2 className="h-4 w-4" /></Button></div></div></li>)}</ul>}
      </Card>

      <CreateCropModal open={showCreate} onClose={() => setShowCreate(false)} library={library} onSaved={(cropId) => { setShowCreate(false); load(); navigate(`/pre-prediction/${cropId}`); }} />
      <ConfirmDialog open={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={() => deleteId && removeCrop(deleteId)} title={t('pp.removeCrop')} message={t('pp.removeCropConfirm')} confirmLabel={t('common.delete')} loading={busy} />
    </div>
  );
}

function sevWeight(s: string): number { return ({ critical: 0, high: 1, medium: 2, low: 3, info: 4, none: 5 } as Record<string, number>)[s] ?? 9; }

function Stat({ label, value, icon, tone = 'forest' }: { label: string; value: string | number; icon?: React.ReactNode; tone?: string }) { const color = tone === 'danger' ? 'var(--color-danger)' : tone === 'warning' ? 'var(--color-warning)' : tone === 'success' ? 'var(--color-success)' : 'var(--color-forest)'; return <Card className="p-4"><div className="flex items-center gap-2 text-[var(--color-ink-muted)]">{icon}<span className="text-xs font-medium uppercase tracking-wide">{label}</span></div><p className="mt-2 text-xl font-semibold" style={{ fontFamily: 'var(--font-display)', color }}>{value}</p></Card>; }

export function categoryLabel(cat: string, t: (k: string, p?: Record<string, string | number>) => string): string { const key = 'pp.category.' + cat; const v = t(key); return v === key ? titleCase(cat) : v; }
export function sevLabel(sev: string, t: (k: string, p?: Record<string, string | number>) => string): string { const key = 'pp.sev.' + sev; const v = t(key); return v === key ? titleCase(sev) : v; }

function CropRow({ view, onDelete }: { view: PpCropView; onDelete: () => void }) {
  const { t } = useI18n(); const p = view.prediction;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link to={`/pre-prediction/${view.crop.id}`} className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[var(--color-forest)] hover:underline">{view.crop.name}{view.crop.variety ? <span className="font-normal text-[var(--color-ink-muted)]"> · {view.crop.variety}</span> : null}</p><p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{t('pp.day')} {p.dayNumber}/{p.expectedDays} · {p.stage?.label ?? ''}{view.crop.fieldName ? ` · ${view.crop.fieldName}` : ''} · {t('pp.planted')} {fmtDate(view.crop.plantedAt)}</p></Link>
      <div className="flex items-center gap-2"><Badge tone={healthTone(p.healthScore)}>{p.healthScore}/100 {p.healthLabel}</Badge><Badge tone={p.recordStats.missingToday ? 'warning' : 'success'}>{p.recordStats.missingToday ? t('pp.recordDue') : t('pp.recorded')}</Badge>{view.latestAssessment ? <Badge tone={CATEGORY_TONE[view.latestAssessment.category] ?? 'warning'}>{categoryLabel(view.latestAssessment.category, t)}</Badge> : null}<Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={onDelete} aria-label={t('pp.removeCrop')}><Trash2 className="h-4 w-4" /></Button></div>
    </div>
  );
}

export function ScanCard({ scan }: { scan: PpScan }) {
  const { t } = useI18n();
  return (
    <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-[var(--color-forest)]">{scan.conditionLabel}</h3><Badge tone={CATEGORY_TONE[scan.category] ?? 'warning'}>{categoryLabel(scan.category, t)}</Badge></div>
      <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{scan.detectedCrop} · {t('pp.health')} {scan.healthScore}/100 · {t('pp.damage')} {scan.damagePercent}%{scan.urgency ? ` · ${scan.urgency}` : ''}{scan.model ? ` · ${scan.model}` : ''}</p>
      <p className="mt-2 text-sm leading-relaxed">{scan.summary}</p>
      {scan.stageNote ? <p className="mt-1.5 text-xs italic text-[var(--color-ink-muted)]">{scan.stageNote}</p> : null}
      {scan.photoUrl ? <img src={scan.photoUrl} alt="Scanned crop" className="mt-3 max-h-48 rounded-lg object-contain" /> : null}
      <SectionList title={t('pp.findings')} items={scan.findings} /><SectionList title={t('pp.actions')} items={scan.actions} />
      {scan.diagnosis?.length ? <SectionList title={t('pp.diagnosis')} items={scan.diagnosis.map((d) => `${d.name} (${Math.round((d.confidence ?? 0) * 100)}% ${t('pp.confidenceShort')}) — ${d.treatment}`)} /> : null}
    </div>
  );
}

export function SectionList({ title, items }: { title: string; items: string[] }) { if (!items?.length) return null; return <div className="mt-3"><h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-accent-deep)]">{title}</h4><ul className="mt-1.5 flex flex-col gap-1 text-sm">{items.map((x, i) => <li key={i} className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--color-accent)]" /><span className="leading-relaxed">{x}</span></li>)}</ul></div>; }

function reportLabel(label: string, t: (k: string, p?: Record<string, string | number>) => string): string { const key = { Condition: 'pp.condition', 'Condition baseline': 'pp.condition', 'Health score': 'pp.predictedHealth', Damage: 'pp.damage', 'Harvest window': 'pp.predictedHarvest', 'Field status': 'pp.status' }[label]; return key ? t(key) : label; }
function reportValue(v: string | null, t: (k: string, p?: Record<string, string | number>) => string): string { if (v === null || v === undefined || v === '') return '—'; const map: Record<string, string> = { healthy: t('pp.category.healthy'), diseased: t('pp.category.diseased'), damaged: t('pp.category.damaged'), pest: t('pp.category.pest'), stressed: t('pp.category.stressed'), needs_attention: t('pp.category.needs_attention'), recovering: t('pp.category.recovering'), unknown: t('common.all'), untracked: t('pp.noBaselineShort'), 'on track': t('pp.active'), 'under treatment': t('pp.condition'), Healthy: t('pp.category.healthy'), Diseased: t('pp.category.diseased'), Damaged: t('pp.category.damaged') }; return map[v] ?? v; }
export function ReportUpdates({ updates }: { updates: ReportUpdate[] }) { const { t } = useI18n(); if (!updates?.length) return null; return <Card className="p-4"><h3 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">{t('pp.reportUpdates')}</h3><ul className="flex flex-col gap-1.5 text-sm">{updates.map((u, i) => <li key={i} className="flex flex-wrap items-center gap-1.5"><Badge tone="forest">{reportLabel(u.label, t)}</Badge><span className="text-[var(--color-ink-muted)] line-through">{reportValue(u.from, t)}</span><span aria-hidden>→</span><span className="font-medium">{reportValue(u.to, t)}</span></li>)}</ul></Card>; }

function CreateCropModal({ open, onClose, library, onSaved }: { open: boolean; onClose: () => void; library: { key: string; label: string }[]; onSaved: (cropId: string) => void }) {
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ name: '', plantedAt: new Date().toISOString().slice(0, 10), areaSqm: '', variety: '', fieldName: '', notes: '' });
  const [errors, setErrors] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [aiWarning, setAiWarning] = useState<string | null>(null);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  useEffect(() => { if (open) { setForm({ name: '', plantedAt: new Date().toISOString().slice(0, 10), areaSqm: '', variety: '', fieldName: '', notes: '' }); setErrors({}); setAiWarning(null); } }, [open]);

  const submit = async (e: React.FormEvent) => { e.preventDefault(); const errs: Record<string, string> = {}; if (!form.name.trim()) errs.name = t('pp.cropNameRequired'); if (!form.plantedAt) errs.plantedAt = t('pp.plantedRequired'); else if (form.plantedAt > new Date().toISOString().slice(0, 10)) errs.plantedAt = t('pp.plantedFuture'); if (form.areaSqm && Number(form.areaSqm) <= 0) errs.areaSqm = t('pp.areaPositive'); setErrors(errs); if (Object.keys(errs).length) return; setBusy(true); try { const d = await api<{ crop: { id: string }; aiWarning?: string | null }>('/prepredict', { method: 'POST', body: { name: form.name, plantedAt: form.plantedAt, areaSqm: form.areaSqm ? Number(form.areaSqm) : null, variety: form.variety || null, fieldName: form.fieldName || null, notes: form.notes || null } }); if (d.aiWarning) setAiWarning(d.aiWarning); toast.success(t('pp.cropAdded')); onSaved(d.crop.id); } catch (e) { if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors); toast.error((e as Error).message); } finally { setBusy(false); } };

  return (
    <Modal open={open} onClose={onClose} title={t('pp.createTitle')} wide footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="pp-create-form" loading={busy}>{t('pp.createAction')}</Button></>}>
      <form id="pp-create-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label={t('pp.crop')} htmlFor="pp-name" required error={errors.name}><Input id="pp-name" list="pp-crop-library" value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={60} placeholder={t('pp.cropPlaceholder')} /><datalist id="pp-crop-library">{library.map((c) => <option key={c.key} value={c.label} />)}</datalist></Field>
        <Field label={t('pp.plantedOn')} htmlFor="pp-planted" required error={errors.plantedAt}><Input id="pp-planted" type="date" value={form.plantedAt} onChange={(e) => set('plantedAt', e.target.value)} max={new Date().toISOString().slice(0, 10)} /></Field>
        <Field label={t('pp.fieldArea')} htmlFor="pp-area" error={errors.areaSqm} hint={t('pp.fieldAreaHint')}><Input id="pp-area" type="number" min="0" step="1" value={form.areaSqm} onChange={(e) => set('areaSqm', e.target.value)} /></Field>
        <Field label={t('pp.variety')} htmlFor="pp-variety"><Input id="pp-variety" value={form.variety} onChange={(e) => set('variety', e.target.value)} maxLength={60} /></Field>
        <Field label={t('pp.fieldName')} htmlFor="pp-field"><Input id="pp-field" value={form.fieldName} onChange={(e) => set('fieldName', e.target.value)} maxLength={60} /></Field>
        <Field label={t('pp.notes')} htmlFor="pp-notes" className="sm:col-span-2"><Textarea id="pp-notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={600} /></Field>
        {aiWarning ? <p className="rounded-lg bg-[var(--color-warning-soft)] p-3 text-xs text-[var(--color-warning)] sm:col-span-2">{t('pp.aiNote')}: {aiWarning}. {t('pp.builtInUsed')}</p> : null}
      </form>
    </Modal>
  );
}
