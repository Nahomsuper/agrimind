import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Send, Plus, Trash2, Sprout, Droplets, Bug, FlaskConical, CloudSun, CalendarDays, Wheat, Languages, AlertCircle } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useToast } from '../lib/toast';
import { Button, ConfirmDialog, EmptyState, PageHeader, Spinner } from '../components/ui';
import type { Conversation, ChatMessage } from '../lib/types';
import { fmtRelative } from '../lib/format';

const SUGGESTIONS_EN = [
  'When should I plant teff in Oromia this Meher season?',
  'My maize has fall armyworm — what should I do first?',
  'Recommend fertilizer for wheat on poor sandy soil.',
  'How do I reduce irrigation when rain is forecast?',
  'What are safe storage practices for harvested grain?',
  'Coffee leaf rust — treatment and prevention.',
  'What crops suit highland areas in Amhara region?',
  'How do I test my soil pH without expensive equipment?',
];

const SUGGESTIONS_AM = [
  'በዚህ የመከር ወቅት በኦሮሚያ ጤፍ መች መዝራት አለብኝ?',
  'በቆሎዬ የበረዶ ቅመን አለበት፤ መጀመሪያ ምን ላድርግ?',
  'በደካማ አሸዋማ አፈር ላይ ለስንዴ ምን ማዳበሪያ እመክራለሁ?',
  'ዝናብ እንደሚጥል ሲታወቅ መስኖ እንዴት መቀነስ ይቻላል?',
  'ለተለቀመ እህል ደህንነቱ የተጠበቀ ማከማቻ ዘዴ የትኞቹ ናቸው?',
  'የቡና ቅጠል ዝገት — ህክምና እና መከላከያ።',
  'በአማራ ክልል በተራራማ አካባቢዎች የሚስማሙ ሰብሎች የትኞቹ ናቸው?',
  'ያለ ውድ መሣሪያ የአፈር pH እንዴት መፈተሽ ይቻላል?',
];

const ICONS = [Sprout, Bug, FlaskConical, Droplets, Wheat, CloudSun, CalendarDays, FlaskConical];

export default function Assistant() {
  const { t, lang, setLang } = useI18n();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(params.get('c'));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [aiStatus, setAiStatus] = useState<{ configured: boolean; provider: string; model: string } | null>(null);

  const loadConversations = useCallback(async () => {
    try { const d = await api<{ conversations: Conversation[] }>('/assistant/conversations'); setConversations(d.conversations); }
    catch { /* ignore */ } finally { setLoadingConvs(false); }
  }, []);

  useEffect(() => { loadConversations(); }, [loadConversations]);
  useEffect(() => { api<{ configured: boolean; provider: string; model: string }>('/assistant/status').then(setAiStatus).catch(() => {}); }, []);

  const openConversation = useCallback(async (convId: string | null) => {
    setActiveId(convId); setError(null); setNotConfigured(false); setMessages([]);
    if (!convId) return;
    setLoadingMsgs(true);
    try { const d = await api<{ conversation: Conversation; messages: ChatMessage[] }>(`/assistant/conversations/${convId}`); setMessages(d.messages); }
    catch (e) { toast.error((e as Error).message); }
    finally { setLoadingMsgs(false); }
  }, [toast]);

  useEffect(() => { if (activeId) openConversation(activeId); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, sending]);

  const newConversation = async () => {
    try {
      const d = await api<{ conversation: Conversation }>('/assistant/conversations', { method: 'POST', body: { language: lang } });
      setActiveId(d.conversation.id); setMessages([]); setParams({ c: d.conversation.id }); setMobileSidebar(false); setError(null); setNotConfigured(false);
      await loadConversations(); inputRef.current?.focus();
    } catch (e) { toast.error((e as Error).message); }
  };

  const send = async (content?: string) => {
    const text = (content ?? input).trim();
    if (!text || sending) return;
    setSending(true); setError(null); setNotConfigured(false);
    let convId = activeId;
    try {
      if (!convId) {
        const d = await api<{ conversation: Conversation }>('/assistant/conversations', { method: 'POST', body: { language: lang } });
        convId = d.conversation.id; setActiveId(convId); setParams({ c: convId });
      }
      const tempUser: ChatMessage = { id: `tmp-${Date.now()}`, conversation_id: convId, role: 'user', content: text, created_at: new Date().toISOString() };
      setMessages((m) => [...m, tempUser]);
      setInput('');
      const result = await api<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>(`/assistant/conversations/${convId}/messages`, { method: 'POST', body: { content: text, language: lang } });
      setMessages((m) => [...m.filter((x) => x.id !== tempUser.id), result.userMessage, result.assistantMessage]);
      await loadConversations();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : (e as Error).message;
      if (e instanceof ApiError && e.code === 'ai_not_configured') { setNotConfigured(true); setError(msg); }
      else setError(msg || t('assistant.error'));
      // Reload to reflect persisted user message
      if (convId) { try { const d = await api<{ messages: ChatMessage[] }>(`/assistant/conversations/${convId}`); setMessages(d.messages); } catch { /* keep */ } }
    } finally { setSending(false); }
  };

  const removeConversation = async (id: string) => {
    try { await api(`/assistant/conversations/${id}`, { method: 'DELETE' }); if (activeId === id) { setActiveId(null); setMessages([]); setParams({}); } await loadConversations(); toast.success('Conversation deleted.'); }
    catch (e) { toast.error((e as Error).message); } finally { setConfirmDelete(null); }
  };

  const suggestions = lang === 'am' ? SUGGESTIONS_AM : SUGGESTIONS_EN;

  return (
    <div>
      <PageHeader eyebrow={t('nav.assistant')} title={t('assistant.title')} subtitle={t('assistant.subtitle')} actions={
        <>
          <button type="button" className="btn btn-secondary btn-md" onClick={() => setLang(lang === 'en' ? 'am' : 'en')} aria-label={t('nav.language')}><Languages className="h-4 w-4" />{lang === 'en' ? 'አማርኛ' : 'English'}</button>
          <Button onClick={newConversation}><Plus className="h-4 w-4" /> {t('assistant.newConversation')}</Button>
        </>
      } />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Conversation history */}
        <aside className={`lg:col-span-3 ${mobileSidebar ? 'block' : 'hidden lg:block'}`}>
          <div className="card p-3" style={{ borderRadius: 14 }}>
            <h2 className="px-2 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">{t('assistant.history')}</h2>
            {loadingConvs ? <div className="p-3"><Spinner /></div> : conversations.length === 0 ? <p className="px-2 py-4 text-center text-xs text-[var(--color-ink-muted)]">{t('common.empty')}</p> : (
              <ul className="flex max-h-[28rem] flex-col gap-1 overflow-auto">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <div className={`group flex items-center gap-1 rounded-lg px-2 py-2 ${activeId === c.id ? 'bg-[var(--color-sage)]' : 'hover:bg-[var(--color-sage)]/50'}`}>
                      <button type="button" className="flex-1 truncate text-left text-sm" onClick={() => { openConversation(c.id); setParams({ c: c.id }); setMobileSidebar(false); }} title={c.title}>
                        <span className="block truncate font-medium">{c.title}</span>
                        <span className="block text-[0.68rem] text-[var(--color-ink-muted)]">{fmtRelative(c.updated_at)}</span>
                      </button>
                      <button type="button" className="opacity-0 transition group-hover:opacity-100 hover:text-[var(--color-danger)]" aria-label={t('assistant.deleteConversation')} onClick={() => setConfirmDelete(c.id)}><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Chat */}
        <section className="card flex min-h-[32rem] flex-col lg:col-span-9" style={{ borderRadius: 14 }}>
          <div ref={scrollRef} className="flex-1 overflow-auto p-4 sm:p-6">
            {loadingMsgs ? <div className="flex justify-center py-10"><Spinner className="h-6 w-6 text-[var(--color-forest)]" /></div> : messages.length === 0 ? (
              <div className="mx-auto max-w-2xl py-4">
                <EmptyState icon={<Sprout className="h-6 w-6" />} title={t('assistant.empty.title')} body={t('assistant.empty.body')} className="border-none bg-transparent" />
                {!aiStatus?.configured ? <p className="mx-auto -mt-4 mb-6 max-w-md rounded-lg border border-[var(--color-warning-soft)] bg-[var(--color-warning-soft)] p-3 text-center text-xs text-[var(--color-warning)]">{t('assistant.notConfigured')}</p> : null}
                <h3 className="mb-3 text-center text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">{t('assistant.suggestions')}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {suggestions.map((s, i) => { const Icon = ICONS[i % ICONS.length]; return <button key={s} type="button" className="flex items-start gap-2.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-3 text-left text-sm leading-snug hover:border-[var(--color-forest)] hover:bg-[var(--color-sage)] transition" onClick={() => send(s)}><Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]" /><span>{s}</span></button>; })}
                </div>
              </div>
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col gap-5">
                {messages.map((m) => <MessageBubble key={m.id} message={m} />)}
                {sending ? <div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-forest)] text-[var(--color-ivory)]"><Sprout className="h-4 w-4" /></span><span className="flex items-center gap-2 text-sm text-[var(--color-ink-muted)]"><Spinner className="h-4 w-4" /> {t('assistant.thinking')}</span></div> : null}
              </div>
            )}
          </div>

          {/* Error */}
          {error ? (
            <div className="mx-4 mb-2 flex items-start gap-2 rounded-lg border border-[var(--color-danger-soft)] bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)] sm:mx-6" role="alert">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1"><p>{notConfigured ? t('assistant.notConfigured') : error}</p><p className="mt-1 text-xs opacity-80">{notConfigured ? '' : error === t('assistant.error') ? '' : ''}</p></div>
              <Button variant="ghost" size="sm" onClick={() => { const last = [...messages].reverse().find((m) => m.role === 'user'); if (last) { /* retry last user message */ const idx = messages.findIndex((m) => m.id === last.id); setMessages(messages.slice(0, idx)); send(last.content); } }}>{t('common.retry')}</Button>
            </div>
          ) : null}

          {/* Composer */}
          <div className="border-t border-[var(--color-line)] p-3 sm:p-4">
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder={t('assistant.placeholder')}
                rows={2}
                maxLength={8000}
                className="input max-h-40 min-h-[3rem] flex-1 resize-none"
                aria-label={t('assistant.placeholder')}
                disabled={sending}
              />
              <Button type="submit" loading={sending} disabled={!input.trim()} aria-label={t('common.send')}><Send className="h-4 w-4" /><span className="hidden sm:inline">{t('common.send')}</span></Button>
            </form>
            <p className="mt-2 text-[0.68rem] leading-relaxed text-[var(--color-ink-muted)]">Agricultural guidance only. Confirm fertilizer, pesticide, irrigation and disease decisions with local extension or a qualified professional. Check current weather and market prices on the relevant pages.</p>
          </div>
        </section>
      </div>

      <ConfirmDialog open={confirmDelete !== null} onClose={() => setConfirmDelete(null)} onConfirm={() => confirmDelete && removeConversation(confirmDelete)} title={t('assistant.deleteConversation')} message={t('common.confirmDelete')} confirmLabel={t('common.delete')} />
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  return (
    <div className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs ${isUser ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent-deep)]' : 'bg-[var(--color-forest)] text-[var(--color-ivory)]'}`}>
        {isUser ? (message.content.slice(0, 1).toUpperCase()) : <Sprout className="h-4 w-4" />}
      </span>
      <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${isUser ? 'rounded-tr-sm bg-[var(--color-forest)] text-[var(--color-ivory)]' : 'rounded-tl-sm border border-[var(--color-line)] bg-[var(--color-ivory)]'}`}>
        <SimpleMarkdown text={message.content} inverted={isUser} />
      </div>
    </div>
  );
}

/** Minimal readable rendering: preserve structure, render bold + headings + lists conservatively. */
function SimpleMarkdown({ text }: { text: string; inverted?: boolean }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (/^#{1,3}\s/.test(trimmed)) return <p key={i} className="font-semibold text-[var(--color-forest)]">{renderInline(trimmed.replace(/^#{1,3}\s/, ''))}</p>;
        const bullet = /^[-*•]\s+/.exec(trimmed);
        if (bullet) return <p key={i} className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-current opacity-60" /><span>{renderInline(trimmed.replace(/^[-*•]\s+/, ''))}</span></p>;
        const numbered = /^(\d+)[.)]\s+/.exec(trimmed);
        if (numbered) return <p key={i} className="flex gap-2"><span className="shrink-0 font-semibold opacity-70">{numbered[1]}.</span><span>{renderInline(trimmed.replace(/^\d+[.)]\s+/, ''))}</span></p>;
        return <p key={i} className="whitespace-pre-wrap">{renderInline(trimmed)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  // render **bold** segments
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>);
}
