import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Phone, Mail, Store } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, PageHeader, Select, Skeleton, Textarea } from '../components/ui';
import { fmtNum, fmtDate } from '../lib/format';
import { CATEGORY_LABELS } from './Marketplace';
import type { Listing } from '../lib/types';

interface Inquiry { id: string; message: string; created_at: string; from_name: string; from_email: string }

export default function MarketplaceListing() {
  const { listingId } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [listing, setListing] = useState<Listing | null>(null);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!listingId) return;
    setLoading(true); setError(null);
    try { const d = await api<{ listing: Listing; inquiries: Inquiry[]; isOwner: boolean }>(`/marketplace/${listingId}`); setListing(d.listing); setInquiries(d.inquiries ?? []); setIsOwner(d.isOwner); }
    catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, [listingId]);

  useEffect(() => { load(); }, [load]);

  const sendInquiry = async (e: React.FormEvent) => { e.preventDefault(); if (!listingId || !message.trim()) { setMsgError('Write a message.'); return; } setSending(true); setMsgError(null); try { await api(`/marketplace/${listingId}/inquiries`, { method: 'POST', body: { message } }); toast.success(t('marketplace.inquiry.sent')); setMessage(''); } catch (e) { setMsgError((e as Error).message); } finally { setSending(false); } };

  const updateStatus = async (status: string) => { if (!listingId) return; try { await api(`/marketplace/${listingId}`, { method: 'PATCH', body: { status } }); toast.success('Listing updated.'); load(); } catch (e) { toast.error((e as Error).message); } };
  const remove = async () => { if (!listingId) return; try { await api(`/marketplace/${listingId}`, { method: 'DELETE' }); toast.success('Listing removed.'); navigate('/marketplace/mine'); } catch (e) { toast.error((e as Error).message); } finally { setConfirmDelete(false); } };

  if (loading) return <Skeleton lines={8} />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!listing) return <EmptyState title="Listing not found" body="This listing may have been removed." />;

  return (
    <div>
      <div className="mb-4"><Link to="/marketplace" className="inline-flex items-center gap-1 text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-forest)]"><ArrowLeft className="h-4 w-4" /> {t('marketplace.title')}</Link></div>
      <PageHeader eyebrow={CATEGORY_LABELS[listing.category] ?? listing.category} title={listing.title} subtitle={listing.region ?? undefined} />

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {listing.image_url ? <img src={listing.image_url} alt={listing.title} className="mb-5 max-h-96 w-full rounded-xl object-cover" /> : <div className="mb-5 flex h-56 items-center justify-center rounded-xl bg-[var(--color-sage)]"><Store className="h-10 w-10 text-[var(--color-sage-deep)]" /></div>}
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">{t('marketplace.listingDetails')}</h2>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-ink-muted)]">{listing.description}</p>
          </Card>
        </div>

        <div className="flex flex-col gap-5 lg:col-span-5">
          <Card className="p-5">
            <p className="text-2xl font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{fmtNum(listing.price, 2)} <span className="text-sm font-normal text-[var(--color-ink-muted)]">{listing.currency}{listing.unit ? ` / ${listing.unit}` : ''}</span></p>
            {listing.quantity !== null ? <p className="mt-1 text-sm text-[var(--color-ink-muted)]">Available: {fmtNum(listing.quantity, 0)}</p> : null}
            <dl className="mt-4 grid gap-2 text-sm">
              <Row k={t('marketplace.seller')} v={listing.seller_name ?? null} /><Row k={t('common.region')} v={listing.region} /><Row k={t('common.location')} v={listing.location} /><Row k={t('common.date')} v={fmtDate(listing.created_at)} />
              {listing.contact_phone ? <Row k={t('marketplace.field.contactPhone')} v={listing.contact_phone} icon={<Phone className="h-3.5 w-3.5" />} /> : null}
              {listing.contact_email ? <Row k={t('marketplace.field.contactEmail')} v={listing.contact_email} icon={<Mail className="h-3.5 w-3.5" />} /> : null}
            </dl>
            {listing.location ? <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)]"><MapPin className="h-3.5 w-3.5" />{listing.location}</p> : null}
            <Badge tone={listing.status === 'active' ? 'success' : 'neutral'} className="mt-4">{t(`marketplace.status.${listing.status}`) || listing.status}</Badge>
          </Card>

          {isOwner ? (
            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">{t('marketplace.manage')}</h2>
              <div className="flex flex-col gap-3">
                <Field label={t('common.status')} htmlFor="status"><Select id="status" value={listing.status} onChange={(e) => updateStatus(e.target.value)}><option value="active">{t('marketplace.status.active')}</option><option value="sold">{t('marketplace.status.sold')}</option><option value="withdrawn">{t('marketplace.status.withdrawn')}</option><option value="removed">{t('marketplace.status.removed')}</option></Select></Field>
                <Button variant="danger" onClick={() => setConfirmDelete(true)}>{t('common.delete')}</Button>
              </div>
              <div className="mt-5 border-t border-[var(--color-line)] pt-4"><h3 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">{t('marketplace.inquiries')} ({inquiries.length})</h3>
                {inquiries.length === 0 ? <p className="text-xs text-[var(--color-ink-muted)]">{t('marketplace.noInquiries')}</p> : <ul className="flex flex-col gap-3">{inquiries.map((i) => <li key={i.id} className="rounded-lg border border-[var(--color-line)] p-3 text-sm"><p className="whitespace-pre-wrap leading-relaxed">{i.message}</p><p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">{i.from_name} · {i.from_email} · {fmtRelativeSafe(i.created_at)}</p></li>)}</ul>}
              </div>
            </Card>
          ) : user ? (
            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-[var(--color-forest)]">{t('marketplace.contact')}</h2>
              <form onSubmit={sendInquiry} noValidate className="flex flex-col gap-3">
                <Field label={t('marketplace.message')} htmlFor="inquiry-msg" error={msgError ?? undefined}><Textarea id="inquiry-msg" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} placeholder="Introduce yourself, what you need, quantity, price and delivery…" rows={4} /></Field>
                <Button type="submit" loading={sending} disabled={listing.status !== 'active'}>{t('marketplace.contact')}</Button>
              </form>
            </Card>
          ) : null}
        </div>
      </div>

      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={remove} title={t('common.delete')} message={t('common.confirmDelete')} confirmLabel={t('common.delete')} />
    </div>
  );
}

function Row({ k, v, icon }: { k: string; v: string | null; icon?: React.ReactNode }) { return <div className="flex justify-between gap-4 border-b border-[var(--color-line)] pb-2 last:border-0"><dt className="flex items-center gap-1.5 text-[var(--color-ink-muted)]">{icon}{k}</dt><dd className="text-right font-medium">{v ?? '—'}</dd></div>; }
function fmtRelativeSafe(iso: string) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(); }
