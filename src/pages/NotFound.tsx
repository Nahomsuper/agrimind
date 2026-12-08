import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { Button } from '../components/ui';
import { useI18n } from '../i18n';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-ivory)] px-4 text-center">
      <Logo className="mb-8" />
      <p className="eyebrow">404</p>
      <h1 className="page-title">This page doesn’t exist</h1>
      <p className="page-subtitle">The page you’re looking for may have moved or doesn’t exist.</p>
      <div className="mt-8 flex gap-3"><Link to="/"><Button variant="secondary">{t('nav.home')}</Button></Link><Link to="/dashboard"><Button>{t('nav.dashboard')}</Button></Link></div>
    </div>
  );
}
