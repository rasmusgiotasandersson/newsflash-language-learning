/**
 * Every call to a language model goes through here, and this is the one place the key is looked up.
 * A hosted version can hand out its own key by changing getApiKey alone.
 */
import { getSettings, updateSettings } from './db';

export class MissingKeyError extends Error {
  constructor() {
    super('Add your OpenRouter key in Settings.');
  }
}

async function getApiKey(): Promise<string> {
  return (await getSettings()).apiKey.trim();
}

export interface CompleteOptions {
  model: string;
  system: string;
  user: string;
  maxTokens?: number;
  signal?: AbortSignal;
}

export async function complete({ model, system, user, maxTokens = 16000, signal }: CompleteOptions): Promise<string> {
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
