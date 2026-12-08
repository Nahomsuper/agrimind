import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Pencil } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, Skeleton, Textarea } from '../components/ui';
import { FarmFormModal } from './Farms';
import { fmtDate, titleCase } from '../lib/format';
import type { Farm, Crop, Activity, IrrigationRecord, FertilizerRecord, HarvestSchedule } from '../lib/types';

const CROP_STATUSES = ['planned', 'planted', 'growing', 'flowering', 'fruiting', 'harvested', 'failed', 'removed'];
const HEALTH_OPTIONS = ['healthy', 'monitoring', 'stressed', 'diseased', 'pests', 'nutrient_deficiency', 'water_stress', 'unknown'];
const ACTIVITY_TYPES = ['planting','sowing','weeding','fertilizer','irrigation','pest_control','disease_control','pruning','harvest','land_preparation','soil_test','scouting','transplanting','mulching','other'];

const healthTone: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'info'> = {
  healthy: 'success', monitoring: 'warning', stressed: 'warning', diseased: 'danger', pests: 'danger', nutrient_deficiency: 'warning', water_stress: 'info', unknown: 'neutral',
};

export default function FarmDetail() {
  const { farmId } = useParams();
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [farm, setFarm] = useState<Farm | null>(null);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [irrigation, setIrrigation] = useState<IrrigationRecord[]>([]);
  const [fertilizer, setFertilizer] = useState<FertilizerRecord[]>([]);
  const [harvest, setHarvest] = useState<HarvestSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cropNames, setCropNames] = useState<string[]>([]);
  const [regions, setRegions] = useState<{ name: string }[]>([]);
  const [editFarm, setEditFarm] = useState(false);
  const [showCrop, setShowCrop] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [showIrrigation, setShowIrrigation] = useState(false);
  const [showFertilizer, setShowFertilizer] = useState(false);
  const [showHarvest, setShowHarvest] = useState(false);
  const [deleteCropId, setDeleteCropId] = useState<string | null>(null);
  const [deleteFarm, setDeleteFarm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cropToEdit, setCropToEdit] = useState<Crop | null>(null);

  const load = useCallback(async () => {
    if (!farmId) return;
    setLoading(true); setError(null);
    try {
      const d = await api<{ farm: Farm; crops: Crop[]; activities: Activity[]; irrigation: IrrigationRecord[]; fertilizer: FertilizerRecord[]; harvest: HarvestSchedule[] }>(`/farms/${farmId}`);
      setFarm(d.farm); setCrops(d.crops); setActivities(d.activities); setIrrigation(d.irrigation); setFertilizer(d.fertilizer); setHarvest(d.harvest);
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [farmId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api<{ cropNames: string[] }>('/meta').then((m) => setCropNames(m.cropNames)).catch(() => {});
    api<{ regions: { name: string }[] }>('/weather/regions').then((d) => setRegions(d.regions)).catch(() => {});
  }, []);

  const refresh = () => load();

  const removeCrop = async () => {
    if (!deleteCropId || !farmId) return;
    setBusy(true);
    try { await api(`/farms/${farmId}/crops/${deleteCropId}`, { method: 'DELETE' }); toast.success('Crop removed.'); setDeleteCropId(null); await load(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const removeFarm = async () => {
    if (!farmId) return;
    setBusy(true);
    try { await api(`/farms/${farmId}`, { method: 'DELETE' }); toast.success('Farm removed.'); navigate('/farms'); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  if (loading) return <Skeleton lines={8} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!farm || !farmId) return null;

  return (
    <div>
      <div className="mb-4"><Link to="/farms" className="inline-flex items-center gap-1 text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-forest)]"><ArrowLeft className="h-4 w-4" /> {t('farms.title')}</Link></div>

      <PageHeader eyebrow={farm.region} title={farm.name}
        subtitle={[[farm.zone, farm.woreda, farm.kebele].filter(Boolean).join(', ') || farm.region, `${farm.land_size_hectares} ha`].filter(Boolean).join(' · ')}
        actions={<>
          <Button variant="secondary" onClick={() => setEditFarm(true)}><Pencil className="h-4 w-4" /> {t('common.edit')}</Button>
          <Button variant="danger" onClick={() => setDeleteFarm(true)}>{t('common.delete')}</Button>
        </>} />

      <div className="mb-8 grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4">
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">Farm details</h2>
          <dl className="grid gap-2.5 text-sm">
            <Row k="Region" v={farm.region} /><Row k="Zone" v={farm.zone} /><Row k="Woreda" v={farm.woreda} /><Row k="Kebele" v={farm.kebele} /><Row k="Village" v={farm.village} />
            <Row k="GPS" v={farm.latitude !== null && farm.longitude !== null ? `${farm.latitude}, ${farm.longitude}` : null} />
            <Row k="Altitude" v={farm.altitude_m !== null ? `${farm.altitude_m} m` : null} /><Row k="Ownership" v={farm.ownership} />
          </dl>
        </Card>
        <Card className="p-5 lg:col-span-4">
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">{t('dashboard.soil')}</h2>
          <dl className="grid gap-2.5 text-sm">
            <Row k="Soil type" v={farm.soil_type} /><Row k="pH" v={farm.soil_ph !== null ? String(farm.soil_ph) : null} /><Row k="Organic matter" v={farm.soil_organic_matter !== null ? `${farm.soil_organic_matter}%` : null} /><Row k="Notes" v={farm.soil_notes} />
          </dl>
        </Card>
        <Card className="p-5 lg:col-span-4">
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">Summary</h2>
          <dl className="grid gap-2.5 text-sm">
            <Row k="Total crops" v={String(crops.length)} /><Row k="Active" v={String(crops.filter((c) => !['harvested','removed','failed'].includes(c.status)).length)} />
            <Row k="Activities" v={String(activities.length)} /><Row k="Irrigation records" v={String(irrigation.length)} /><Row k="Fertilizer records" v={String(fertilizer.length)} /><Row k="Harvest schedules" v={String(harvest.length)} />
          </dl>
        </Card>
      </div>

      {/* Crops */}
      <Section title={t('nav.farms') + ' · ' + t('common.crop')} subtitle="Register crops, planting dates, harvest schedules and health." action={<Button size="sm" onClick={() => { setCropToEdit(null); setShowCrop(true); }}><Plus className="h-4 w-4" /> {t('crop.register')}</Button>}>
        {crops.length === 0 ? <EmptyState title="No crops registered" body="Register a crop to track planting, harvest, health and field operations." action={<Button size="sm" onClick={() => { setCropToEdit(null); setShowCrop(true); }}>{t('crop.register')}</Button>} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="py-2.5 pr-3">Crop</th><th className="py-2.5 pr-3">Variety</th><th className="py-2.5 pr-3">Planted</th><th className="py-2.5 pr-3">Harvest</th><th className="py-2.5 pr-3">Health</th><th className="py-2.5 pr-3">Status</th><th className="py-2.5">Actions</th></tr></thead>
              <tbody>
                {crops.map((c) => (
                  <tr key={c.id} className="border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-sage)]/40">
                    <td className="py-2.5 pr-3 font-medium">{c.crop_type}{c.area_hectares ? <span className="block text-xs text-[var(--color-ink-muted)]">{c.area_hectares} ha</span> : null}</td>
                    <td className="py-2.5 pr-3">{c.variety ?? '—'}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{fmtDate(c.planting_date)}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{fmtDate(c.expected_harvest_date)}</td>
                    <td className="py-2.5 pr-3"><Badge tone={healthTone[c.health] ?? 'neutral'}>{titleCase(c.health)}</Badge></td>
                    <td className="py-2.5 pr-3"><Badge tone="neutral">{titleCase(c.status)}</Badge></td>
                    <td className="py-2.5"><div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => { setCropToEdit(c); setShowCrop(true); }}>{t('common.edit')}</Button><Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={() => setDeleteCropId(c.id)}>{t('common.delete')}</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* Harvest schedules */}
      <Section title="Harvest schedules" subtitle="Plan and track harvest dates and quantities." action={<Button size="sm" onClick={() => setShowHarvest(true)}><Plus className="h-4 w-4" /> Schedule harvest</Button>}>
        {harvest.length === 0 ? <EmptyState title="No harvest schedules" body="Schedule expected harvests to receive reminders." /> : (
          <ul className="flex flex-col divide-y divide-[var(--color-line)]">
            {harvest.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div><p className="font-medium">{h.crop_type ?? 'Crop'} · {fmtDate(h.scheduled_date)}</p>{h.quantity_estimate ? <p className="text-xs text-[var(--color-ink-muted)]">Est. {h.quantity_estimate} {h.unit ?? ''}</p> : null}</div>
                <div className="flex items-center gap-2">
                  <Badge tone={h.status === 'completed' ? 'success' : h.status === 'missed' ? 'danger' : 'neutral'}>{titleCase(h.status)}</Badge>
                  <Button variant="ghost" size="sm" onClick={async () => { await api(`/farms/${farmId}/harvest/${h.id}`, { method: 'PATCH', body: { status: h.status === 'completed' ? 'planned' : 'completed' } }); load(); }}>{h.status === 'completed' ? 'Reopen' : 'Mark done'}</Button>
                  <Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={async () => { await api(`/farms/${farmId}/harvest/${h.id}`, { method: 'DELETE' }); load(); }}>{t('common.delete')}</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Irrigation */}
      <Section title="Irrigation records" subtitle="Water applications, method, amount and source." action={<Button size="sm" onClick={() => setShowIrrigation(true)}><Plus className="h-4 w-4" /> Record irrigation</Button>}>
        {irrigation.length === 0 ? <EmptyState title="No irrigation records" body="Record irrigation events to track water use." /> : (
          <ul className="flex flex-col divide-y divide-[var(--color-line)]">
            {irrigation.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div><p className="font-medium">{fmtDate(r.irrigation_date)} {r.method ? `· ${titleCase(r.method)}` : ''}</p><p className="text-xs text-[var(--color-ink-muted)]">{r.amount_mm ? `${r.amount_mm} mm · ` : ''}{r.duration_minutes ? `${r.duration_minutes} min · ` : ''}{r.source ?? ''}</p></div>
                <Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={async () => { await api(`/farms/${farmId}/irrigation/${r.id}`, { method: 'DELETE' }); load(); }}>{t('common.delete')}</Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Fertilizer */}
      <Section title="Fertilizer records" subtitle="Inputs applied, rates and method." action={<Button size="sm" onClick={() => setShowFertilizer(true)}><Plus className="h-4 w-4" /> Record fertilizer</Button>}>
        {fertilizer.length === 0 ? <EmptyState title="No fertilizer records" body="Record fertilizer and organic amendments applied." /> : (
          <ul className="flex flex-col divide-y divide-[var(--color-line)]">
            {fertilizer.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div><p className="font-medium">{r.fertilizer_type} · {fmtDate(r.applied_date)}</p><p className="text-xs text-[var(--color-ink-muted)]">{r.quantity_kg_per_hectare ? `${r.quantity_kg_per_hectare} kg/ha` : ''}{r.total_quantity_kg ? ` · ${r.total_quantity_kg} kg total` : ''}{r.application_method ? ` · ${r.application_method}` : ''}</p></div>
                <Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={async () => { await api(`/farms/${farmId}/fertilizer/${r.id}`, { method: 'DELETE' }); load(); }}>{t('common.delete')}</Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Activities */}
      <Section title="Farming activity history" subtitle="Operations, scouting, planting, weeding, harvest and more." action={<Button size="sm" onClick={() => setShowActivity(true)}><Plus className="h-4 w-4" /> Log activity</Button>}>
        {activities.length === 0 ? <EmptyState title="No activities recorded" body="Log field operations to keep a complete farm history." /> : (
          <ul className="flex flex-col divide-y divide-[var(--color-line)]">
            {activities.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-sm">
                <div><p className="font-medium">{a.title} <Badge tone="neutral">{titleCase(a.type)}</Badge></p>{a.description ? <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{a.description}</p> : null}<p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{fmtDate(a.activity_date)}</p></div>
                <Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={async () => { await api(`/farms/${farmId}/activities/${a.id}`, { method: 'DELETE' }); load(); }}>{t('common.delete')}</Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Modals */}
      <FarmFormModal open={editFarm} onClose={() => setEditFarm(false)} regions={regions} farm={farm} onSaved={() => { setEditFarm(false); load(); }} />
      <CropModal open={showCrop} onClose={() => setShowCrop(false)} farmId={farmId} crop={cropToEdit} cropNames={cropNames} crops={crops} onSaved={() => { setShowCrop(false); refresh(); }} />
      <ActivityModal open={showActivity} onClose={() => setShowActivity(false)} farmId={farmId} crops={crops} onSaved={() => { setShowActivity(false); refresh(); }} />
      <IrrigationModal open={showIrrigation} onClose={() => setShowIrrigation(false)} farmId={farmId} crops={crops} onSaved={() => { setShowIrrigation(false); refresh(); }} />
      <FertilizerModal open={showFertilizer} onClose={() => setShowFertilizer(false)} farmId={farmId} crops={crops} onSaved={() => { setShowFertilizer(false); refresh(); }} />
      <HarvestModal open={showHarvest} onClose={() => setShowHarvest(false)} farmId={farmId} crops={crops} onSaved={() => { setShowHarvest(false); refresh(); }} />

      <ConfirmDialog open={deleteCropId !== null} onClose={() => setDeleteCropId(null)} onConfirm={removeCrop} title="Remove crop" message={t('common.confirmDelete')} confirmLabel={t('common.delete')} loading={busy} />
      <ConfirmDialog open={deleteFarm} onClose={() => setDeleteFarm(false)} onConfirm={removeFarm} title="Delete farm" message="Deleting this farm removes all its crops, records, schedules and history. This cannot be undone." confirmLabel={t('common.delete')} loading={busy} />
    </div>
  );
}

function Row({ k, v }: { k: string; v: string | null | undefined }) { return <div className="flex justify-between gap-4 border-b border-[var(--color-line)] pb-2 last:border-0"><dt className="text-[var(--color-ink-muted)]">{k}</dt><dd className="text-right font-medium">{v ?? '—'}</dd></div>; }

function Section({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="mb-5 p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-base font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{title}</h2>{subtitle ? <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{subtitle}</p> : null}</div>{action}</div>
      {children}
    </Card>
  );
}

// ------------------------------- Crop form ----------------------------------
function CropModal({ open, onClose, farmId, crop, cropNames, crops, onSaved }: { open: boolean; onClose: () => void; farmId: string; crop: Crop | null; cropNames: string[]; crops: Crop[]; onSaved: () => void }) {
  void crops;
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ crop_type: '', variety: '', area_hectares: '', planting_date: '', expected_harvest_date: '', season: '', status: 'growing', health: 'unknown', health_notes: '', notes: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!open) return; setForm(crop ? { crop_type: crop.crop_type, variety: crop.variety ?? '', area_hectares: crop.area_hectares?.toString() ?? '', planting_date: crop.planting_date ?? '', expected_harvest_date: crop.expected_harvest_date ?? '', season: crop.season ?? '', status: crop.status, health: crop.health, health_notes: crop.health_notes ?? '', notes: crop.notes ?? '' } : { crop_type: '', variety: '', area_hectares: '', planting_date: '', expected_harvest_date: '', season: '', status: 'growing', health: 'unknown', health_notes: '', notes: '' }); setErrors({}); }, [open, crop]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.crop_type.trim()) errs.crop_type = 'Crop type is required.';
    if (form.area_hectares && Number(form.area_hectares) < 0) errs.area_hectares = 'Area must be positive.';
    if (form.planting_date && form.expected_harvest_date && form.expected_harvest_date < form.planting_date) errs.expected_harvest_date = 'Harvest cannot precede planting.';
    setErrors(errs); if (Object.keys(errs).length) return;
    setBusy(true);
    const payload = { ...form, area_hectares: form.area_hectares === '' ? null : Number(form.area_hectares), planting_date: form.planting_date || null, expected_harvest_date: form.expected_harvest_date || null, season: form.season || null, variety: form.variety || null, health_notes: form.health_notes || null, notes: form.notes || null };
    try {
      if (crop) await api(`/farms/${farmId}/crops/${crop.id}`, { method: 'PATCH', body: payload });
      else await api(`/farms/${farmId}/crops`, { method: 'POST', body: payload });
      toast.success(crop ? 'Crop updated.' : 'Crop registered.'); onSaved();
    } catch (e) { if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors); toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={crop ? 'Edit crop' : t('crop.register')} wide footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="crop-form" loading={busy}>{crop ? t('common.saveChanges') : t('common.create')}</Button></>}>
      <form id="crop-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label={t('crop.type')} htmlFor="c-type" required error={errors.crop_type} className="sm:col-span-2">
          <Input id="c-type" list="crop-suggestions" value={form.crop_type} onChange={(e) => setForm((f) => ({ ...f, crop_type: e.target.value }))} placeholder="Teff, Maize, Wheat, Coffee…" maxLength={120} />
          <datalist id="crop-suggestions">{cropNames.map((n) => <option key={n} value={n} />)}</datalist>
        </Field>
        <Field label={t('crop.variety')} htmlFor="c-variety"><Input id="c-variety" value={form.variety} onChange={(e) => setForm((f) => ({ ...f, variety: e.target.value }))} /></Field>
        <Field label={t('crop.area')} htmlFor="c-area" error={errors.area_hectares}><Input id="c-area" type="number" min="0" step="0.01" value={form.area_hectares} onChange={(e) => setForm((f) => ({ ...f, area_hectares: e.target.value }))} /></Field>
        <Field label={t('crop.plantingDate')} htmlFor="c-planting"><Input id="c-planting" type="date" value={form.planting_date} onChange={(e) => setForm((f) => ({ ...f, planting_date: e.target.value }))} /></Field>
        <Field label={t('crop.expectedHarvest')} htmlFor="c-harvest" error={errors.expected_harvest_date}><Input id="c-harvest" type="date" value={form.expected_harvest_date} onChange={(e) => setForm((f) => ({ ...f, expected_harvest_date: e.target.value }))} /></Field>
        <Field label={t('crop.status')} htmlFor="c-status"><Select id="c-status" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>{CROP_STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></Field>
        <Field label={t('crop.health')} htmlFor="c-health"><Select id="c-health" value={form.health} onChange={(e) => setForm((f) => ({ ...f, health: e.target.value }))}>{HEALTH_OPTIONS.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></Field>
        <Field label="Health notes" htmlFor="c-healthnotes" className="sm:col-span-2"><Textarea id="c-healthnotes" value={form.health_notes} onChange={(e) => setForm((f) => ({ ...f, health_notes: e.target.value }))} maxLength={2000} /></Field>
        <Field label={t('common.notes')} htmlFor="c-notes" className="sm:col-span-2"><Textarea id="c-notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} maxLength={2000} /></Field>
      </form>
    </Modal>
  );
}

// ----------------------------- Activity form --------------------------------
function ActivityModal({ open, onClose, farmId, crops, onSaved }: { open: boolean; onClose: () => void; farmId: string; crops: Crop[]; onSaved: () => void }) {
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ type: 'other', title: '', description: '', activity_date: new Date().toISOString().slice(0, 10), crop_id: '' });
  const [errors, setErrors] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setForm({ type: 'other', title: '', description: '', activity_date: new Date().toISOString().slice(0, 10), crop_id: '' }); setErrors({}); } }, [open]);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if (!form.title.trim()) { setErrors({ title: 'Title is required.' }); return; } setBusy(true); try { await api(`/farms/${farmId}/activities`, { method: 'POST', body: { ...form, crop_id: form.crop_id || null, description: form.description || null } }); toast.success('Activity logged.'); onSaved(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <Modal open={open} onClose={onClose} title="Log activity" footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="activity-form" loading={busy}>{t('common.add')}</Button></>}>
      <form id="activity-form" onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Activity type" htmlFor="a-type"><Select id="a-type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>{ACTIVITY_TYPES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></Field>
        <Field label="Title" htmlFor="a-title" required error={errors.title}><Input id="a-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} maxLength={200} /></Field>
        <Field label={t('common.date')} htmlFor="a-date"><Input id="a-date" type="date" value={form.activity_date} onChange={(e) => setForm((f) => ({ ...f, activity_date: e.target.value }))} /></Field>
        <Field label="Crop" htmlFor="a-crop"><Select id="a-crop" value={form.crop_id} onChange={(e) => setForm((f) => ({ ...f, crop_id: e.target.value }))}><option value="">—</option>{crops.map((c) => <option key={c.id} value={c.id}>{c.crop_type}</option>)}</Select></Field>
        <Field label="Description" htmlFor="a-desc"><Textarea id="a-desc" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} maxLength={2000} /></Field>
      </form>
    </Modal>
  );
}

// ---------------------------- Irrigation form -------------------------------
function IrrigationModal({ open, onClose, farmId, crops, onSaved }: { open: boolean; onClose: () => void; farmId: string; crops: Crop[]; onSaved: () => void }) {
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ irrigation_date: new Date().toISOString().slice(0, 10), method: '', amount_mm: '', duration_minutes: '', source: '', notes: '', crop_id: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setForm({ irrigation_date: new Date().toISOString().slice(0, 10), method: '', amount_mm: '', duration_minutes: '', source: '', notes: '', crop_id: '' }); }, [open]);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); try { await api(`/farms/${farmId}/irrigation`, { method: 'POST', body: { ...form, amount_mm: form.amount_mm || null, duration_minutes: form.duration_minutes || null, method: form.method || null, source: form.source || null, notes: form.notes || null, crop_id: form.crop_id || null } }); toast.success('Irrigation recorded.'); onSaved(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <Modal open={open} onClose={onClose} title="Record irrigation" footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="irrigation-form" loading={busy}>{t('common.add')}</Button></>}>
      <form id="irrigation-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label={t('common.date')} htmlFor="i-date"><Input id="i-date" type="date" value={form.irrigation_date} onChange={(e) => setForm((f) => ({ ...f, irrigation_date: e.target.value }))} /></Field>
        <Field label="Method" htmlFor="i-method"><Select id="i-method" value={form.method} onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}><option value="">—</option>{['flood','furrow','drip','sprinkler','basin','pot','traditional','other'].map((m) => <option key={m} value={m}>{titleCase(m)}</option>)}</Select></Field>
        <Field label="Amount (mm)" htmlFor="i-amount"><Input id="i-amount" type="number" min="0" step="0.1" value={form.amount_mm} onChange={(e) => setForm((f) => ({ ...f, amount_mm: e.target.value }))} /></Field>
        <Field label="Duration (minutes)" htmlFor="i-duration"><Input id="i-duration" type="number" min="0" value={form.duration_minutes} onChange={(e) => setForm((f) => ({ ...f, duration_minutes: e.target.value }))} /></Field>
        <Field label="Water source" htmlFor="i-source"><Input id="i-source" value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))} placeholder="well, river, tap, pond…" /></Field>
        <Field label="Crop" htmlFor="i-crop"><Select id="i-crop" value={form.crop_id} onChange={(e) => setForm((f) => ({ ...f, crop_id: e.target.value }))}><option value="">—</option>{crops.map((c) => <option key={c.id} value={c.id}>{c.crop_type}</option>)}</Select></Field>
        <Field label={t('common.notes')} htmlFor="i-notes" className="sm:col-span-2"><Textarea id="i-notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></Field>
      </form>
    </Modal>
  );
}

// ---------------------------- Fertilizer form -------------------------------
function FertilizerModal({ open, onClose, farmId, crops, onSaved }: { open: boolean; onClose: () => void; farmId: string; crops: Crop[]; onSaved: () => void }) {
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ applied_date: new Date().toISOString().slice(0, 10), fertilizer_type: '', quantity_kg_per_hectare: '', total_quantity_kg: '', application_method: '', notes: '', crop_id: '' });
  const [busy, setBusy] = useState(false); const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => { if (open) { setForm({ applied_date: new Date().toISOString().slice(0, 10), fertilizer_type: '', quantity_kg_per_hectare: '', total_quantity_kg: '', application_method: '', notes: '', crop_id: '' }); setErrors({}); } }, [open]);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if (!form.fertilizer_type.trim()) { setErrors({ fertilizer_type: 'Fertilizer type is required.' }); return; } setBusy(true); try { await api(`/farms/${farmId}/fertilizer`, { method: 'POST', body: { ...form, quantity_kg_per_hectare: form.quantity_kg_per_hectare || null, total_quantity_kg: form.total_quantity_kg || null, application_method: form.application_method || null, notes: form.notes || null, crop_id: form.crop_id || null } }); toast.success('Fertilizer recorded.'); onSaved(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <Modal open={open} onClose={onClose} title="Record fertilizer" wide footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="fertilizer-form" loading={busy}>{t('common.add')}</Button></>}>
      <form id="fertilizer-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Fertilizer / amendment" htmlFor="f-type" required error={errors.fertilizer_type}><Input id="f-type" list="fert-suggestions" value={form.fertilizer_type} onChange={(e) => setForm((f) => ({ ...f, fertilizer_type: e.target.value }))} placeholder="UREA, DAP, NPSB, compost…" /><datalist id="fert-suggestions">{['UREA','DAP','NPS','NPSB','MOP','Compost','Manure','Bio-fertilizer','Lime','Gypsum','Vermicompost'].map((x) => <option key={x} value={x} />)}</datalist></Field>
        <Field label={t('common.date')} htmlFor="f-date"><Input id="f-date" type="date" value={form.applied_date} onChange={(e) => setForm((f) => ({ ...f, applied_date: e.target.value }))} /></Field>
        <Field label="Rate (kg/ha)" htmlFor="f-rate"><Input id="f-rate" type="number" min="0" step="0.1" value={form.quantity_kg_per_hectare} onChange={(e) => setForm((f) => ({ ...f, quantity_kg_per_hectare: e.target.value }))} /></Field>
        <Field label="Total (kg)" htmlFor="f-total"><Input id="f-total" type="number" min="0" step="0.1" value={form.total_quantity_kg} onChange={(e) => setForm((f) => ({ ...f, total_quantity_kg: e.target.value }))} /></Field>
        <Field label="Application method" htmlFor="f-method"><Select id="f-method" value={form.application_method} onChange={(e) => setForm((f) => ({ ...f, application_method: e.target.value }))}><option value="">—</option>{['broadcast','banding','side_dress','foliar','fertigation','manual','other'].map((m) => <option key={m} value={m}>{titleCase(m)}</option>)}</Select></Field>
        <Field label="Crop" htmlFor="f-crop"><Select id="f-crop" value={form.crop_id} onChange={(e) => setForm((f) => ({ ...f, crop_id: e.target.value }))}><option value="">—</option>{crops.map((c) => <option key={c.id} value={c.id}>{c.crop_type}</option>)}</Select></Field>
        <Field label={t('common.notes')} htmlFor="f-notes" className="sm:col-span-2"><Textarea id="f-notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></Field>
      </form>
    </Modal>
  );
}

// ------------------------------ Harvest form --------------------------------
function HarvestModal({ open, onClose, farmId, crops, onSaved }: { open: boolean; onClose: () => void; farmId: string; crops: Crop[]; onSaved: () => void }) {
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ scheduled_date: '', quantity_estimate: '', unit: '', notes: '', crop_id: '' });
  const [busy, setBusy] = useState(false); const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => { if (open) { setForm({ scheduled_date: '', quantity_estimate: '', unit: '', notes: '', crop_id: '' }); setErrors({}); } }, [open]);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if (!form.scheduled_date) { setErrors({ scheduled_date: 'Date is required.' }); return; } setBusy(true); try { await api(`/farms/${farmId}/harvest`, { method: 'POST', body: { ...form, quantity_estimate: form.quantity_estimate || null, unit: form.unit || null, notes: form.notes || null, crop_id: form.crop_id || null } }); toast.success('Harvest scheduled.'); onSaved(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <Modal open={open} onClose={onClose} title="Schedule harvest" footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="harvest-form" loading={busy}>{t('common.add')}</Button></>}>
      <form id="harvest-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Scheduled date" htmlFor="h-date" required error={errors.scheduled_date}><Input id="h-date" type="date" value={form.scheduled_date} onChange={(e) => setForm((f) => ({ ...f, scheduled_date: e.target.value }))} /></Field>
        <Field label="Crop" htmlFor="h-crop"><Select id="h-crop" value={form.crop_id} onChange={(e) => setForm((f) => ({ ...f, crop_id: e.target.value }))}><option value="">—</option>{crops.map((c) => <option key={c.id} value={c.id}>{c.crop_type}</option>)}</Select></Field>
        <Field label="Quantity estimate" htmlFor="h-qty"><Input id="h-qty" type="number" min="0" step="0.1" value={form.quantity_estimate} onChange={(e) => setForm((f) => ({ ...f, quantity_estimate: e.target.value }))} /></Field>
        <Field label="Unit" htmlFor="h-unit"><Select id="h-unit" value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}><option value="">—</option>{['kg','quintal','tonne','bunch','crate','sack','litre','piece'].map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
        <Field label={t('common.notes')} htmlFor="h-notes" className="sm:col-span-2"><Textarea id="h-notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></Field>
      </form>
    </Modal>
  );
}
