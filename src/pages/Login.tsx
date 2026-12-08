import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '../components/Logo';
import { Button, Field, Input } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';
import { ApiError } from '../lib/api';

export default function Login() {
  const { t } = useI18n(); const { login } = useAuth(); const navigate = useNavigate(); const location = useLocation();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({}); const [formError, setFormError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError(null); const errs: Record<string, string> = {};
    if (!email.trim()) errs.email = 'Email is required.'; else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Enter a valid email.';
    if (!password) errs.password = 'Password is required.';
    setErrors(errs); if (Object.keys(errs).length) return;
    setBusy(true);
    try { await login(email.trim(), password); navigate(from, { replace: true }); }
    catch (e) { setFormError(e instanceof ApiError ? e.message : t('auth.login.failed')); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-ivory)] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-5"><Link to="/" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-ink-muted)] transition hover:bg-[var(--color-sage)] hover:text-[var(--color-forest)]"><ArrowLeft className="h-4 w-4" /> {t('auth.backHome')}</Link></div>
        <Link to="/" className="mb-8 flex justify-center"><Logo /></Link>
        <div className="card p-7 sm:p-8" style={{ borderRadius: 16 }}>
          <h1 className="font-display text-2xl text-[var(--color-forest)]">{t('auth.login.title')}</h1>
          <p className="mt-1.5 text-sm text-[var(--color-ink-muted)]">{t('auth.login.subtitle')}</p>
          <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-4">
            <Field label={t('auth.email')} htmlFor="email" required error={errors.email}><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></Field>
            <Field label={t('auth.password')} htmlFor="password" required error={errors.password}><Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            {formError ? <p className="rounded-lg border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]" role="alert">{formError}</p> : null}
            <Button type="submit" size="lg" loading={busy} className="w-full">{t('auth.login.action')}</Button>
          </form>
          <p className="mt-5 text-center text-sm text-[var(--color-ink-muted)]">{t('auth.noAccount')} <Link to="/register" className="font-medium text-[var(--color-accent-deep)] hover:underline">{t('nav.register')}</Link></p>
        </div>
      </div>
    </div>
  );
}
