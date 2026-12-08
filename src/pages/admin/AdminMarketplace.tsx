import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useI18n } from '../../i18n';
import { useToast } from '../../lib/toast';
import { Button, ConfirmDialog, EmptyState, PageHeader, Select, SkeletonTable } from '../../components/ui';
import { fmtDate, fmtNum } from '../../lib/format';
import { CATEGORY_LABELS } from '../Marketplace';

interface AdminListing { id: string; title: string; description: string; category: string; price: number; currency: string; unit: string | null; region: string | null; location: string | null; status: string; created_at: string; seller_name: string; seller_email: string; user_id: string }

const STATUSES = ['active', 'sold', 'withdrawn', 'removed'];

export default function AdminMarketplace() {
  const { t } = useI18n(); const toast = useToast();
  const [listings, setListings] = useState<AdminListing[]>([]); const [loading, setLoading] = useState(true); const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [deleteId, setDeleteId] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  const query = new URLSearchParams(); if (q) query.set('q', q); if (status) query.set('status', status);
  const load = useCallback(async (qs: string) => { setLoading(true); try { const d = await api<{ listings: AdminListing[] }>(`/admin/marketplace?${qs}`); setListings(d.listings); } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); } }, [toast]);
  useEffect(() => { const h = setTimeout(() => load(query.toString()), 250); return () => clearTimeout(h); }, [q, status, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateStatus = async (id: string, s: string) => { try { await api(`/admin/marketplace/${id}`, { method: 'PATCH', body: { status: s } }); await load(query.toString()); } catch (e) { toast.error((e as Error).message); } };
  const remove = async (id: string) => { setBusy(true); try { await api(`/marketplace/${id}`, { method: 'DELETE' }); toast.success('Listing removed.'); setDeleteId(null); await load(query.toString()); } catch (e) { /* admin can update status to removed instead */ await updateStatus(id, 'removed'); setDeleteId(null); } finally { setBusy(false); } };

  return (
    <div>
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.marketplace')} subtitle="Review, moderate and manage marketplace listings." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search listings…" aria-label="Search listings" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('common.status')}><option value="">{t('common.all')} statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
      </div>

      {loading ? <SkeletonTable rows={6} /> : listings.length === 0 ? <EmptyState title="No listings" body="No marketplace listings match." /> : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[860px] text-sm">
            <thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="p-3.5">{t('marketplace.field.title')}</th><th className="p-3.5">{t('marketplace.seller')}</th><th className="p-3.5">{t('common.category')}</th><th className="p-3.5">Price</th><th className="p-3.5">{t('common.region')}</th><th className="p-3.5">{t('common.status')}</th><th className="p-3.5">{t('common.date')}</th><th className="p-3.5"></th></tr></thead>
            <tbody>{listings.map((l) => <tr key={l.id} className="border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-sage)]/40"><td className="p-3.5"><Link to={`/marketplace/${l.id}`} className="font-medium hover:underline">{l.title}</Link><p className="max-w-48 truncate text-xs text-[var(--color-ink-muted)]">{l.description}</p></td><td className="p-3.5"><p>{l.seller_name}</p><p className="text-xs text-[var(--color-ink-muted)]">{l.seller_email}</p></td><td className="p-3.5">{CATEGORY_LABELS[l.category] ?? l.category}</td><td className="p-3.5 whitespace-nowrap">{fmtNum(l.price, 2)} {l.currency}{l.unit ? `/${l.unit}` : ''}</td><td className="p-3.5">{l.region ?? '—'}</td><td className="p-3.5"><Select value={l.status} onChange={(e) => updateStatus(l.id, e.target.value)} className="py-1.5 text-xs" aria-label="Status">{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</Select></td><td className="p-3.5 whitespace-nowrap text-[var(--color-ink-muted)]">{fmtDate(l.created_at)}</td><td className="p-3.5"><Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={() => setDeleteId(l.id)}>{t('common.delete')}</Button></td></tr>)}</tbody>
          </table>
        </div>
      )}

      <ConfirmDialog open={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={() => deleteId && remove(deleteId)} title={t('common.delete')} message={t('common.confirmDelete')} confirmLabel={t('common.delete')} loading={busy} />
    </div>
  );
}