import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CloudRain, CalendarDays, Droplets, HeartPulse, Store, Info, CheckCheck, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Select, Skeleton } from '../components/ui';
import { fmtRelative } from '../lib/format';
import type { NotificationItem } from '../lib/types';

const TYPE_META: Record<string, { icon: typeof Bell; labelKey: string }> = {
  weather_alert: { icon: CloudRain, labelKey: 'notifications.type.weather_alert' },
  schedule: { icon: CalendarDays, labelKey: 'notifications.type.schedule' },
  irrigation: { icon: Droplets, labelKey: 'notifications.type.irrigation' },
  crop_health: { icon: HeartPulse, labelKey: 'notifications.type.crop_health' },
  ai_recommendation: { icon: Bell, labelKey: 'notifications.type.ai_recommendation' },
  marketplace: { icon: Store, labelKey: 'notifications.type.marketplace' },
  system: { icon: Info, labelKey: 'notifications.type.system' },
};

const TYPES = Object.keys(TYPE_META);

export default function Notifications() {
  const { t } = useI18n(); const toast = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]); const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState(''); const [readFilter, setReadFilter] = useState(''); const [confirmClear, setConfirmClear] = useState(false); const [deleteId, setDeleteId] = useState<string | null>(null); const [running, setRunning] = useState(false);

  const query = new URLSearchParams(); if (typeFilter) query.set('type', typeFilter); if (readFilter) query.set('read', readFilter);

  const load = useCallback(async (qs: string) => { setLoading(true); setError(null); try { const d = await api<{ notifications: NotificationItem[]; unread: number }>(`/notifications?${qs}`); setNotifications(d.notifications); setUnread(d.unread); } catch (e) { setError((e as Error).message); } finally { setLoading(false); } }, []);

  useEffect(() => { load(query.toString()); }, [typeFilter, readFilter, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const markRead = async (n: NotificationItem, read = true) => { try { await api(`/notifications/${n.id}`, { method: 'PATCH', body: { read } }); await load(query.toString()); } catch (e) { toast.error((e as Error).message); } };
  const markAllRead = async () => { try { await api('/notifications/read-all', { method: 'POST' }); await load(query.toString()); } catch (e) { toast.error((e as Error).message); } };
  const runChecks = async () => { setRunning(true); try { await api('/notifications/run-checks', { method: 'POST' }); await load(query.toString()); toast.success('Checks complete.'); } catch (e) { toast.error((e as Error).message); } finally { setRunning(false); } };
  const remove = async (id: string) => { try { await api(`/notifications/${id}`, { method: 'DELETE' }); await load(query.toString()); } catch (e) { toast.error((e as Error).message); } finally { setDeleteId(null); } };
  const clearRead = async () => { /* remove read one by one (server has no bulk endpoint) */ const read = notifications.filter((n) => n.read === 1); for (const n of read) { await api(`/notifications/${n.id}`, { method: 'DELETE' }).catch(() => {}); } await load(query.toString()); setConfirmClear(false); };

  return (
    <div>
      <PageHeader eyebrow={t('nav.notifications')} title={t('notifications.title')} subtitle={t('notifications.subtitle')} actions={<><Button variant="secondary" onClick={runChecks} loading={running}>Refresh checks</Button><Button variant="secondary" onClick={markAllRead} disabled={unread === 0}><CheckCheck className="h-4 w-4" /> {t('notifications.markAllRead')}</Button></>} />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter type"><option value="">{t('common.all')} types</option>{TYPES.map((x) => <option key={x} value={x}>{t(TYPE_META[x].labelKey)}</option>)}</Select>
          <Select value={readFilter} onChange={(e) => setReadFilter(e.target.value)} aria-label="Filter read"><option value="">{t('common.all')}</option><option value="false">Unread</option><option value="true">Read</option></Select>
          <p className="flex items-center text-sm text-[var(--color-ink-muted)]">{unread} {t('common.unread')}</p>
        </div>
      </Card>

      {loading ? <Skeleton lines={6} /> : error ? <ErrorState message={error} onRetry={() => load(query.toString())} /> : notifications.length === 0 ? (
        <EmptyState icon={<Bell className="h-6 w-6" />} title={t('notifications.empty.title')} body={t('notifications.empty.body')} action={<Button size="sm" variant="secondary" onClick={runChecks} loading={running}>Refresh checks</Button>} />
      ) : (
        <Card className="divide-y divide-[var(--color-line)] p-0">
          {notifications.map((n) => { const meta = TYPE_META[n.type] ?? TYPE_META.system; const Icon = meta.icon; const inner = (
            <div className={`flex items-start gap-3 p-4 transition hover:bg-[var(--color-sage)]/40 ${n.read ? 'opacity-60' : ''}`}>
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${n.read ? 'bg-[var(--color-sage)] text-[var(--color-ink-muted)]' : 'bg-[var(--color-sage-deep)] text-[var(--color-forest)]'}`}><Icon className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug">{n.title}</p>
                {n.body ? <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">{n.body}</p> : null}
                <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]"><span className="font-medium">{t(meta.labelKey)}</span> · {fmtRelative(n.created_at)}</p>
              </div>
              {!n.read ? <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--color-accent)]" aria-label="Unread" /> : null}
            </div>); return (
            <div key={n.id} className="group relative">
              {n.link ? <Link to={n.link} onClick={() => { if (!n.read) markRead(n); }} className="block">{inner}</Link> : <div onClick={() => { if (!n.read) markRead(n); }} className="cursor-pointer">{inner}</div>}
              <div className="absolute right-3 top-3 flex gap-1 opacity-0 transition group-hover:opacity-100">
                <button type="button" className="icon-btn bg-[var(--color-paper)]" onClick={(e) => { e.preventDefault(); e.stopPropagation(); markRead(n, !n.read); }} aria-label={n.read ? 'Mark unread' : 'Mark read'} title={n.read ? 'Mark unread' : 'Mark read'}><CheckCheck className="h-4 w-4" /></button>
                <button type="button" className="icon-btn bg-[var(--color-paper)] text-[var(--color-danger)]" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDeleteId(n.id); }} aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>); })}
        </Card>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[var(--color-ink-muted)]">Notifications are generated from real farm data, weather forecasts, schedules and marketplace activity.</p><Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>Clear read</Button></div>

      <ConfirmDialog open={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={() => deleteId && remove(deleteId)} title={t('common.delete')} message={t('common.confirmDelete')} confirmLabel={t('common.delete')} />
      <ConfirmDialog open={confirmClear} onClose={() => setConfirmClear(false)} onConfirm={clearRead} title="Clear read notifications" message="Remove all read notifications in the current view?" confirmLabel="Clear read" />
    </div>
  );
}