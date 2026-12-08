import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Sprout, Store, FileText, ChartLine, Settings, ShieldCheck, BookOpen, FlaskConical, ScanLine, MessageSquare } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../lib/api';
import { useI18n } from '../../i18n';
import { Badge, Card, PageHeader, Skeleton } from '../../components/ui';

interface Analytics { totals: Record<string, number>; byRole: { role: string; count: number }[]; listingsByCategory: { category: string; count: number }[]; farmsByRegion: { region: string; count: number }[]; cropsByType: { name: string; count: number }[]; diagnosisByStatus: { status: string; count: number }[]; registrationsOverTime: { month: string; count: number }[] }

const COLORS = ['#14331f', '#2f6b44', '#b07c3e', '#c2a15b', '#3a6b7a', '#b06a45', '#1e4630', '#8a958a'];

const QUICK = [
  { to: '/admin/users', labelKey: 'admin.users', icon: Users },
  { to: '/admin/farmers', labelKey: 'admin.farmers', icon: Sprout },
  { to: '/admin/marketplace', labelKey: 'admin.marketplace', icon: Store },
  { to: '/admin/content', labelKey: 'admin.content', icon: BookOpen },
  { to: '/admin/reports', labelKey: 'admin.reports', icon: FileText },
  { to: '/admin/analytics', labelKey: 'admin.analytics', icon: ChartLine }, // alias handled below
  { to: '/admin/settings', labelKey: 'admin.settings', icon: Settings },
  { to: '/admin/ai', labelKey: 'admin.ai', icon: FlaskConical },
];

export default function AdminOverview() {
  const { t } = useI18n(); const [data, setData] = useState<Analytics | null>(null); const [ai, setAi] = useState<{ configured: boolean; provider: string; model: string } | null>(null);

  useEffect(() => { api<Analytics>('/admin/analytics').then(setData).catch(() => {}); api<{ configured: boolean; provider: string; model: string }>('/admin/ai').then(setAi).catch(() => {}); }, []);

  if (!data) return <Skeleton lines={8} />;
  const totals = data.totals;

  const stats = [
    { label: 'Users', value: totals.users, icon: Users, sub: `${totals.farmers} farmers · ${totals.professionals} professionals` },
    { label: 'Farmers', value: totals.farmers, icon: Sprout, sub: `${totals.farms} farms · ${fmt(totals.totalHectares)} ha` },
    { label: 'Marketplace', value: totals.activeListings, icon: Store, sub: `${totals.listings} listings · ${totals.inquiries} inquiries` },
    { label: 'Crop diagnoses', value: totals.diagnoses, icon: ScanLine },
    { label: 'Conversations', value: totals.conversations, icon: MessageSquare, sub: `${totals.messages} messages` },
    { label: 'Market prices', value: totals.marketPrices, icon: ChartLine, sub: `${totals.verifiedPrices} verified` },
    { label: 'Content', value: totals.content, icon: BookOpen },
    { label: 'Activities', value: totals.activities, icon: ShieldCheck },
  ];

  return (
    <div>
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.title')} subtitle={t('admin.subtitle')} />

      {/* AI status */}
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3"><FlaskConical className="h-5 w-5 text-[var(--color-accent)]" /><div><p className="text-sm font-semibold text-[var(--color-forest)]">{t('admin.ai')}</p><p className="text-xs text-[var(--color-ink-muted)]">Provider: {ai?.provider ?? '…'} · Model: {ai?.model ?? '…'}</p></div></div>
          <Badge tone={ai?.configured ? 'success' : 'warning'}>{ai?.configured ? 'API key configured' : 'API key not configured'}</Badge>
          <Link to="/admin/ai" className="text-sm font-medium text-[var(--color-accent-deep)] hover:underline">Configure →</Link>
        </div>
      </Card>

      {/* Stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => { const Icon = s.icon; return <Card key={s.label} className="p-4"><div className="flex items-center gap-2 text-[var(--color-ink-muted)]"><Icon className="h-4.5 w-4.5" /><span className="text-xs font-medium uppercase tracking-wide">{s.label}</span></div><p className="mt-2 text-2xl font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{fmt(s.value)}</p>{s.sub ? <p className="mt-1 truncate text-xs text-[var(--color-ink-muted)]">{s.sub}</p> : null}</Card>; })}
      </div>

      <div className="mb-6 grid gap-5 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4"><h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">Users by role</h2>{data.byRole.length === 0 ? <p className="py-6 text-center text-sm text-[var(--color-ink-muted)]">No users.</p> : <div className="h-56"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.byRole} dataKey="count" nameKey="role" innerRadius={40} outerRadius={75} stroke="none">{data.byRole.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>}<ul className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-[var(--color-ink-muted)]">{data.byRole.map((r) => <li key={r.role}>{r.role}: {r.count}</li>)}</ul></Card>
        <Card className="p-5 lg:col-span-4"><h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">Farms by region</h2>{data.farmsByRegion.length === 0 ? <p className="py-6 text-center text-sm text-[var(--color-ink-muted)]">No farms.</p> : <div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.farmsByRegion.slice(0, 8)} margin={{ left: -16 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} /><XAxis dataKey="region" tick={{ fontSize: 9 }} interval={0} angle={-20} textAnchor="end" height={44} /><YAxis tick={{ fontSize: 10 }} allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="var(--color-forest)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>}</Card>
        <Card className="p-5 lg:col-span-4"><h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">Crop mix</h2>{data.cropsByType.length === 0 ? <p className="py-6 text-center text-sm text-[var(--color-ink-muted)]">No crops.</p> : <div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.cropsByType.slice(0, 8)} layout="vertical" margin={{ left: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" horizontal={false} /><XAxis type="number" tick={{ fontSize: 10 }} allowDecimals={false} /><YAxis type="category" dataKey="name" width={74} tick={{ fontSize: 10 }} /><Tooltip /><Bar dataKey="count" fill="var(--color-accent)" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>}</Card>
      </div>

      {/* Quick links */}
      <Card className="p-5"><h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">Quick navigation</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{QUICK.filter((q) => q.to !== '/admin/analytics').map((q) => { const Icon = q.icon; return <Link key={q.to} to={q.to} className="flex items-center gap-2.5 rounded-lg border border-[var(--color-line)] p-3 text-sm font-medium hover:border-[var(--color-forest)] hover:bg-[var(--color-sage)] transition"><Icon className="h-4.5 w-4.5 text-[var(--color-accent)]" />{t(q.labelKey)}</Link>; })}</div></Card>
    </div>
  );
}

function fmt(n: number | undefined): string { return (n ?? 0).toLocaleString('en-US', { maximumFractionDigits: 1 }); }
