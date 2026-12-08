import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Store } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Button, ConfirmDialog, EmptyState, PageHeader, Select, SkeletonCards } from '../components/ui';
import { fmtNum, fmtRelative } from '../lib/format';
import { CATEGORY_LABELS } from './Marketplace';
import type { Listing } from '../lib/types';

export default function MarketplaceMine() {
  const { t } = useI18n(); const toast = useToast();
  const [listings, setListings] = useState<Listing[]>([]); const [loading, setLoading] = useState(true); const [deleteId, setDeleteId] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  const load = useCallback(async () => { setLoading(true); try { const d = await api<{ listings: Listing[] }>('/marketplace/mine'); setListings(d.listings); } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); } }, [toast]);
  useEffect(() => { load(); }, [load]);

  const updateStatus = async (id: string, status: string) => { try { await api(`/marketplace/${id}`, { method: 'PATCH', body: { status } }); toast.success('Listing updated.'); await load(); } catch (e) { toast.error((e as Error).message); } };
  const remove = async () => { if (!deleteId) return; setBusy(true); try { await api(`/marketplace/${deleteId}`, { method: 'DELETE' }); toast.success('Listing removed.'); setDeleteId(null); await load(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };

  return (
    <div>
      <PageHeader eyebrow={t('marketplace.title')} title={t('marketplace.manage')} subtitle="Edit status, review inquiries and manage your published listings." actions={<Link to="/marketplace/new"><Button><Plus className="h-4 w-4" /> {t('marketplace.publish')}</Button></Link>} />
      {loading ? <SkeletonCards count={3} /> : listings.length === 0 ? <EmptyState icon={<Store className="h-6 w-6" />} title="No listings yet" body="Publish seeds, fertilizer, equipment or produce to reach buyers." action={<Link to="/marketplace/new"><Button size="sm">{t('marketplace.publish')}</Button></Link>} /> : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="p-3.5">{t('marketplace.field.title')}</th><th className="p-3.5">{t('common.category')}</th><th className="p-3.5">{t('common.price')}</th><th className="p-3.5">{t('common.status')}</th><th className="p-3.5">{t('common.date')}</th><th className="p-3.5"></th></tr></thead>
            <tbody>
              {listings.map((l) => (
                <tr key={l.id} className="border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-sage)]/40">
                  <td className="p-3.5"><Link to={`/marketplace/${l.id}`} className="font-medium hover:underline">{l.title}</Link><p className="max-w-48 truncate text-xs text-[var(--color-ink-muted)]">{l.description}</p></td>
                  <td className="p-3.5">{CATEGORY_LABELS[l.category] ?? l.category}</td>
                  <td className="p-3.5 whitespace-nowrap">{fmtNum(l.price, 2)} {l.currency}{l.unit ? `/${l.unit}` : ''}</td>
                  <td className="p-3.5"><Select value={l.status} onChange={(e) => updateStatus(l.id, e.target.value)} className="py-1.5 text-xs" aria-label="Status"><option value="active">{t('marketplace.status.active')}</option><option value="sold">{t('marketplace.status.sold')}</option><option value="withdrawn">{t('marketplace.status.withdrawn')}</option><option value="removed">{t('marketplace.status.removed')}</option></Select></td>
                  <td className="p-3.5 whitespace-nowrap text-[var(--color-ink-muted)]">{fmtRelative(l.created_at)}</td>
                  <td className="p-3.5"><div className="flex items-center gap-1"><Link to={`/marketplace/${l.id}`}><Button variant="ghost" size="sm">{t('common.viewAll')}</Button></Link><Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={() => setDeleteId(l.id)}>{t('common.delete')}</Button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog open={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={remove} title={t('common.delete')} message={t('common.confirmDelete')} confirmLabel={t('common.delete')} loading={busy} />
    </div>
  );
}