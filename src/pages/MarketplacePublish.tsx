import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Button, Card, Field, Input, PageHeader, Select, Textarea } from '../components/ui';
import { CATEGORY_LABELS } from './Marketplace';

const UNITS = ['piece', 'kg', 'quintal', 'tonne', 'litre', 'sack', 'crate', 'bunch', 'hectare', 'day', 'service', 'bag', 'box'];

export default function MarketplacePublish() {
  const { t } = useI18n(); const toast = useToast(); const navigate = useNavigate(); const { user } = useAuth();
  const [form, setForm] = useState({
    title: '', description: '', category: 'seeds', price: '', currency: 'ETB', unit: '', quantity: '',
    region: user?.region ?? '', location: '', image_url: '', contact_phone: user?.phone ?? '', contact_email: user?.email ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [regions, setRegions] = useState<string[]>([]);

  useEffect(() => { api<{ regions: { name: string }[] }>('/weather/regions').then((d) => setRegions(d.regions.map((r) => r.name))).catch(() => {}); }, []);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (form.title.trim().length < 3) errs.title = 'Title is required (min 3 characters).';
    if (form.description.trim().length < 10) errs.description = 'Description is required (min 10 characters).';
    if (form.price === '' || !Number.isFinite(Number(form.price)) || Number(form.price) < 0) errs.price = 'Enter a valid price.';
    if (form.quantity !== '' && (Number(form.quantity) < 0 || !Number.isFinite(Number(form.quantity)))) errs.quantity = 'Invalid quantity.';
    if (form.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email)) errs.contact_email = 'Invalid email.';
    if (form.image_url && !/^https?:\/\//.test(form.image_url) && !form.image_url.startsWith('/')) errs.image_url = 'Image URL must start with http(s)://';
    setErrors(errs); return Object.keys(errs).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!validate()) return; setBusy(true);
    try {
      const d = await api<{ listing: { id: string } }>('/marketplace', { method: 'POST', body: {
        title: form.title, description: form.description, category: form.category, price: Number(form.price), currency: form.currency,
        unit: form.unit || null, quantity: form.quantity === '' ? null : Number(form.quantity), region: form.region || null,
        location: form.location || null, image_url: form.image_url || null, contact_phone: form.contact_phone || null, contact_email: form.contact_email || null,
      } });
      toast.success('Listing published.'); navigate(`/marketplace/${d.listing.id}`);
    } catch (e) { if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors); toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4"><Link to="/marketplace" className="inline-flex items-center gap-1 text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-forest)]"><ArrowLeft className="h-4 w-4" /> {t('marketplace.title')}</Link></div>
      <PageHeader title={t('marketplace.publish')} subtitle="Share seeds, fertilizer, equipment, produce or services with Ethiopian farmers and buyers." />
      <Card className="p-5 sm:p-6">
        <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label={t('marketplace.field.title')} htmlFor="m-title" required error={errors.title} className="sm:col-span-2"><Input id="m-title" value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={200} /></Field>
          <Field label={t('marketplace.field.description')} htmlFor="m-desc" required error={errors.description} className="sm:col-span-2"><Textarea id="m-desc" value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={5000} rows={5} placeholder="What you are selling, condition, quantity, terms, pickup or delivery, suitability…" /></Field>
          <Field label={t('common.category')} htmlFor="m-category"><Select id="m-category" value={form.category} onChange={(e) => set('category', e.target.value)}>{Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label={t('common.price')} htmlFor="m-price" required error={errors.price}><Input id="m-price" type="number" min="0" step="0.01" value={form.price} onChange={(e) => set('price', e.target.value)} /></Field>
          <Field label={t('market.currency')} htmlFor="m-currency"><Select id="m-currency" value={form.currency} onChange={(e) => set('currency', e.target.value)}><option value="ETB">ETB (Ethiopian Birr)</option><option value="USD">USD</option></Select></Field>
          <Field label={t('common.unit')} htmlFor="m-unit"><Select id="m-unit" value={form.unit} onChange={(e) => set('unit', e.target.value)}><option value="">—</option>{UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
          <Field label={t('common.quantity')} htmlFor="m-quantity" error={errors.quantity}><Input id="m-quantity" type="number" min="0" step="0.01" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} /></Field>
          <Field label={t('common.region')} htmlFor="m-region"><Select id="m-region" value={form.region} onChange={(e) => set('region', e.target.value)}><option value="">—</option>{regions.map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
          <Field label={t('common.location')} htmlFor="m-location"><Input id="m-location" value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="Market, town, woreda…" maxLength={200} /></Field>
          <Field label={t('marketplace.field.imageUrl')} htmlFor="m-image" error={errors.image_url} hint="Link to a photo of the product."><Input id="m-image" value={form.image_url} onChange={(e) => set('image_url', e.target.value)} /></Field>
          <Field label={t('marketplace.field.contactPhone')} htmlFor="m-phone"><Input id="m-phone" value={form.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} maxLength={40} /></Field>
          <Field label={t('marketplace.field.contactEmail')} htmlFor="m-email" error={errors.contact_email}><Input id="m-email" type="email" value={form.contact_email} onChange={(e) => set('contact_email', e.target.value)} maxLength={200} /></Field>
          <div className="sm:col-span-2 flex justify-end gap-3 border-t border-[var(--color-line)] pt-4"><Button variant="ghost" type="button" onClick={() => navigate('/marketplace')}>{t('common.cancel')}</Button><Button type="submit" loading={busy}>{t('marketplace.publish')}</Button></div>
        </form>
      </Card>
    </div>
  );
}
