import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '../components/ui';

export default function Profile() {
  const { user, refresh } = useAuth(); const { t, setLang } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ name: '', region: '', woreda: '', phone: '', language: 'en' });
  const [regions, setRegions] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' }); const [pwBusy, setPwBusy] = useState(false); const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => { if (user) setForm({ name: user.name, region: user.region ?? '', woreda: user.woreda ?? '', phone: user.phone ?? '', language: user.language ?? 'en' }); }, [user]);
  useEffect(() => { api<{ regions: { name: string }[] }>('/weather/regions').then((d) => setRegions(d.regions.map((r) => r.name))).catch(() => {}); }, []);

  const save = async (e: React.FormEvent) => { e.preventDefault(); if (form.name.trim().length < 2) { toast.error('Name is required.'); return; } setBusy(true); try { await api('/auth/profile', { method: 'PATCH', body: form }); await refresh(); setLang(form.language === 'am' ? 'am' : 'en'); toast.success('Profile saved.'); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  const changePassword = async (e: React.FormEvent) => { e.preventDefault(); setPwError(null); if (pw.newPassword.length < 8) { setPwError('New password must be at least 8 characters.'); return; } setPwBusy(true); try { await api('/auth/change-password', { method: 'POST', body: pw }); setPw({ currentPassword: '', newPassword: '' }); toast.success('Password changed.'); } catch (e) { setPwError((e as Error).message); } finally { setPwBusy(false); } };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
      <Card className="mb-5 p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-forest)] text-[var(--color-ivory)] font-semibold">{user?.name.slice(0, 1).toUpperCase()}</span><div><p className="font-semibold">{user?.name}</p><p className="text-sm text-[var(--color-ink-muted)]">{user?.email}</p></div></div><Badge tone="forest">{user?.role}</Badge></div>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label={t('auth.name')} htmlFor="p-name" required><Input id="p-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={120} /></Field>
          <Field label={t('auth.email')} htmlFor="p-email"><Input id="p-email" value={user?.email ?? ''} disabled /></Field>
          <Field label={t('common.region')} htmlFor="p-region"><Select id="p-region" value={form.region} onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))}><option value="">—</option>{regions.map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
          <Field label={t('auth.woreda')} htmlFor="p-woreda"><Input id="p-woreda" value={form.woreda} onChange={(e) => setForm((f) => ({ ...f, woreda: e.target.value }))} maxLength={120} /></Field>
          <Field label={t('auth.phone')} htmlFor="p-phone"><Input id="p-phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} maxLength={40} /></Field>
          <Field label={t('nav.language')} htmlFor="p-lang"><Select id="p-lang" value={form.language} onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}><option value="en">English</option><option value="am">አማርኛ (Amharic)</option></Select></Field>
          <div className="sm:col-span-2 flex justify-end"><Button type="submit" loading={busy}>{t('common.saveChanges')}</Button></div>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 text-base font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{t('profile.changePassword')}</h2>
        <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label={t('profile.currentPassword')} htmlFor="pw-current" required error={pwError ?? undefined} className="sm:col-span-2"><Input id="pw-current" type="password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} autoComplete="current-password" /></Field>
          <Field label={t('profile.newPassword')} htmlFor="pw-new" required hint={t('auth.passwordHint')} className="sm:col-span-2"><Input id="pw-new" type="password" value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} autoComplete="new-password" /></Field>
          <div className="sm:col-span-2 flex justify-end"><Button type="submit" variant="secondary" loading={pwBusy}>{t('profile.changePassword')}</Button></div>
        </form>
      </Card>
    </div>
  );
}