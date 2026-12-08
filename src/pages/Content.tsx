import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Search } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { Badge, Card, EmptyState, PageHeader, Select, SkeletonCards } from '../components/ui';
import { fmtDate, titleCase } from '../lib/format';

export interface Article { id: string; title: string; title_am: string | null; body: string; body_am: string | null; category: string; published: number; created_at: string; updated_at: string }

export default function Content() {
  const { t, lang } = useI18n();
  const [articles, setArticles] = useState<Article[]>([]); const [categories, setCategories] = useState<string[]>([]); const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(''); const [category, setCategory] = useState('');

  useEffect(() => {
    const query = new URLSearchParams(); if (q) query.set('q', q); if (category) query.set('category', category);
    const h = setTimeout(() => { setLoading(true); api<{ articles: Article[]; categories: string[] }>(`/content?${query}`).then((d) => { setArticles(d.articles); setCategories(d.categories.map(String)); }).catch(() => {}).finally(() => setLoading(false)); }, 250);
    return () => clearTimeout(h);
  }, [q, category]);

  return (
    <div>
      <PageHeader eyebrow={t('nav.content')} title={t('content.title')} subtitle={t('content.subtitle')} />

      <Card className="mb-6 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-faint)]" /><input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('content.search')} aria-label={t('content.search')} /></div>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t('common.category')}><option value="">{t('common.all')} categories</option>{categories.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select>
        </div>
      </Card>

      {loading ? <SkeletonCards count={3} /> : articles.length === 0 ? <EmptyState icon={<BookOpen className="h-6 w-6" />} title={t('content.empty.title')} body={t('content.empty.body')} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {articles.map((a) => (
            <Link key={a.id} to={`/content/${a.id}`} className="card p-5 transition hover:border-[var(--color-forest)] hover:shadow-[var(--shadow-pop)]">
              <Badge tone="earth">{titleCase(a.category)}</Badge>
              <h2 className="mt-3 font-display text-lg leading-snug text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{lang === 'am' && a.title_am ? a.title_am : a.title}</h2>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--color-ink-muted)]">{(lang === 'am' && a.body_am ? a.body_am : a.body).replace(/[#*`]/g, '').slice(0, 200)}</p>
              <p className="mt-4 text-xs text-[var(--color-ink-muted)]">{fmtDate(a.updated_at)}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
