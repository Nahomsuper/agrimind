import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { api } from '../../lib/api';
import { useI18n } from '../../i18n';
import { useToast } from '../../lib/toast';
import { Button, Card, PageHeader } from '../../components/ui';

const REPORT_TYPES = [
  { key: 'users', label: 'User report', description: 'Accounts, roles, region and status.' },
  { key: 'farms', label: 'Farm report', description: 'All farms with location, size, soil and ownership.' },
  { key: 'crops', label: 'Crop report', description: 'Registered crops, planting, harvest, health.' },
  { key: 'activities', label: 'Farming activity report', description: 'Field operations and scouting history.' },
  { key: 'marketplace', label: 'Marketplace report', description: 'Listings, sellers, prices and status.' },
  { key: 'market-prices', label: 'Market price report', description: 'Recorded market prices with verification.' },
  { key: 'diagnoses', label: 'Crop diagnosis report', description: 'Diagnosis history (no image content).' },
  { key: 'notifications', label: 'Notification report', description: 'Notifications generated for users.' },
];

export default function AdminReports() {
  const { t } = useI18n(); const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null); const [preview, setPreview] = useState<{ title: string; rows: Record<string, unknown>[] } | null>(null);

  const download = async (key: string, format: 'csv' | 'json') => {
    setBusy(`${key}:${format}`);
    try {
      if (format === 'json') { const d = await api<{ title: string; rows: Record<string, unknown>[] }>(`/admin/reports/${key}`); setPreview(d); }
      else {
        // fetch CSV with credentials
        const res = await fetch(`/api/admin/reports/${key}?format=csv`, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('Report failed.');
        const blob = await res.blob(); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `agrimind-${key}.csv`; a.click(); URL.revokeObjectURL(url);
      }
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  return (
    <div>
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.reports')} subtitle="Generate operational and agricultural reports. Export CSV or inspect JSON." />

      <div className="grid gap-4 md:grid-cols-2">
        {REPORT_TYPES.map((r) => (
          <Card key={r.key} className="p-5">
            <div className="flex items-start gap-3"><FileText className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-accent)]" /><div><h2 className="text-sm font-semibold text-[var(--color-forest)]">{r.label}</h2><p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-muted)]">{r.description}</p></div></div>
            <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="secondary" loading={busy === `${r.key}:csv`} onClick={() => download(r.key, 'csv')}><Download className="h-4 w-4" /> CSV</Button><Button size="sm" variant="ghost" loading={busy === `${r.key}:json`} onClick={() => download(r.key, 'json')}>Preview JSON</Button></div>
          </Card>
        ))}
      </div>

      {preview ? <Card className="mt-6 p-5"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-[var(--color-forest)]">{preview.title} · {preview.rows.length} rows</h2><Button variant="ghost" size="sm" onClick={() => setPreview(null)}>Close</Button></div>{preview.rows.length === 0 ? <p className="text-sm text-[var(--color-ink-muted)]">No data.</p> : <div className="max-h-96 overflow-auto"><table className="w-full text-xs"><thead><tr className="border-b border-[var(--color-line)] text-left">{Object.keys(preview.rows[0]).map((k) => <th key={k} className="p-2">{k}</th>)}</tr></thead><tbody>{preview.rows.slice(0, 50).map((r, i) => <tr key={i} className="border-b border-[var(--color-line)]">{Object.entries(r).map(([k, v]) => <td key={k} className="max-w-48 truncate p-2">{String(v ?? '')}</td>)}</tr>)}</tbody></table></div>}</Card> : null}
    </div>
  );
}
