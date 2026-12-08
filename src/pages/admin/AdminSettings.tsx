import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useI18n } from '../../i18n';
import { useToast } from '../../lib/toast';
import { Button, Card, Field, Input, PageHeader, Select, Skeleton, Textarea } from '../../components/ui';

interface SettingsResponse { settings: Record<string, string> }

export default function AdminSettings() {
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState<Record<string, string>>({}); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [regions, setRegions] = useState<string[]>([]);

  useEffect(() => { api<SettingsResponse>('/admin/settings').then((d) => setForm(d.settings)).catch(() => {}).finally(() => setLoading(false)); api<{ regions: { name: string }[] }>('/weather/regions').then((d) => setRegions(d.regions.map((r) => r.name))).catch(() => {}); }, []);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); try { await api('/admin/settings', { method: 'PATCH', body: form }); toast.success('Settings saved.'); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };

  if (loading) return <Skeleton lines={8} />;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.settings')} subtitle="Platform configuration. Secrets (API keys, passwords, tokens) are read from environment variables only and are never stored or returned." />
      <Card className="p-5 sm:p-6">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Application name" htmlFor="s-app-name"><Input id="s-app-name" value={form.app_name ?? ''} onChange={(e) => set('app_name', e.target.value)} placeholder="Agrimind" /></Field>
          <Field label="Tagline" htmlFor="s-tagline"><Input id="s-tagline" value={form.app_tagline ?? ''} onChange={(e) => set('app_tagline', e.target.value)} /></Field>
          <Field label="Support email" htmlFor="s-email"><Input id="s-email" type="email" value={form.support_email ?? ''} onChange={(e) => set('support_email', e.target.value)} /></Field>
          <Field label="Default region" htmlFor="s-region"><Select id="s-region" value={form.default_region ?? ''} onChange={(e) => set('default_region', e.target.value)}><option value="">—</option>{regions.map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
          <Field label="Default language" htmlFor="s-lang"><Select id="s-lang" value={form.default_language || 'en'} onChange={(e) => set('default_language', e.target.value)}><option value="en">English</option><option value="am">Amharic</option></Select></Field>
          <div className="sm:col-span-2 flex flex-col gap-3 rounded-lg border border-[var(--color-line)] p-4"><CheckRow id="registration_open" label="Registration open" checked={form.registration_open !== 'false'} onChange={(v) => set('registration_open', v ? 'true' : 'false')} /><CheckRow id="marketplace_enabled" label="Marketplace enabled" checked={form.marketplace_enabled !== 'false'} onChange={(v) => set('marketplace_enabled', v ? 'true' : 'false')} /></div>
          <Field label="Maintenance notice" htmlFor="s-maint" className="sm:col-span-2"><Textarea id="s-maint" value={form.maintenance_notice ?? ''} onChange={(e) => set('maintenance_notice', e.target.value)} placeholder="Optional notice shown to admins…" /></Field>
          <div className="sm:col-span-2 flex justify-end"><Button type="submit" loading={busy}>{t('common.saveChanges')}</Button></div>
        </form>
      </Card>
    </div>
  );
}

function CheckRow({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) { return <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium"><input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--color-forest)]" />{label}</label>; }
