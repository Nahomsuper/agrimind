import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sprout, MapPin, Scale, Plus, ArrowRight } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Select, SkeletonCards, Textarea } from '../components/ui';
import { fmtNum } from '../lib/format';
import type { Farm } from '../lib/types';

interface RegionOption { name: string }

const emptyForm = {
  name: '', region: '', zone: '', woreda: '', kebele: '', village: '',
  latitude: '', longitude: '', altitude_m: '', land_size_hectares: '', ownership: '', description: '',
  soil_type: '', soil_ph: '', soil_organic_matter: '', soil_notes: '',
};

export default function Farms() {
  const { t } = useI18n();
  const toast = useToast();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [regions, setRegions] = useState<RegionOption[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { const d = await api<{ farms: Farm[] }>('/farms'); setFarms(d.farms); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api<{ regions: RegionOption[] }>('/weather/regions').then((d) => setRegions(d.regions)).catch(() => setRegions([])); }, []);

  const confirmDelete = async () => {
    if (!deleteId) return;
    setBusy(true);
    try { await api(`/farms/${deleteId}`, { method: 'DELETE' }); toast.success('Farm removed.'); setDeleteId(null); await load(); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader eyebrow={t('nav.farms')} title={t('farms.title')} subtitle={t('farms.subtitle')} actions={<Button onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" /> {t('farms.register')}</Button>} />

      {loading ? <SkeletonCards count={3} /> : error ? <ErrorState message={error} onRetry={load} /> : farms.length === 0 ? (
        <EmptyState icon={<Sprout className="h-6 w-6" />} title={t('farms.empty.title')} body={t('farms.empty.body')} action={<Button onClick={() => setShowCreate(true)}>{t('farms.register')}</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {farms.map((farm) => (
            <Card key={farm.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-lg text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{farm.name}</h2>
                {(farm.active_crops ?? 0) > 0 ? <Badge tone="success">{farm.active_crops} active</Badge> : <Badge tone="neutral">No active crops</Badge>}
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-[var(--color-ink-muted)]"><MapPin className="h-3.5 w-3.5" /> {farm.region}{farm.woreda ? ` · ${farm.woreda}` : ''}</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--color-ink-muted)]"><Scale className="h-3.5 w-3.5" /> {fmtNum(farm.land_size_hectares)} ha{farm.latitude !== null && farm.longitude !== null ? ' · GPS set' : ''}</p>
              {farm.soil_type ? <p className="mt-1 text-sm text-[var(--color-ink-muted)]">Soil: {farm.soil_type}{farm.soil_ph ? ` · pH ${farm.soil_ph}` : ''}</p> : null}
              {farm.description ? <p className="mt-2 line-clamp-2 text-sm text-[var(--color-ink-muted)]">{farm.description}</p> : null}
              <div className="mt-4 flex items-center justify-between border-t border-[var(--color-line)] pt-3">
                <Link to={`/farms/${farm.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-accent-deep)] hover:underline">Open farm <ArrowRight className="h-4 w-4" /></Link>
                <Button variant="ghost" size="sm" onClick={() => setDeleteId(farm.id)} className="text-[var(--color-danger)]">{t('common.delete')}</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <FarmFormModal open={showCreate} onClose={() => setShowCreate(false)} regions={regions} onSaved={() => { setShowCreate(false); load(); }} />

      <ConfirmDialog open={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={confirmDelete} title={t('common.delete')} message={t('common.confirmDelete')} confirmLabel={t('common.delete')} loading={busy} />
    </div>
  );
}

export function FarmFormModal({ open, onClose, regions, onSaved, farm }: { open: boolean; onClose: () => void; regions: RegionOption[]; onSaved: () => void; farm?: Farm }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(farm ? {
      name: farm.name, region: farm.region, zone: farm.zone ?? '', woreda: farm.woreda ?? '', kebele: farm.kebele ?? '', village: farm.village ?? '',
      latitude: farm.latitude?.toString() ?? '', longitude: farm.longitude?.toString() ?? '', altitude_m: farm.altitude_m?.toString() ?? '',
      land_size_hectares: String(farm.land_size_hectares ?? ''), ownership: farm.ownership ?? '', description: farm.description ?? '',
      soil_type: farm.soil_type ?? '', soil_ph: farm.soil_ph?.toString() ?? '', soil_organic_matter: farm.soil_organic_matter?.toString() ?? '', soil_notes: farm.soil_notes ?? '',
    } : emptyForm);
    setErrors({});
  }, [open, farm]);

  const set = (k: keyof typeof emptyForm, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = 'Name is required (min 2 characters).';
    if (!form.region) errs.region = 'Choose your region.';
    const size = Number(form.land_size_hectares);
    if (!form.land_size_hectares || !Number.isFinite(size) || size <= 0) errs.land_size_hectares = 'Enter land size in hectares.';
    if (form.latitude && Number.isNaN(Number(form.latitude))) errs.latitude = 'Latitude must be a number.';
    if (form.longitude && Number.isNaN(Number(form.longitude))) errs.longitude = 'Longitude must be a number.';
    if (form.soil_ph && (Number(form.soil_ph) < 0 || Number(form.soil_ph) > 14)) errs.soil_ph = 'pH must be between 0 and 14.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    const num = (v: string) => (v === '' ? null : Number(v));
    const payload = {
      name: form.name, region: form.region, zone: form.zone || null, woreda: form.woreda || null, kebele: form.kebele || null, village: form.village || null,
      latitude: num(form.latitude), longitude: num(form.longitude), altitude_m: num(form.altitude_m), land_size_hectares: Number(form.land_size_hectares),
      ownership: form.ownership || null, description: form.description || null,
      soil_type: form.soil_type || null, soil_ph: num(form.soil_ph), soil_organic_matter: num(form.soil_organic_matter), soil_notes: form.soil_notes || null,
    };
    try {
      if (farm) await api(`/farms/${farm.id}`, { method: 'PATCH', body: payload });
      else await api('/farms', { method: 'POST', body: payload });
      toast.success(farm ? 'Farm updated.' : 'Farm registered.');
      onSaved();
    } catch (e) {
      if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors);
      toast.error((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={farm ? 'Edit farm' : t('farms.register')} wide
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="farm-form" loading={busy}>{farm ? t('common.saveChanges') : t('common.create')}</Button></>}>
      <form id="farm-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label={t('common.name')} htmlFor="f-name" required error={errors.name} className="sm:col-span-2">
          <Input id="f-name" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Tigray highland field" maxLength={160} />
        </Field>
        <Field label={t('common.region')} htmlFor="f-region" required error={errors.region}>
          <Select id="f-region" value={form.region} onChange={(e) => set('region', e.target.value)}>
            <option value="">Select region…</option>
            {regions.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
          </Select>
        </Field>
        <Field label={t('farms.landSize')} htmlFor="f-size" required error={errors.land_size_hectares}>
          <Input id="f-size" type="number" min="0.01" step="0.01" value={form.land_size_hectares} onChange={(e) => set('land_size_hectares', e.target.value)} placeholder="e.g. 2.5" />
        </Field>
        <Field label="Zone" htmlFor="f-zone"><Input id="f-zone" value={form.zone} onChange={(e) => set('zone', e.target.value)} /></Field>
        <Field label={t('auth.woreda')} htmlFor="f-woreda"><Input id="f-woreda" value={form.woreda} onChange={(e) => set('woreda', e.target.value)} /></Field>
        <Field label="Kebele" htmlFor="f-kebele"><Input id="f-kebele" value={form.kebele} onChange={(e) => set('kebele', e.target.value)} /></Field>
        <Field label="Village" htmlFor="f-village"><Input id="f-village" value={form.village} onChange={(e) => set('village', e.target.value)} /></Field>
        <Field label="Latitude" htmlFor="f-lat" error={errors.latitude} hint="Decimal degrees, e.g. 9.03"><Input id="f-lat" type="number" step="any" value={form.latitude} onChange={(e) => set('latitude', e.target.value)} /></Field>
        <Field label="Longitude" htmlFor="f-lon" error={errors.longitude} hint="Decimal degrees, e.g. 38.74"><Input id="f-lon" type="number" step="any" value={form.longitude} onChange={(e) => set('longitude', e.target.value)} /></Field>
        <Field label="Altitude (m)" htmlFor="f-alt"><Input id="f-alt" type="number" step="any" value={form.altitude_m} onChange={(e) => set('altitude_m', e.target.value)} placeholder="e.g. 2400" /></Field>
        <Field label="Ownership" htmlFor="f-ownership"><Select id="f-ownership" value={form.ownership} onChange={(e) => set('ownership', e.target.value)}><option value="">—</option><option value="owned">Owned</option><option value="rented">Rented</option><option value="shared">Shared / cooperative</option><option value="communal">Communal</option></Select></Field>
        <Field label="Soil type" htmlFor="f-soil"><Input id="f-soil" value={form.soil_type} onChange={(e) => set('soil_type', e.target.value)} placeholder="e.g. Nitisol, Vertisol, Cambisol, black soil" /></Field>
        <Field label="Soil pH" htmlFor="f-ph" error={errors.soil_ph}><Input id="f-ph" type="number" min="0" max="14" step="0.1" value={form.soil_ph} onChange={(e) => set('soil_ph', e.target.value)} placeholder="e.g. 6.4" /></Field>
        <Field label="Organic matter %" htmlFor="f-om"><Input id="f-om" type="number" min="0" max="100" step="0.1" value={form.soil_organic_matter} onChange={(e) => set('soil_organic_matter', e.target.value)} placeholder="from soil test" /></Field>
        <Field label="Soil test notes" htmlFor="f-soilnotes" className="sm:col-span-2"><Textarea id="f-soilnotes" value={form.soil_notes} onChange={(e) => set('soil_notes', e.target.value)} placeholder="e.g. Recent test date, nutrient levels, drainage, salinity…" maxLength={2000} /></Field>
        <Field label="Description" htmlFor="f-desc" className="sm:col-span-2"><Textarea id="f-desc" value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={2000} /></Field>
      </form>
    </Modal>
  );
}
