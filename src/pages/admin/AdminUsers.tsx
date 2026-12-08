import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useAuth, type Role } from '../../lib/auth';
import { useI18n } from '../../i18n';
import { useToast } from '../../lib/toast';
import { Badge, Button, ConfirmDialog, EmptyState, PageHeader, Select, SkeletonTable } from '../../components/ui';
import { fmtDate } from '../../lib/format';

interface AdminUser { id: string; name: string; email: string; role: Role; region: string | null; woreda: string | null; phone: string | null; language: string; active: number; created_at: string }

const ROLES: Role[] = ['farmer', 'professional', 'business', 'admin'];

export default function AdminUsers() {
  const { t } = useI18n(); const { user: me } = useAuth(); const toast = useToast();
  const [users, setUsers] = useState<AdminUser[]>([]); const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(''); const [role, setRole] = useState(''); const [deleteId, setDeleteId] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  const query = new URLSearchParams(); if (q) query.set('q', q); if (role) query.set('role', role);
  const load = useCallback(async (qs: string) => { setLoading(true); try { const d = await api<{ users: AdminUser[] }>(`/admin/users?${qs}`); setUsers(d.users); } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); } }, [toast]);
  useEffect(() => { const h = setTimeout(() => load(query.toString()), 250); return () => clearTimeout(h); }, [q, role, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = async (id: string, patchBody: Partial<AdminUser>) => { try { await api(`/admin/users/${id}`, { method: 'PATCH', body: patchBody }); await load(query.toString()); } catch (e) { toast.error((e as Error).message); } };
  const remove = async (id: string) => { setBusy(true); try { await api(`/admin/users/${id}`, { method: 'DELETE' }); toast.success('User removed.'); setDeleteId(null); await load(query.toString()); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };

  return (
    <div>
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.users')} subtitle="Manage accounts, roles, access and status." />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.searchUsers')} aria-label={t('admin.searchUsers')} />
        <Select value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('admin.role')}><option value="">{t('common.all')} roles</option>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</Select>
        <p className="flex items-center text-sm text-[var(--color-ink-muted)]">{users.length} shown</p>
      </div>

      {loading ? <SkeletonTable rows={6} /> : users.length === 0 ? <EmptyState title="No users found" body="No accounts match your search." /> : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[820px] text-sm">
            <thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="p-3.5">{t('common.name')}</th><th className="p-3.5">Email</th><th className="p-3.5">{t('admin.role')}</th><th className="p-3.5">{t('common.region')}</th><th className="p-3.5">{t('admin.active')}</th><th className="p-3.5">{t('admin.joined')}</th><th className="p-3.5"></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-sage)]/40">
                  <td className="p-3.5 font-medium">{u.name}{u.id === me?.id ? <Badge tone="forest" className="ml-1">you</Badge> : null}</td>
                  <td className="p-3.5 text-[var(--color-ink-muted)]">{u.email}</td>
                  <td className="p-3.5"><Select value={u.role} onChange={(e) => update(u.id, { role: e.target.value as Role })} className="py-1.5 text-xs" aria-label="Role">{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</Select></td>
                  <td className="p-3.5">{u.region ?? '—'}</td>
                  <td className="p-3.5"><button type="button" className="flex items-center gap-2" onClick={() => update(u.id, { active: u.active ? 0 : 1 })} aria-pressed={u.active === 1} title="Toggle active"><Badge tone={u.active ? 'success' : 'danger'}>{u.active ? t('admin.active') : t('admin.deactivated')}</Badge></button></td>
                  <td className="p-3.5 whitespace-nowrap text-[var(--color-ink-muted)]">{fmtDate(u.created_at)}</td>
                  <td className="p-3.5">{u.id !== me?.id ? <Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={() => setDeleteId(u.id)}>{t('common.delete')}</Button> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog open={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={() => deleteId && remove(deleteId)} title="Remove user" message="This permanently deletes the user and their data. This cannot be undone." confirmLabel={t('common.delete')} loading={busy} />
    </div>
  );
}
