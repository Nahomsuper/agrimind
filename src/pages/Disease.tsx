import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, X, ScanLine, AlertTriangle, CheckCircle2, HelpCircle, Trash2, Leaf } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, PageHeader, Skeleton, Textarea } from '../components/ui';
import type { Diagnosis, DiagnosisRecord } from '../lib/types';
import { fmtRelative, titleCase } from '../lib/format';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

const confidenceTone = { high: 'success', medium: 'warning', low: 'warning', insufficient: 'danger' } as const;
const statusTone = { identified: 'success', uncertain: 'warning', insufficient_evidence: 'warning', unavailable: 'danger' } as const;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('Could not read image')); r.readAsDataURL(file); });
}

export default function Disease() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [cropType, setCropType] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [cropNames, setCropNames] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<Diagnosis | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [history, setHistory] = useState<DiagnosisRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadHistory = useCallback(async () => {
    try { const d = await api<{ diagnoses: DiagnosisRecord[] }>('/disease'); setHistory(d.diagnoses); }
    catch { /* ignore */ } finally { setHistoryLoading(false); }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);
  useEffect(() => { api<{ cropNames: string[] }>('/meta').then((m) => setCropNames(m.cropNames)).catch(() => {}); }, []);

  const onPickFile = async (file: File | undefined | null) => {
    if (!file) return;
    setFormError(null);
    if (!ALLOWED.includes(file.type)) { setFormError('Unsupported image type. Use JPEG, PNG or WebP.'); return; }
    if (file.size > MAX_BYTES) { setFormError('Image too large. Maximum size is 5 MB.'); return; }
    try { const url = await fileToDataUrl(file); setImageDataUrl(url); setImageName(file.name); }
    catch { setFormError('Could not read that image.'); }
  };

  const clearImage = () => { setImageDataUrl(null); setImageName(null); if (fileRef.current) fileRef.current.value = ''; };

  const analyze = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError(null);
    if (!imageDataUrl && !symptoms.trim()) { setFormError(t('disease.subtitle')); setFormError('Provide a crop photograph, symptoms, or both.'); return; }
    setAnalyzing(true); setResult(null);
    try {
      const d = await api<{ id: string; diagnosis: Diagnosis }>('/disease', { method: 'POST', body: { crop_type: cropType || null, symptoms: symptoms || null, image: imageDataUrl, language: lang } });
      setResult(d.diagnosis); setResultId(d.id); await loadHistory();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : (e as Error).message;
      setFormError(msg || t('common.error')); toast.error(msg || t('common.error'));
    } finally { setAnalyzing(false); }
  };

  const openHistory = async (id: string) => {
    try { const d = await api<{ diagnosisRecord: { diagnosis: Diagnosis | null } }>(`/disease/${id}`); if (d.diagnosisRecord.diagnosis) { setResult(d.diagnosisRecord.diagnosis); setResultId(id); window.scrollTo({ top: 0, behavior: 'smooth' }); } }
    catch (e) { toast.error((e as Error).message); }
  };

  const removeHistory = async (id: string) => { try { await api(`/disease/${id}`, { method: 'DELETE' }); await loadHistory(); if (resultId === id) { setResult(null); setResultId(null); } } catch (e) { toast.error((e as Error).message); } finally { setConfirmDelete(null); } };

  return (
    <div>
      <PageHeader eyebrow={t('nav.disease')} title={t('disease.title')} subtitle={t('disease.subtitle')} />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Input */}
        <Card className="p-5 lg:col-span-5">
          <form onSubmit={analyze} noValidate className="flex flex-col gap-4">
            <Field label={t('disease.upload')} htmlFor="d-image" hint={t('disease.uploadHint')}>
              <div
                className="rounded-xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-4 text-center transition hover:border-[var(--color-forest)]"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); onPickFile(e.dataTransfer.files?.[0]); }}
              >
                {imageDataUrl ? (
                  <div className="relative">
                    <img src={imageDataUrl} alt="Crop photo preview" className="mx-auto max-h-56 rounded-lg object-contain" />
                    <button type="button" className="absolute right-1 top-1 rounded-full bg-[var(--color-paper)] p-1.5 shadow hover:bg-[var(--color-danger-soft)]" onClick={clearImage} aria-label={t('disease.removeImage')}><X className="h-4 w-4" /></button>
                    <p className="mt-2 truncate text-xs text-[var(--color-ink-muted)]">{imageName}</p>
                  </div>
                ) : (
                  <label htmlFor="d-image" className="flex cursor-pointer flex-col items-center gap-2 py-4">
                    <Upload className="h-6 w-6 text-[var(--color-accent)]" />
                    <span className="text-sm font-medium text-[var(--color-forest)]">{t('disease.takePhoto')}</span>
                    <span className="text-xs text-[var(--color-ink-muted)]">{t('disease.uploadHint')}</span>
                  </label>
                )}
                <input id="d-image" ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => onPickFile(e.target.files?.[0])} capture="environment" />
              </div>
            </Field>

            <Field label={t('disease.crop')} htmlFor="d-crop"><Input id="d-crop" list="disease-crops" value={cropType} onChange={(e) => setCropType(e.target.value)} placeholder="Teff, Maize, Coffee…" maxLength={120} /><datalist id="disease-crops">{cropNames.map((n) => <option key={n} value={n} />)}</datalist></Field>
            <Field label={t('disease.symptoms')} htmlFor="d-symptoms"><Textarea id="d-symptoms" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder={t('disease.symptomsPlaceholder')} maxLength={4000} rows={4} /></Field>

            {formError ? <p className="rounded-lg border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]" role="alert">{formError}</p> : null}
            <Button type="submit" size="lg" loading={analyzing}><ScanLine className="h-4 w-4" /> {t('disease.analyze')}</Button>
            <p className="text-xs leading-relaxed text-[var(--color-ink-muted)]">{t('disease.disclaimer')}</p>
          </form>
        </Card>

        {/* Result */}
        <div className="lg:col-span-7">
          {analyzing ? <Card className="p-5"><Skeleton lines={8} /></Card> : result ? <DiagnosisResult diagnosis={result} id={resultId} /> : (
            <EmptyState icon={<Leaf className="h-6 w-6" />} title={t('disease.empty.title')} body={t('disease.empty.body')} className="h-full" />
          )}
        </div>
      </div>

      {/* History */}
      <Card className="mt-6 p-5">
        <h2 className="mb-4 text-sm font-semibold text-[var(--color-forest)]">{t('disease.history')}</h2>
        {historyLoading ? <Skeleton lines={3} /> : history.length === 0 ? <p className="py-4 text-center text-sm text-[var(--color-ink-muted)]">{t('disease.empty.title')}</p> : (
          <ul className="flex flex-col divide-y divide-[var(--color-line)]">
            {history.map((h) => {
              const d = h.diagnosis;
              return (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => openHistory(h.id)}>
                    <p className="truncate text-sm font-medium">{d?.identification ?? (h.symptoms?.slice(0, 80) || 'Symptom-only check')} {h.crop_type ? <span className="text-[var(--color-ink-muted)]">· {h.crop_type}</span> : null}</p>
                    <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">{fmtRelative(h.created_at)} · <span>{titleCase(h.status)}</span>{d?.confidence ? ` · ${d.confidence} confidence` : ''}</p>
                  </button>
                  <div className="flex items-center gap-2"><Badge tone={statusTone[(h.status as keyof typeof statusTone) ?? 'uncertain'] ?? 'neutral'}>{titleCase(h.status)}</Badge><Button variant="ghost" size="sm" className="text-[var(--color-danger)]" onClick={() => setConfirmDelete(h.id)} aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></Button></div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <ConfirmDialog open={confirmDelete !== null} onClose={() => setConfirmDelete(null)} onConfirm={() => confirmDelete && removeHistory(confirmDelete)} title={t('common.delete')} message={t('common.confirmDelete')} confirmLabel={t('common.delete')} />
    </div>
  );
}

function DiagnosisResult({ diagnosis, id }: { diagnosis: Diagnosis; id: string | null }) {
  const { t } = useI18n();
  const insufficient = diagnosis.status === 'insufficient_evidence' || diagnosis.confidence === 'insufficient';
  const unavailable = diagnosis.status === 'unavailable';

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {diagnosis.status === 'identified' && !insufficient ? <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-[var(--color-success)]" /> : <HelpCircle className="mt-1 h-5 w-5 shrink-0 text-[var(--color-warning)]" />}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">{t('disease.identification')}</p>
            <h2 className="mt-1 font-display text-xl text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>{diagnosis.identification ?? (insufficient ? t('disease.insufficient') : titleCase(diagnosis.status))}</h2>
            {diagnosis.scientificName ? <p className="mt-0.5 text-sm italic text-[var(--color-ink-muted)]">{diagnosis.scientificName}</p> : null}
            {diagnosis.crop ? <p className="mt-1 text-sm text-[var(--color-ink-muted)]">Crop: {diagnosis.crop}</p> : null}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Badge tone={statusTone[diagnosis.status] ?? 'neutral'}>{titleCase(diagnosis.status)}</Badge>
          <Badge tone={confidenceTone[diagnosis.confidence] ?? 'neutral'}>{diagnosis.confidence} confidence{diagnosis.confidenceScore !== null ? ` · ${(diagnosis.confidenceScore * 100).toFixed(0)}%` : ''}</Badge>
          {diagnosis.severity !== 'unknown' ? <Badge tone={diagnosis.severity === 'high' ? 'danger' : diagnosis.severity === 'moderate' ? 'warning' : 'neutral'}>Severity: {diagnosis.severity}</Badge> : null}
        </div>
      </div>

      {diagnosis.status === 'identified' ? null : (
        <div className={`mt-4 flex items-start gap-2 rounded-lg p-3 text-sm ${unavailable ? 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]' : 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]'}`}>
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{diagnosis.uncertainty}</p>
        </div>
      )}

      <p className="mt-4 text-sm leading-relaxed text-[var(--color-ink-muted)]">{diagnosis.confidenceNote}</p>

      {id && diagnosis.imageAssessed ? <img src={`/api/disease/${id}/image`} alt="Analyzed crop photo" className="mt-4 max-h-64 rounded-lg border border-[var(--color-line)] object-contain" /> : null}

      <SectionList title={t('disease.evidence')} items={diagnosis.observedSymptoms.concat(diagnosis.evidence).filter((v, i, a) => a.indexOf(v) === i)} />
      <SectionList title={t('disease.causes')} items={diagnosis.possibleCauses} />
      <SectionList title={t('disease.treatment')} items={diagnosis.treatment} />
      <SectionList title={t('disease.prevention')} items={diagnosis.prevention} />
      <SectionList title={t('disease.nextSteps')} items={diagnosis.recommendedNextSteps} />

      {diagnosis.status === 'identified' || diagnosis.uncertainty ? (
        <div className="mt-5 rounded-lg border border-[var(--color-line)] bg-[var(--color-ivory)] p-3"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">{t('disease.uncertainty')}</p><p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)]">{diagnosis.uncertainty}</p></div>
      ) : null}

      <p className="mt-5 border-t border-[var(--color-line)] pt-3 text-xs leading-relaxed text-[var(--color-ink-muted)]">{diagnosis.disclaimer}</p>
    </Card>
  );
}

function SectionList({ title, items }: { title: string; items: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="mt-4"><h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-accent-deep)]">{title}</h3><ul className="mt-2 flex flex-col gap-1.5">{items.map((item, i) => <li key={i} className="flex gap-2 text-sm leading-relaxed"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--color-accent)]" /><span>{item}</span></li>)}</ul></div>
  );
}
