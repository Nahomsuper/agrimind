import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Store, Plus, SlidersHorizontal } from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../i18n';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Select, SkeletonCards } from '../components/ui';
import { fmtNum } from '../lib/format';
import type { Listing } from '../lib/types';

export const CATEGORY_LABELS: Record<string, string> = {
  seeds: 'Seeds & Seedlings', fertilizer: 'Fertilizer & Soil Amendments', equipment: 'Farming Equipment', machinery: 'Machinery & Power',
  produce: 'Produce & Crops', livestock: 'Livestock & Animal Inputs', tools: 'Tools & Supplies', services: 'Agricultural Services',
};

export default function Marketplace() {
  const { t } = useI18n();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [region, setRegion] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');
  const [regions, setRegions] = useState<string[]>([]);
  const [categories, setCategories] = useState<{ key: string; label: string }[]>([]);

  const query = new URLSearchParams();
  if (q) query.set('q', q); if (category) query.set('category', category); if (region) query.set('region', region);
  if (minPrice) query.set('minPrice', minPrice); if (maxPrice) query.set('maxPrice', maxPrice); if (sort) query.set('sort', sort);

  const load = useCallback(async (qs: string) => {
    setLoading(true); setError(null);
    try { const d = await api<{ listings: Listing[] }>(`/marketplace?${qs}`); setListings(d.listings); }
    catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, []);

  useEffect(() => { const h = setTimeout(() => load(query.toString()), 250); return () => clearTimeout(h); }, [q, category, region, minPrice, maxPrice, sort, load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api<{ regions: { name: string }[] }>('/weather/regions').then((d) => setRegions(d.regions.map((r) => r.name))).catch(() => {}); }, []);
  useEffect(() => { api<{ marketplaceCategories: { key: string; label: string }[] }>('/meta').then((m) => setCategories(m.marketplaceCategories.map((c) => ({ key: c.key, label: c.label })))).catch(() => {}); }, []);

  return (
    <div>
      <PageHeader eyebrow={t('nav.marketplace')} title={t('marketplace.title')} subtitle={t('marketplace.subtitle')} actions={<><Link to="/marketplace/mine"><Button variant="secondary">{t('marketplace.manage')}</Button></Link><Link to="/marketplace/new"><Button><Plus className="h-4 w-4" /> {t('marketplace.publish')}</Button></Link></>} />

      <Card className="mb-6 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-faint)]" /><input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('marketplace.search')} aria-label={t('marketplace.search')} /></div>
          <div className="lg:col-span-3"><Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t('common.category')}><option value="">{t('common.all')} {t('common.category').toLowerCase()}</option>{(categories.length ? categories : Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key, label }))).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></div>
          <div className="lg:col-span-3"><Select value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t('common.region')}><option value="">{t('common.all')} regions</option>{regions.map((r) => <option key={r} value={r}>{r}</option>)}</Select></div>
          <div className="lg:col-span-2"><Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('marketplace.sort')}><option value="newest">{t('marketplace.sort.newest')}</option><option value="oldest">{t('marketplace.sort.oldest')}</option><option value="price_asc">{t('marketplace.sort.priceAsc')}</option><option value="price_desc">{t('marketplace.sort.priceDesc')}</option></Select></div>
          <div className="lg:col-span-3"><input className="input" type="number" min="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder={t('marketplace.minPrice')} aria-label={t('marketplace.minPrice')} /></div>
          <div className="lg:col-span-3"><input className="input" type="number" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder={t('marketplace.maxPrice')} aria-label={t('marketplace.maxPrice')} /></div>
        </div>
      </Card>

      {loading ? <SkeletonCards count={4} /> : error ? <ErrorState message={error} onRetry={() => load(query.toString())} /> : listings.length === 0 ? (
        <EmptyState icon={<Store className="h-6 w-6" />} title={t('marketplace.empty.title')} body={t('marketplace.empty.body')} action={<Link to="/marketplace/new"><Button size="sm">{t('marketplace.publish')}</Button></Link>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {listings.map((l) => <ListingCard key={l.id} listing={l} />)}
        </div>
      )}
      <SlidersHorizontal className="hidden" />
    </div>
  );
}

export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <Link to={`/marketplace/${listing.id}`} className="card flex flex-col p-5 transition hover:border-[var(--color-forest)] hover:shadow-[var(--shadow-pop)]">
      {listing.image_url ? <img src={listing.image_url} alt="" loading="lazy" className="mb-4 h-36 w-full rounded-lg object-cover" /> : <div className="mb-4 flex h-36 items-center justify-center rounded-lg bg-[var(--color-sage)] text-[var(--color-sage-deep)]"><Store className="h-8 w-8" /></div>}
      <div className="flex items-start justify-between gap-2"><h2 className="font-display text-base text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{listing.title}</h2><Badge tone="forest">{CATEGORY_LABELS[listing.category] ?? listing.category}</Badge></div>
      <p className="mt-2 line-clamp-2 text-sm text-[var(--color-ink-muted)]">{listing.description}</p>
      <p className="mt-4 text-lg font-semibold text-[var(--color-forest)]">{fmtNum(listing.price, 2)} <span className="text-sm font-normal text-[var(--color-ink-muted)]">{listing.currency}{listing.unit ? ` / ${listing.unit}` : ''}</span></p>
      <p className="mt-1 flex items-center justify-between text-xs text-[var(--color-ink-muted)]"><span>{listing.region ?? ''}{listing.location ? ` · ${listing.location}` : ''}</span>{listing.quantity !== null ? <span>{fmtNum(listing.quantity, 0)} available</span> : null}</p>
    </Link>
  );
}
