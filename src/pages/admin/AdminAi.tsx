import { useEffect, useState } from 'react';
import { FlaskConical, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useI18n } from '../../i18n';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, Field, Input, PageHeader, Skeleton } from '../../components/ui';

interface AiInfo { configured: boolean; provider: string; model: string; visionModel: string; apiKeyConfigured: boolean; acceptedKeyEnvVars: string[]; providerEnvVar: string; modelEnvVars: string[]; suggestedModels: string[]; adminOverrides: Record<string, string> }

export default function AdminAi() {
  const { t } = useI18n(); const toast = useToast();
  const [info, setInfo] = useState<AiInfo | null>(null); const [form, setForm] = useState<Record<string, string>>({}); const [testing, setTesting] = useState(false); const [testResult, setTestResult] = useState<{ ok: boolean; error?: string; replySnippet?: string; model?: string; provider?: string } | null>(null); const [saving, setSaving] = useState(false);

  useEffect(() => { api<AiInfo>('/admin/ai').then((d) => { setInfo(d); setForm(d.adminOverrides ?? {}); }).catch(() => {}); }, []);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const test = async () => { setTesting(true); setTestResult(null); try { const d = await api<{ ok: boolean; error?: string; replySnippet?: string; model?: string; provider?: string }>('/admin/ai/test', { method: 'POST' }); setTestResult(d); } catch (e) { setTestResult({ ok: false, error: (e as Error).message }); } finally { setTesting(false); } };
  const save = async (e: React.FormEvent) => { e.preventDefault(); setSaving(true); try { await api('/admin/settings', { method: 'PATCH', body: form }); toast.success('AI configuration saved.'); const d = await api<AiInfo>('/admin/ai'); setInfo(d); } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); } };

  if (!info) return <Skeleton lines={8} />;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.ai')} subtitle="Model selection, provider status and safe AI configuration. API keys are read from server environment variables and are never exposed in the browser." />

      {/* Status */}
      <Card className="mb-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3"><FlaskConical className="h-5 w-5 text-[var(--color-accent)]" /><div><p className="text-sm font-semibold text-[var(--color-forest)]">Provider status</p><p className="text-xs text-[var(--color-ink-muted)]">{info.provider} · {info.model}{info.visionModel !== info.model ? ` · vision: ${info.visionModel}` : ''}</p></div></div>
          <Badge tone={info.configured ? 'success' : 'warning'}>{info.configured ? 'API key configured' : 'API key not configured'}</Badge>
          <Button variant="secondary" onClick={test} loading={testing}><ShieldCheck className="h-4 w-4" /> Test connection</Button>
        </div>
        {testResult ? <div className={`mt-4 rounded-lg p-3 text-sm ${testResult.ok ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]' : 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]'}`} role="status"><p className="font-semibold">{testResult.ok ? 'Connection successful' : 'Connection failed'}</p><p className="mt-1 break-words text-xs">{testResult.ok ? `Reply: ${testResult.replySnippet ?? ''}` : testResult.error}</p></div> : null}
        {!info.configured ? <p className="mt-4 rounded-lg bg-[var(--color-warning-soft)] p-3 text-xs text-[var(--color-warning)]">No AI API key found. Add <code>GEMINI_API_KEY</code> (Google Gemini 3.5 Flash) or <code>OPENROUTER_API_KEY</code> (OpenRouter; model e.g. <code>google/gemini-3.5-flash</code>) to the server <code>.env</code> and restart. Accepted env vars: {info.acceptedKeyEnvVars.join(', ')}. Provider selection: {info.providerEnvVar}. Model overrides: {info.modelEnvVars.join(', ')}.</p> : null}
      </Card>

      {/* Overrides */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-1 text-base font-semibold text-[var(--color-forest)]" style={{ fontFamily: 'var(--font-display)' }}>Model overrides</h2>
        <p className="mb-4 text-xs text-[var(--color-ink-muted)]">Leave blank to use environment variables or provider defaults. Recommended model: <code>{info.provider === 'openrouter' ? 'google/gemini-3.5-flash' : 'gemini-3.5-flash'}</code>. Suggestions: {info.suggestedModels.join(', ')}.</p>
        <form onSubmit={save} className="grid gap-4">
          <Field label="Chat model" htmlFor="ai-model" hint="e.g. gemini-3.5-flash or google/gemini-3.5-flash"><Input id="ai-model" value={form.ai_model ?? ''} onChange={(e) => set('ai_model', e.target.value)} placeholder={info.provider === 'openrouter' ? 'google/gemini-3.5-flash' : 'gemini-3.5-flash'} /></Field>
          <Field label="Vision / disease model" htmlFor="ai-vision-model" hint="Model used for crop photograph analysis."><Input id="ai-vision-model" value={form.ai_vision_model ?? ''} onChange={(e) => set('ai_vision_model', e.target.value)} placeholder={info.provider === 'openrouter' ? 'google/gemini-3.5-flash' : 'gemini-3.5-flash'} /></Field>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Temperature (0–1)" htmlFor="ai-temperature"><Input id="ai-temperature" type="number" min="0" max="1" step="0.05" value={form.ai_temperature ?? ''} onChange={(e) => set('ai_temperature', e.target.value)} placeholder="0.4" /></Field><Field label="Max output tokens" htmlFor="ai-max-tokens"><Input id="ai-max-tokens" type="number" min="256" max="32768" step="256" value={form.ai_max_tokens ?? ''} onChange={(e) => set('ai_max_tokens', e.target.value)} placeholder="2048" /></Field></div>
          <div className="flex justify-end"><Button type="submit" loading={saving}>{t('common.saveChanges')}</Button></div>
        </form>
      </Card>
    </div>
  );
}