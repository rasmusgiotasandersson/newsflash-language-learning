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
}

/** A request that has not answered by then is abandoned with an error, instead of waiting forever. */
const TIMEOUT_MS = 4 * 60_000;

export async function complete(options: CompleteOptions): Promise<string> {
  const settings = await getSettings();
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  try {
    if (settings.provider === 'claude-code') return await completeClaudeCode({ ...options, signal }, settings.claudeModel);
    return await completeOpenRouter({ ...options, signal }, settings.model);
  } catch (e) {
    if (timeout.aborted) throw new Error(`The model did not answer within ${TIMEOUT_MS / 60_000} minutes.`);
    throw e;
  }
}

async function completeClaudeCode({ system, user, signal }: CompleteOptions, model: string): Promise<string> {
  if (!CLAUDE_CODE_AVAILABLE) throw new Error('Claude Code works only when the app runs locally. Pick OpenRouter in Settings.');
  const res = await fetch('/api/claude', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system, user, model }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || typeof data.text !== 'string') throw new Error(data.error ?? `Claude Code failed (${res.status})`);
  return data.text;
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

async function completeOpenRouter({ system, user, maxTokens = 16000, signal }: CompleteOptions, model: string): Promise<string> {
  const key = await getApiKey();
  if (!key) throw new MissingKeyError();
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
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
      // Translation needs no extended thinking, and thinking first delays every paragraph.
      reasoning: { enabled: false },
      usage: { include: true },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (!res.ok) {
    let detail = await res.text();
    try {
      detail = JSON.parse(detail).error?.message ?? detail;
    } catch {
      /* keep the raw text */
    }
    throw new Error(`OpenRouter ${res.status}: ${detail}`);
  }
  const data = await res.json();
  const cost = Number(data.usage?.cost);
  if (Number.isFinite(cost) && cost > 0) await updateSettings((s) => ({ spend: s.spend + cost }));
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('OpenRouter returned no text.');
  return content;
}
