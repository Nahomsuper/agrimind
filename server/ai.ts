import { getSetting } from './db.js';

export type AiProvider = 'openrouter' | 'gemini' | 'none';

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentPart[];
}

export class AiError extends Error {
  code: 'not_configured' | 'auth' | 'rate_limit' | 'network' | 'provider' | 'invalid_response';
  status?: number;
  constructor(code: AiError['code'], message: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function geminiKey(): string | undefined {
  return process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? process.env.GOOGLE_GEMINI_API_KEY ?? undefined;
}

export function aiProvider(): AiProvider {
  const forced = (process.env.AI_PROVIDER ?? '').toLowerCase();
  if (forced === 'openrouter') return process.env.OPENROUTER_API_KEY ? 'openrouter' : 'none';
  if (forced === 'gemini' || forced === 'google') return geminiKey() ? 'gemini' : 'none';
  if (process.env.OPENROUTER_API_KEY) return 'openrouter';
  if (geminiKey()) return 'gemini';
  return 'none';
}

export function aiConfigured(): boolean {
  return aiProvider() !== 'none';
}

export function activeModel(vision = false): string {
  const adminModel = vision ? getSetting('ai_vision_model', '') : getSetting('ai_model', '');
  if (adminModel) return adminModel;
  const provider = aiProvider();
  if (provider === 'gemini') {
    return vision
      ? process.env.GEMINI_VISION_MODEL ?? process.env.GEMINI_MODEL ?? 'gemini-3.5-flash'
      : process.env.GEMINI_MODEL ?? 'gemini-3.5-flash';
  }
  // OpenRouter (default provider)
  return vision
    ? process.env.OPENROUTER_VISION_MODEL ?? process.env.OPENROUTER_MODEL ?? 'google/gemini-3.5-flash'
    : process.env.OPENROUTER_MODEL ?? 'google/gemini-3.5-flash';
}

export function aiStatus(): {
  configured: boolean;
  provider: AiProvider;
  model: string;
  visionModel: string;
} {
  return {
    configured: aiConfigured(),
    provider: aiProvider(),
    model: activeModel(false),
    visionModel: activeModel(true),
  };
}

function numericSetting(key: string, envName: string, fallback: number): number {
  const admin = getSetting(key, '');
  const env = process.env[envName];
  const n = Number(admin || env || fallback);
  return Number.isFinite(n) ? n : fallback;
}

export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  vision?: boolean;
}

export async function chatCompletion(messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  const provider = aiProvider();
  if (provider === 'none') {
    throw new AiError(
      'not_configured',
      'No AI provider is configured. Set GEMINI_API_KEY (Google Gemini) or OPENROUTER_API_KEY (OpenRouter), then restart.',
    );
  }
  const temperature = opts.temperature ?? numericSetting('ai_temperature', 'AI_TEMPERATURE', 0.4);
  const maxTokens = opts.maxTokens ?? numericSetting('ai_max_tokens', 'AI_MAX_TOKENS', 2048);
  const model = activeModel(opts.vision);

  if (provider === 'gemini') {
    return geminiChat(messages, { model, temperature, maxTokens, json: opts.json });
  }
  return openRouterChat(messages, { model, temperature, maxTokens, json: opts.json });
}

// ----------------------------- OpenRouter ----------------------------------
async function openRouterChat(
  messages: ChatMessage[],
  cfg: { model: string; temperature: number; maxTokens: number; json?: boolean },
): Promise<string> {
  const baseUrl = process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1';
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages,
    temperature: cfg.temperature,
    max_tokens: cfg.maxTokens,
  };
  if (cfg.json) body.response_format = { type: 'json_object' };

  const payload = await httpJsonWithRetry(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL ?? process.env.APP_URL ?? 'http://localhost:5173',
      'X-Title': process.env.OPENROUTER_APP_NAME ?? 'Agrimind',
    },
    body: JSON.stringify(body),
  });

  const choice = (payload as { choices?: { message?: { content?: string } }[] }).choices?.[0];
  const content = choice?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new AiError('invalid_response', 'AI provider returned an empty response.');
  }
  return content;
}

// ------------------------------- Gemini ------------------------------------
interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
}

function toGeminiParts(content: string | ContentPart[]): GeminiPart[] {
  if (typeof content === 'string') return [{ text: content }];
  const parts: GeminiPart[] = [];
  for (const p of content) {
    if (p.type === 'text') parts.push({ text: p.text });
    else {
      const match = /^data:([^;]+);base64,(.*)$/s.exec(p.image_url.url);
      if (match) parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
      else parts.push({ text: `[image at ${p.image_url.url}]` });
    }
  }
  return parts;
}

async function geminiChat(
  messages: ChatMessage[],
  cfg: { model: string; temperature: number; maxTokens: number; json?: boolean },
): Promise<string> {
  const systemTexts = messages.filter((m) => m.role === 'system').map((m) => (typeof m.content === 'string' ? m.content : ''));
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: toGeminiParts(m.content) }));

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: cfg.temperature,
      maxOutputTokens: cfg.maxTokens,
      ...(cfg.json ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (systemTexts.length) body.system_instruction = { parts: [{ text: systemTexts.join('\n\n') }] };

  const baseUrl = process.env.GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta';
  const key = geminiKey();
  const payload = await httpJsonWithRetry(`${baseUrl.replace(/\/$/, '')}/models/${cfg.model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key ?? '' },
    body: JSON.stringify(body),
  });

  const candidates = (payload as { candidates?: { content?: { parts?: { text?: string }[] } }[] }).candidates;
  const text = candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text.trim()) {
    const errMsg = (payload as { error?: { message?: string } }).error?.message;
    throw new AiError('invalid_response', errMsg ?? 'AI provider returned an empty response.');
  }
  return text;
}

// ------------------------------ HTTP ---------------------------------------
async function httpJsonWithRetry(url: string, init: RequestInit, retries = 1): Promise<unknown> {
  let lastErr: AiError | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(120_000) });
    } catch (e) {
      lastErr = new AiError('network', `Could not reach AI provider: ${(e as Error).message}`);
      if (attempt < retries) continue;
      throw lastErr;
    }
    let payload: unknown = null;
    const raw = await res.text();
    try {
      payload = raw ? JSON.parse(raw) : null;
    } catch {
      payload = null;
    }
    if (res.ok) return payload;

    const providerMessage =
      (payload as { error?: { message?: string } } | null)?.error?.message ?? raw.slice(0, 300) ?? res.statusText;
    if (res.status === 401 || res.status === 403) throw new AiError('auth', `AI provider rejected the API key: ${providerMessage}`, res.status);
    if (res.status === 429) {
      lastErr = new AiError('rate_limit', `AI provider rate limit reached: ${providerMessage}`, res.status);
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      throw lastErr;
    }
    if (res.status >= 500) {
      lastErr = new AiError('provider', `AI provider error (${res.status}): ${providerMessage}`, res.status);
      if (attempt < retries) continue;
      throw lastErr;
    }
    throw new AiError('provider', `AI provider rejected the request (${res.status}): ${providerMessage}`, res.status);
  }
  throw lastErr ?? new AiError('provider', 'Unknown AI provider error.');
}
