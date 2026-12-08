import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { Badge, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';
import { fmtDate, titleCase } from '../lib/format';
import type { Article } from './Content';

export default function ContentArticle() {
  const { contentId } = useParams(); const { lang, t } = useI18n();
  const [article, setArticle] = useState<Article | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (!contentId) return; setLoading(true); api<{ article: Article }>(`/content/${contentId}`).then((d) => setArticle(d.article)).catch((e: Error) => setError(e.message)).finally(() => setLoading(false)); }, [contentId]);

  if (loading) return <Skeleton lines={8} />;
  if (error) return <ErrorState message={error} />;
  if (!article) return <EmptyState title={t('content.empty.title')} />;

  const title = lang === 'am' && article.title_am ? article.title_am : article.title;
  const body = lang === 'am' && article.body_am ? article.body_am : article.body;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4"><Link to="/content" className="inline-flex items-center gap-1 text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-forest)]"><ArrowLeft className="h-4 w-4" /> {t('content.title')}</Link></div>
      <PageHeader eyebrow={titleCase(article.category)} title={title} />
      <article className="card p-6 sm:p-8" style={{ borderRadius: 14 }}>
        <div className="mb-5 flex items-center gap-3"><Badge tone="earth">{titleCase(article.category)}</Badge><span className="text-xs text-[var(--color-ink-muted)]">{fmtDate(article.updated_at)}</span></div>
        <div className="space-y-3 text-[0.95rem] leading-[1.75] text-[var(--color-ink)]">
          {body.split('\n').map((line, i) => { const trimmed = line.trim(); if (!trimmed) return <div key={i} className="h-2" />; if (/^#{1,3}\s/.test(trimmed)) return <h2 key={i} className="pt-3 font-display text-lg text-[var(--color-forest)]">{trimmed.replace(/^#{1,3}\s/, '')}</h2>; const bullet = /^[-*]\s+/.exec(trimmed); if (bullet) return <p key={i} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--color-accent)]" /><span>{trimmed.replace(/^[-*]\s+/, '').replace(/\*\*/g, '')}</span></p>; return <p key={i} className="whitespace-pre-wrap">{trimmed.replace(/\*\*/g, '')}</p>; })}
        </div>
      </article>
    </div>
  );
}
