import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useI18n } from '../../i18n';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Select, SkeletonTable, Textarea } from '../../components/ui';
import { fmtDate, titleCase } from '../../lib/format';
import type { Article } from '../Content';

export default function AdminContent() {
  const { t } = useI18n(); const toast = useToast();
  const [articles, setArticles] = useState<Article[]>([]); const [categories, setCategories] = useState<string[]>([]); const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Article | null>(null); const [showCreate, setShowCreate] = useState(false); const [deleteId, setDeleteId] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  const load = useCallback(async () => { setLoading(true); try { const d = await api<{ articles: Article[]; categories: string[] }>('/admin/content'); setArticles(d.articles); setCategories(d.categories.map(String)); } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); } }, [toast]);
  useEffect(() => { load(); }, [load]);

  const remove = async (id: string) => { setBusy(true); try { await api(`/admin/content/${id}`, { method: 'DELETE' }); toast.success('Content removed.'); setDeleteId(null); await load(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };

  return (
    <div>
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.content')} subtitle="Create and manage agricultural guides, seasonal advice, pest & disease notes and extension resources. Bilingual (English/Amharic) fields supported." actions={<Button onClick={() => { setEditing(null); setShowCreate(true); }}><Plus className="h-4 w-4" /> New content</Button>} />

      {loading ? <SkeletonTable rows={5} /> : articles.length === 0 ? <EmptyState title="No content" body="Publish guides for farmers." action={<Button size="sm" onClick={() => setShowCreate(true)}>New content</Button>} /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b border-[var(--color-line)] text-left text-xs uppercase tracking-wide text-[var(--color-ink-muted)]"><th className="p-3.5">Title</th><th className="p-3.5">{t('common.category')}</th><th className="p-3.5">{t('common.status')}</th><th className="p-3.5">Amharic</th><th className="p-3.5">Updated</th><th className="p-3.5"></th></tr></thead>
            <tbody>{articles.map((a) => <tr key={a.id} className="border-b border-[var(--color-line)] last:border-0 hover:bg-[var(--color-sage)]/40"><td className="p-3.5 font-medium">{a.title}</td><td className="p-3.5">{titleCase(a.category)}</td><td className="p-3.5"><Badge tone={a.published ? 'success' : 'neutral'}>{a.published ? 'Published' : 'Draft'}</Badge></td><td className="p-3.5">{a.title_am || a.body_am ? 'Yes' : '—'}</td><td className="p-3.5 whitespace-nowrap text-[var(--color-ink-muted)]">{fmtDate(a.updated_at)}</td><td className="p-3.5"><div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => { setEditing(a); setShowCreate(true); }}>{t('common.edit')}</Button><Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={() => setDeleteId(a.id)}>{t('common.delete')}</Button></div></td></tr>)}</tbody>
          </table>
        </Card>
      )}

      <ContentModal open={showCreate} onClose={() => { setShowCreate(false); setEditing(null); }} article={editing} categories={categories.length ? categories : ['guide','seasonal','pest_disease','soil','market','policy','technology','extension']} onSaved={() => { setShowCreate(false); setEditing(null); load(); }} />
      <ConfirmDialog open={deleteId !== null} onClose={() => setDeleteId(null)} onConfirm={() => deleteId && remove(deleteId)} title={t('common.delete')} message={t('common.confirmDelete')} confirmLabel={t('common.delete')} loading={busy} />
    </div>
  );
}

function ContentModal({ open, onClose, article, categories, onSaved }: { open: boolean; onClose: () => void; article: Article | null; categories: string[]; onSaved: () => void }) {
  const { t } = useI18n(); const toast = useToast();
  const [form, setForm] = useState({ title: '', title_am: '', body: '', body_am: '', category: 'guide', published: false });
  const [errors, setErrors] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => { if (open) { setForm(article ? { title: article.title, title_am: article.title_am ?? '', body: article.body, body_am: article.body_am ?? '', category: article.category, published: article.published === 1 } : { title: '', title_am: '', body: '', body_am: '', category: 'guide', published: false }); setErrors({}); } }, [open, article]);

  const submit = async (e: React.FormEvent) => { e.preventDefault(); const errs: Record<string, string> = {}; if (form.title.trim().length < 3) errs.title = 'Title required.'; if (form.body.trim().length < 10) errs.body = 'Body required.'; setErrors(errs); if (Object.keys(errs).length) return; setBusy(true); try { if (article) await api(`/admin/content/${article.id}`, { method: 'PATCH', body: form }); else await api('/admin/content', { method: 'POST', body: form }); toast.success(article ? 'Content updated.' : 'Content created.'); onSaved(); } catch (e) { if (e instanceof ApiError && e.fieldErrors) setErrors(e.fieldErrors); toast.error((e as Error).message); } finally { setBusy(false); } };

  return (
    <Modal open={open} onClose={onClose} title={article ? 'Edit content' : 'New content'} wide footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button type="submit" form="content-form" loading={busy}>{article ? t('common.saveChanges') : t('common.create')}</Button></>}>
      <form id="content-form" onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Title (English)" htmlFor="c-title" required error={errors.title}><Input id="c-title" value={form.title} onChange={(e) => set('title', e.target.value)} /></Field><Field label="ርዕስ (Amharic)" htmlFor="c-title-am"><Input id="c-title-am" value={form.title_am} onChange={(e) => set('title_am', e.target.value)} lang="am" /></Field></div>
        <Field label={t('common.category')} htmlFor="c-category"><Select id="c-category" value={form.category} onChange={(e) => set('category', e.target.value)}>{categories.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select></Field>
        <Field label="Body (English, Markdown)" htmlFor="c-body" required error={errors.body}><Textarea id="c-body" value={form.body} onChange={(e) => set('body', e.target.value)} rows={8} /></Field>
        <Field label="አካል (Amharic)" htmlFor="c-body-am"><Textarea id="c-body-am" value={form.body_am} onChange={(e) => set('body_am', e.target.value)} rows={8} lang="am" /></Field>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form.published} onChange={(e) => set('published', e.target.checked)} className="h-4 w-4 accent-[var(--color-forest)]" /> Published</label>
      </form>
    </Modal>
  );
}
