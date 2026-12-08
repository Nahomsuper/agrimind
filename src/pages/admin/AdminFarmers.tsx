import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useI18n } from '../../i18n';
import { useToast } from '../../lib/toast';
import { Badge, Button, EmptyState, Modal, PageHeader, SkeletonTable } from '../../components/ui';
import { fmtDate, fmtNum } from '../../lib/format';

interface Farmer { id: string; name: string; email: string; role: string; region: string | null; woreda: string | null; phone: string | null; active: number; created_at: string; farm_count: number; total_hectares: number; crop_count: number }

export default function AdminFarmers() {
  const { t } = useI18n(); const toast = useToast();
  const [farmers, setFarmers] = useState<Farmer[]>([]); const [loading, setLoading] = useState(true); const [q, setQ] = useState('');
  const [detail, setDetail] = useState<{ user: Farmer; farms: { id: string; name: string; region: string; land_size_hectares: number }[]; activities: { id: string; title: string; activity_date: string }[] } | null>(null);

  const query = new URLSearchParams(); if (q) query.set('q', q);
  useEffect(() => { const h = setTimeout(() => { setLoading(true); api<{ farmers: Farmer[] }>(`/admin/farmers?${query.toString()}`).then((d) => setFarmers(d.farmers)).catch((e: Error) => toast.error(e.message)).finally(() => setLoading(false)); }, 250); return () => clearTimeout(h); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const openDetail = async (id: string) => { try { const d = await api<{ user: Farmer; farms: { id: string; name: string; region: string; land_size_hectares: number }[]; activities: { id: string; title: string; activity_date: string }[] }>(`/admin/farmers/${id}`); setDetail(d); } catch (e) { toast.error((e as Error).message); } };

  return (
    <div>
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.farmers')} subtitle="Overview of registered farmers, professionals and agricultural businesses, their farms and activity." />

      <div className="mb-4"><input className="input max-w-md" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search farmers…" aria-label="Search farmers" /></div>

      {loading ? <SkeletonTable rows={6} /> : farmers.length === 0 ? <EmptyState title="No farmers" body="No farmer accounts match your search." /> : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="p-3.5">{t('common.name')}</th><th className="p-3.5">{t('auth.role')}</th><th className="p-3.5">{t('common.region')}</th><th className="p-3.5">Farms</th><th className="p-3.5">Hectares</th><th className="p-3.5">Crops</th><th className="p-3.5">{t('admin.active')}</th><th className="p-3.5"></th></tr></thead>
            <tbody>{farmers.map((f) => <tr key={f.id} className="border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-sage)]/40"><td className="p-3.5"><p className="font-medium">{f.name}</p><p className="text-xs text-[var(--color-ink-muted)]">{f.email}</p></td><td className="p-3.5">{f.role}</td><td className="p-3.5">{f.region ?? '—'}</td><td className="p-3.5">{f.farm_count}</td><td className="p-3.5">{fmtNum(f.total_hectares)}</td><td className="p-3.5">{f.crop_count}</td><td className="p-3.5"><Badge tone={f.active ? 'success' : 'danger'}>{f.active ? t('admin.active') : t('admin.deactivated')}</Badge></td><td className="p-3.5"><Button variant="ghost" size="sm" onClick={() => openDetail(f.id)}>View</Button></td></tr>)}</tbody>
          </table>
        </div>
      )}

      <Modal open={detail !== null} onClose={() => setDetail(null)} title={detail?.user.name ?? ''} wide>
        {detail ? <div className="flex flex-col gap-5">
          <div><p className="text-sm text-[var(--color-ink-muted)]">{detail.user.email} · {detail.user.role}{detail.user.region ? ` · ${detail.user.region}` : ''}{detail.user.phone ? ` · ${detail.user.phone}` : ''}</p><p className="mt-1 text-xs text-[var(--color-ink-muted)]">{t('admin.joined')} {fmtDate(detail.user.created_at)}</p></div>
          <div><h3 className="mb-2 text-sm font-semibold text-[var(--color-forest)]">Farms</h3>{detail.farms.length === 0 ? <p className="text-sm text-[var(--color-ink-muted)]">No farms.</p> : <ul className="flex flex-col gap-1.5 text-sm">{detail.farms.map((f) => <li key={f.id} className="flex justify-between border-b border-[var(--color-line)] pb-1.5"><span>{f.name} · {f.region}</span><span className="text-[var(--color-ink-muted)]">{fmtNum(f.land_size_hectares)} ha</span></li>)}</ul>}</div>
          <div><h3 className="mb-2 text-sm font-semibold text-[var(--color-forest)]">Recent activity</h3>{detail.activities.length === 0 ? <p className="text-sm text-[var(--color-ink-muted)]">No activity.</p> : <ul className="flex flex-col gap-1.5 text-sm">{detail.activities.slice(0, 12).map((a) => <li key={a.id} className="flex justify-between border-b border-[var(--color-line)] pb-1.5"><span>{a.title}</span><span className="text-[var(--color-ink-muted)]">{fmtDate(a.activity_date)}</span></li>)}</ul>}</div>
          <div className="flex justify-end"><Button variant="secondary" size="sm" onClick={() => setDetail(null)}>{t('common.close')}</Button></div>
        </div> : null}
      </Modal>
    </div>
  );
}
