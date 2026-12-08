/**
 * Every call to a language model goes through here, and this is the one place the key is looked up.
 * A hosted version can hand out its own key by changing getApiKey alone.
 *
 * Two services: OpenRouter, on the reader's own key, and, when the app runs locally with `npm run dev`,
 * Claude Code on the same computer, on the person's Claude subscription (see claude-code.ts).
 */
import { getSettings, updateSettings } from './db';

export class MissingKeyError extends Error {
  constructor() {
    super('Add your OpenRouter key in Settings.');
  }
}

/** Claude Code is reachable only through the local dev server (set in vite.config.ts). */
export const CLAUDE_CODE_AVAILABLE = __CLAUDE_CODE__;

async function getApiKey(): Promise<string> {
  return (await getSettings()).apiKey.trim();
}

export interface CompleteOptions {
  system: string;
  user: string;
  maxTokens?: number;
  signal?: AbortSignal;
  /** Called with the whole answer so far, each time more of it streams in. */
  onText?: (soFar: string) => void;
  /** Called with what the call cost in US dollars, when the service reports it. */
  onCost?: (dollars: number) => void;
}

/** Reads a streamed response body, passing each decoded piece to `onChunk`. */
async function readStream(res: Response, onChunk: (piece: string) => void) {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onChunk(decoder.decode(value, { stream: true }));
  }
  onChunk(decoder.decode());
}

/** A request that has not answered by then is abandoned with an error, instead of waiting forever. */
const TIMEOUT_MS = 4 * 60_000;

export async function complete(options: CompleteOptions): Promise<string> {
  const settings = await getSettings();
  return settings.provider === 'claude-code'
    ? completeWith('claude-code', settings.claudeModel, options)
    : completeWith('openrouter', settings.model, options);
}

/** A call to a given service and model, whatever the settings say; the benchmark compares models this way. */
export async function completeWith(provider: 'openrouter' | 'claude-code', model: string, options: CompleteOptions): Promise<string> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  try {
    if (provider === 'claude-code') return await completeClaudeCode({ ...options, signal }, model);
    return await completeOpenRouter({ ...options, signal }, model);
  } catch (e) {
    if (timeout.aborted) throw new Error(`The model did not answer within ${TIMEOUT_MS / 60_000} minutes.`);
    throw e;
  }
}

/** The local endpoint streams plain text; a NUL character introduces an error message instead. */
async function completeClaudeCode({ system, user, signal, onText }: CompleteOptions, model: string): Promise<string> {
  if (!CLAUDE_CODE_AVAILABLE) throw new Error('Claude Code works only when the app runs locally. Pick OpenRouter in Settings.');
  const res = await fetch('/api/claude', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system, user, model }),
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? `Claude Code failed (${res.status})`);
  }
  let text = '';
  await readStream(res, (piece) => {
    if (!piece) return;
    text += piece;
    if (!text.includes('\u0000')) onText?.(text);
  });
  const nul = text.indexOf('\u0000');
  if (nul >= 0) throw new Error(`Claude Code: ${text.slice(nul + 1).trim() || 'failed'}`);
  return text;
}

export interface ClaudeCodeStatus {
  available: boolean;
  loggedIn: boolean;
  detail?: string;
}

export async function claudeCodeStatus(): Promise<ClaudeCodeStatus> {
  try {
    const res = await fetch('/api/claude');
    if (!res.ok) return { available: false, loggedIn: false };
    return await res.json();
  } catch {
    return { available: false, loggedIn: false };
  }
}

async function completeOpenRouter({ system, user, maxTokens = 16000, signal, onText, onCost }: CompleteOptions, model: string): Promise<string> {
  const key = await getApiKey();
  if (!key) throw new MissingKeyError();
  // Translation needs no extended thinking, and thinking first delays every paragraph. Some models refuse to
  // turn it off (Sonnet 5.5 on OpenRouter answers "Reasoning is mandatory"), so each refusal steps down to
  // the least thinking the model accepts.
  const reasoningSettings = [{ enabled: false }, { effort: 'minimal' }, undefined];
  let res: Response | undefined;
  let detail = '';
  for (const reasoning of reasoningSettings) {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': location.origin,
        'X-Title': 'Language learning',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature: 0.2,
        stream: true,
        ...(reasoning ? { reasoning } : {}),
        usage: { include: true },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (res.status !== 400) break;
    detail = await res.text();
  }
  if (!res || !res.ok || !res.body) {
    if (res && res.status !== 400) detail = await res.text();
    try {
      detail = JSON.parse(detail).error?.message ?? detail;
    } catch {
      /* keep the raw text */
    }
    throw new Error(`OpenRouter ${res?.status}: ${detail}`);
  }
  // Server-sent events: lines of "data: {json}", ending with "data: [DONE]"; lines starting ":" are comments.
  let text = '';
  let buffer = '';
  let cost = 0;
  let streamError: string | null = null;
  await readStream(res, (piece) => {
    buffer += piece;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      let data;
      try {
        data = JSON.parse(payload);
      } catch {
        continue;
      }
      if (data.error) streamError = data.error.message ?? JSON.stringify(data.error);
      const delta = data.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta) {
        text += delta;
        onText?.(text);
      }
      if (Number.isFinite(Number(data.usage?.cost))) cost = Number(data.usage.cost);
    }
  });
  if (cost > 0) {
    onCost?.(cost);
    await updateSettings((s) => ({ spend: s.spend + cost }));
  }
  if (streamError) throw new Error(`OpenRouter: ${streamError}`);
  if (!text) throw new Error('OpenRouter returned no text.');
  return text;
}
