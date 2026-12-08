import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { Button, Field, Input, Select } from '../components/ui';
import { useAuth, type Role } from '../lib/auth';
import { useI18n } from '../i18n';
import { ApiError } from '../lib/api';

export default function Register() {
  const { t, lang, setLang } = useI18n(); const { register } = useAuth(); const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', role: 'farmer' as Role, region: '', woreda: '', phone: '' });
  const [regions, setRegions] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({}); const [formError, setFormError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => { fetch('/api/meta').then((r) => r.json()).then((d) => setRegions((d.regions ?? []).map((x: { name: string }) => x.name))).catch(() => {}); }, []);

  const validate = (): boolean => { const errs: Record<string, string> = {}; if (form.name.trim().length < 2) errs.name = 'Full name is required.'; if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Enter a valid email.'; if (form.password.length < 8) errs.password = 'At least 8 characters.'; else if (!/[a-zA-Z]/.test(form.password) || !/[0-9]/.test(form.password)) errs.password = 'Include letters and numbers.'; if (form.password !== form.confirm) errs.confirm = 'Passwords do not match.'; setErrors(errs); return Object.keys(errs).length === 0; };

  const submit = async (e: React.FormEvent) => { e.preventDefault(); setFormError(null); if (!validate()) return; setBusy(true); try { await register({ name: form.name.trim(), email: form.email.trim(), password: form.password, role: form.role, region: form.region || undefined, woreda: form.woreda || undefined, phone: form.phone || undefined, language: lang }); navigate('/dashboard', { replace: true }); } catch (e) { if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors); setFormError(e instanceof ApiError ? e.message : t('auth.register.failed')); } finally { setBusy(false); } };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-ivory)] px-4 py-12">
      <div className="w-full max-w-xl">
        <Link to="/" className="mb-8 flex justify-center"><Logo /></Link>
        <div className="card p-7 sm:p-8" style={{ borderRadius: 16 }}>
          <h1 className="font-display text-2xl text-[var(--color-forest)]">{t('auth.register.title')}</h1>
          <p className="mt-1.5 text-sm text-[var(--color-ink-muted)]">{t('auth.register.subtitle')}</p>
          <form onSubmit={submit} noValidate className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label={t('auth.name')} htmlFor="name" required error={errors.name} className="sm:col-span-2"><Input id="name" value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" maxLength={120} /></Field>
            <Field label={t('auth.email')} htmlFor="email" required error={errors.email}><Input id="email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" maxLength={200} /></Field>
            <Field label={t('auth.phone')} htmlFor="phone"><Input id="phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" maxLength={40} placeholder="+251…" /></Field>
            <Field label={t('auth.password')} htmlFor="password" required error={errors.password} hint={t('auth.passwordHint')}><Input id="password" type="password" value={form.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" maxLength={200} /></Field>
            <Field label="Confirm password" htmlFor="confirm" required error={errors.confirm}><Input id="confirm" type="password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} autoComplete="new-password" maxLength={200} /></Field>
            <Field label={t('auth.role')} htmlFor="role"><Select id="role" value={form.role} onChange={(e) => set('role', e.target.value as Role)}><option value="farmer">{t('auth.role.farmer')}</option><option value="professional">{t('auth.role.professional')}</option><option value="business">{t('auth.role.business')}</option></Select></Field>
            <Field label={t('common.region')} htmlFor="region"><Select id="region" value={form.region} onChange={(e) => set('region', e.target.value)}><option value="">—</option>{regions.map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
            <Field label={t('auth.woreda')} htmlFor="woreda"><Input id="woreda" value={form.woreda} onChange={(e) => set('woreda', e.target.value)} maxLength={120} /></Field>
            <Field label={t('nav.language')} htmlFor="language"><Select id="language" value={lang} onChange={(e) => setLang(e.target.value === 'am' ? 'am' : 'en')}><option value="en">{t('auth.lang.en')}</option><option value="am">{t('auth.lang.am')}</option></Select></Field>
            {formError ? <p className="rounded-lg border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)] sm:col-span-2" role="alert">{formError}</p> : null}
            <div className="sm:col-span-2"><Button type="submit" size="lg" loading={busy} className="w-full">{t('auth.register.action')}</Button></div>
          </form>
          <p className="mt-5 text-center text-sm text-[var(--color-ink-muted)]">{t('auth.hasAccount')} <Link to="/login" className="font-medium text-[var(--color-accent-deep)] hover:underline">{t('nav.signIn')}</Link></p>
        </div>
      </div>
    </div>
  );
}
