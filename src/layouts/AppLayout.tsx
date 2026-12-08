import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, MessageSquare, ScanLine, Sprout, CloudSun, Store, ChartLine, Bell, ShieldCheck,
  BookOpen, Settings, LogOut, Menu, X, Languages, Search, User, Building2, FlaskConical, Activity,
} from 'lucide-react';
import { useAuth, type User as AuthUser } from '../lib/auth';
import { useI18n } from '../i18n';
import { api } from '../lib/api';

interface NavItem { to: string; labelKey: string; icon: typeof LayoutDashboard; end?: boolean; adminOnly?: boolean }

const MAIN_NAV: NavItem[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/assistant', labelKey: 'nav.assistant', icon: MessageSquare },
  { to: '/disease', labelKey: 'nav.disease', icon: ScanLine },
  { to: '/pre-prediction', labelKey: 'nav.prepredict', icon: Activity },
  { to: '/farms', labelKey: 'nav.farms', icon: Sprout },
  { to: '/weather', labelKey: 'nav.weather', icon: CloudSun },
  { to: '/marketplace', labelKey: 'nav.marketplace', icon: Store },
  { to: '/market-intelligence', labelKey: 'nav.market', icon: ChartLine },
  { to: '/notifications', labelKey: 'nav.notifications', icon: Bell },
];

const INSIGHT_NAV: NavItem[] = [
  { to: '/content', labelKey: 'nav.content', icon: BookOpen },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/admin', labelKey: 'nav.admin', icon: ShieldCheck, end: true },
  { to: '/admin/users', labelKey: 'admin.users', icon: User },
  { to: '/admin/farmers', labelKey: 'admin.farmers', icon: Sprout },
  { to: '/admin/marketplace', labelKey: 'admin.marketplace', icon: Building2 },
  { to: '/admin/content', labelKey: 'admin.content', icon: FlaskConical },
  { to: '/admin/reports', labelKey: 'admin.reports', icon: ChartLine },
  { to: '/admin/settings', labelKey: 'admin.settings', icon: Settings },
  { to: '/admin/ai', labelKey: 'admin.ai', icon: FlaskConical },
];

function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const { t } = useI18n();
  return (
    <>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink key={item.to} to={item.to} end={item.end} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon className="h-[1.05rem] w-[1.05rem] shrink-0" aria-hidden />
            <span className="truncate">{t(item.labelKey)}</span>
          </NavLink>
        );
      })}
    </>
  );
}

function SearchBox() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{ type: string; id: string; title: string; link: string }[]>([]);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const handle = setTimeout(() => {
      api<{ results: { type: string; id: string; title: string; link: string }[] }>(`/search?q=${encodeURIComponent(q)}`)
        .then((d) => { setResults(d.results); setOpen(true); })
        .catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(handle);
  }, [q]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-faint)]" aria-hidden />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => results.length && setOpen(true)}
        placeholder={t('common.searchPlaceholder')}
        className="input pl-9 pr-3 py-2 text-sm"
        aria-label={t('common.search')}
        type="search"
      />
      {open && results.length > 0 ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.4rem)] z-50 overflow-hidden rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] shadow-[var(--shadow-pop)]">
          {results.map((r) => (
            <button key={`${r.type}:${r.id}`} type="button" className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-[var(--color-sage)]" onClick={() => { navigate(r.link); setOpen(false); setQ(''); }}>
              <Badge2 type={r.type} />
              <span className="truncate">{r.title}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Badge2({ type }: { type: string }) {
  return <span className="rounded-md bg-[var(--color-sage)] px-1.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-[var(--color-forest)]">{type}</span>;
}

interface NotificationItem { id: string; type: string; title: string; body: string | null; link: string | null; read: number; created_at: string }

function NotificationsBell() {
  const { t } = useI18n();
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const load = useCallback(() => {
    api<{ notifications: NotificationItem[]; unread: number }>('/notifications?').then((d) => { setUnread(d.unread); setItems(d.notifications.slice(0, 8)); }).catch(() => {});
  }, []);

  useEffect(() => { load(); const interval = setInterval(load, 60_000); return () => clearInterval(interval); }, [load]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const openItem = async (n: NotificationItem) => {
    if (!n.read) { await api(`/notifications/${n.id}`, { method: 'PATCH', body: { read: true } }).catch(() => {}); load(); }
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" className="icon-btn relative" aria-label={t('nav.notifications')} onClick={() => { setOpen((o) => !o); load(); }}>
        <Bell className="h-5 w-5" />
        {unread > 0 ? <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-accent)] px-1 text-[0.6rem] font-bold text-white">{unread > 99 ? '99+' : unread}</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(92vw,22rem)] overflow-hidden rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] shadow-[var(--shadow-pop)]">
          <div className="flex items-center justify-between border-b border-[var(--color-line)] px-4 py-2.5">
            <span className="text-sm font-semibold text-[var(--color-forest)]">{t('nav.notifications')}</span>
            <Link to="/notifications" className="text-xs text-[var(--color-accent-deep)] hover:underline" onClick={() => setOpen(false)}>{t('common.viewAll')}</Link>
          </div>
          <div className="max-h-80 overflow-auto">
            {items.length === 0 ? <p className="px-4 py-6 text-center text-sm text-[var(--color-ink-muted)]">{t('notifications.empty.title')}</p> : items.map((n) => (
              <button key={n.id} type="button" className={`flex w-full flex-col gap-0.5 px-4 py-2.5 text-left hover:bg-[var(--color-sage)] ${n.read ? 'opacity-60' : ''}`} onClick={() => openItem(n)}>
                <span className="text-sm font-medium leading-snug">{n.title}</span>
                {n.body ? <span className="line-clamp-2 text-xs text-[var(--color-ink-muted)]">{n.body}</span> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function LanguageToggle() {
  const { lang, setLang, t } = useI18n();
  return (
    <button type="button" className="icon-btn" onClick={() => setLang(lang === 'en' ? 'am' : 'en')} aria-label={t('nav.language')} title={t('nav.language')}>
      <Languages className="h-5 w-5" />
      <span className="sr-only">{lang === 'en' ? 'አማርኛ' : 'English'}</span>
    </button>
  );
}

function UserMenu({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button type="button" className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--color-sage)]" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-forest)] text-xs font-semibold text-[var(--color-ivory)]">{user.name.slice(0, 1).toUpperCase()}</span>
        <span className="hidden max-w-32 truncate text-sm font-medium sm:inline">{user.name}</span>
      </button>
      {open ? (
        <div className="absolute right-0 top-[calc(100%+0.4rem)] z-50 w-52 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-1.5 shadow-[var(--shadow-pop)]" role="menu">
          <Link to="/profile" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-[var(--color-sage)]" onClick={() => setOpen(false)}><User className="h-4 w-4" /> {t('nav.profile')}</Link>
          {user.role === 'admin' ? <Link to="/admin" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-[var(--color-sage)]" onClick={() => setOpen(false)}><ShieldCheck className="h-4 w-4" /> {t('nav.admin')}</Link> : null}
          <button type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]" onClick={onLogout}><LogOut className="h-4 w-4" /> {t('nav.signOut')}</button>
        </div>
      ) : null}
    </div>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => { await logout(); navigate('/'); };

  const isAdmin = user?.role === 'admin';
  const mobileNav = [...MAIN_NAV.slice(0, 5), { to: '/notifications', labelKey: 'nav.notifications', icon: Bell }];

  return (
    <div className="app-shell">
      {/* Desktop sidebar */}
      <aside className="app-sidebar">
        <Link to="/dashboard" className="flex items-center gap-2 px-2 pb-4 pt-1 text-[#F6F3EA]"><LogoMarkLight /><span className="logo-wordmark text-[#F6F3EA]">Agrimind</span></Link>
        <div className="flex-1 overflow-auto">
          <p className="nav-section">{t('nav.main')}</p>
          <NavList items={MAIN_NAV} />
          <p className="nav-section">{t('nav.insights')}</p>
          <NavList items={INSIGHT_NAV} />
          {isAdmin ? <>
            <p className="nav-section">{t('nav.admin')}</p>
            <NavList items={ADMIN_NAV} />
          </> : null}
        </div>
        <div className="mt-auto border-t border-white/10 pt-3">
          <p className="px-2 pb-1 text-[0.68rem] text-[#93a494]">{t('app.tagline')}</p>
          <p className="px-2 text-[0.68rem] text-[#93a494]" lang="am">አግሪማይንድ · {lang === 'am' ? 'አማርኛ' : 'Amharic ready'}</p>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-[80] bg-[rgb(13_36_23/0.45)] lg:hidden" onClick={() => setMobileOpen(false)} role="presentation">
          <div className="h-full w-72 overflow-auto bg-[var(--color-forest)] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 text-[#F6F3EA]"><LogoMarkLight /><span className="logo-wordmark text-[#F6F3EA]">Agrimind</span></Link>
              <button type="button" className="icon-btn text-white" onClick={() => setMobileOpen(false)} aria-label={t('common.close')}><X className="h-5 w-5" /></button>
            </div>
            <NavList items={[...MAIN_NAV, ...INSIGHT_NAV, ...(isAdmin ? ADMIN_NAV : [])]} onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="app-main">
        <header className="app-topbar">
          <button type="button" className="icon-btn lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t('common.actions')}><Menu className="h-5 w-5" /></button>
          <div className="flex flex-1 items-center gap-3">
            <Link to="/dashboard" className="flex items-center gap-2 lg:hidden"><LogoMarkLight dark /></Link>
            <SearchBox />
          </div>
          <div className="flex items-center gap-1.5">
            <LanguageToggle />
            <NotificationsBell />
            {user ? <UserMenu user={user} onLogout={handleLogout} /> : null}
          </div>
        </header>
        <main className="app-content" key={location.pathname}>
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--color-line)] bg-[var(--color-paper)] px-2 pb-[env(safe-area-inset-bottom)] pt-1 lg:hidden" aria-label="Mobile">
        <div className="flex items-center justify-around">
          {mobileNav.slice(0, 4).map((item) => { const Icon = item.icon; return (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-[0.68rem] ${isActive ? 'text-[var(--color-forest)] font-semibold' : 'text-[var(--color-ink-muted)]'}`}>
              <Icon className="h-5 w-5" /> <span className="truncate max-w-16">{t(item.labelKey)}</span>
            </NavLink>
          );})}
          <button type="button" onClick={() => setMobileOpen(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[0.68rem] text-[var(--color-ink-muted)]"><Menu className="h-5 w-5" /><span>{t('common.actions')}</span></button>
        </div>
      </nav>
    </div>
  );
}

function LogoMarkLight({ dark = false }: { dark?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" width={28} height={28} fill="none" aria-hidden style={{ color: dark ? 'var(--color-forest)' : '#E8D8BD' }}>
      <path d="M4 36c9 0 9-5 18-5s9 5 18 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4 28c9 0 9-5 18-5s9 5 18 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.72" />
      <path d="M4 20c9 0 9-5 18-5s9 5 18 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.48" />
      <path d="M30 13.5 33.5 10" stroke="var(--color-accent,#B07C3E)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="35" cy="8.5" r="3.2" fill="var(--color-accent,#B07C3E)" />
    </svg>
  );
}
