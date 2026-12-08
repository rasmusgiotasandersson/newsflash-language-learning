/**
 * Local development only: runs translation-benchmark jobs (see ../../../translation-benchmark.md) handed out
 * by the dev server (bench-server.ts). Each job goes through the app's own prompt, chunking, parsing and
 * model calls, four calls at a time as in the reader. A window takes OpenRouter jobs only if it holds a key,
 * and Claude Code jobs only if it was told to (localStorage "bench-claude-code" = "1"). What it reports back
 * is the translation, timings and cost: never the key.
 */
import { getSettings, needsTranslation, type Paragraph } from '../lib/db';
import { languageName } from '../lib/languages';
import { parseResponse, renderingOf, srcText, tokenize, type ParaAnalysis } from '../lib/markup';
import { completeWith } from '../lib/model';
import { chunk, systemPrompt, userMessage } from '../lib/translate';

export interface BenchText {
  id: string;
  lang: string;
  url: string;
  paragraphs: Paragraph[];
}

interface Job {
  id: string;
  kind: 'translate' | 'judge';
  provider: 'openrouter' | 'claude-code';
  model: string;
  textId: string;
  lang: string;
}

export interface TranslateResult {
  jobId: string;
  kind: 'translate';
  provider: string;
  model: string;
  textId: string;
  lang: string;
  error?: string;
  firstMs?: number;
  totalMs?: number;
  cost?: number;
  paras?: Record<number, ParaAnalysis>;
  expected?: number;
  raw?: string[];
}

const post = (path: string, body: unknown) =>
  fetch(`/api/bench${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

const texts = async (): Promise<BenchText[]> => (await fetch('/api/bench/texts')).json();

async function translate(job: Job, text: BenchText): Promise<Omit<TranslateResult, 'jobId' | 'kind'>> {
  const tokens = new Map(text.paragraphs.map((p, i) => [i, tokenize(p.text, text.lang)]));
  const wanted = text.paragraphs.map((_, i) => i).filter((i) => needsTranslation(text.paragraphs[i]));
  const queue = chunk(wanted.map((i) => text.paragraphs[i])).map((c) => c.map((j) => wanted[j]));
  const system = systemPrompt(text.lang, job.lang);
  const start = performance.now();
  let firstMs: number | undefined;
  let cost = 0;
  const paras: Record<number, ParaAnalysis> = {};
  const raw: string[] = [];
  const worker = async () => {
    for (let indexes = queue.shift(); indexes; indexes = queue.shift()) {
      const chunkTokens = new Map(indexes.map((i) => [i, tokens.get(i)!]));
      const answer = await completeWith(job.provider, job.model, {
        system,
        user: userMessage(indexes, tokens, job.lang),
        onCost: (c) => (cost += c),
        onText: (soFar) => {
          if (firstMs === undefined && [...parseResponse(soFar, chunkTokens, false).values()].some((p) => p.tgt.some((s) => s.u))) {
            firstMs = performance.now() - start;
          }
        },
      });
      raw.push(answer);
      for (const [i, p] of parseResponse(answer, chunkTokens, true)) paras[i] = p;
    }
  };
  try {
    await Promise.all(Array.from({ length: 4 }, worker));
  } catch (e) {
    // Report what it cost even when it failed, so the spending cap stays right.
    return { provider: job.provider, model: job.model, textId: job.textId, lang: job.lang, error: String(e instanceof Error ? e.message : e), cost };
  }
  return {
    provider: job.provider,
    model: job.model,
    textId: job.textId,
    lang: job.lang,
    firstMs,
    totalMs: performance.now() - start,
    cost,
    paras,
    expected: wanted.length,
    raw,
  };
}

/** A small seeded random generator, so the links sampled for judging are the same on every run. */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Up to `n` links of a translation: the source words of a unit and the part of the translation they light up. */
export function sampleLinks(paras: Record<number, ParaAnalysis>, n: number, seed: string): { src: string; tgt: string }[] {
  const all: { src: string; tgt: string }[] = [];
  for (const p of Object.values(paras)) {
    const units = [...new Set(p.src.filter((s) => s.u !== undefined && /\p{L}/u.test(s.t)).map((s) => s.u!))];
    for (const u of units) {
      const tgt = renderingOf(p.tgt, u);
      if (!tgt.trim()) continue;
      const src = p.src.filter((s) => s.u === u).map((s) => s.t).join(' ').replace(/\s+/g, ' ').trim();
      all.push({ src, tgt });
    }
  }
  const rnd = seeded(seed);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, n);
}

const LINKS = 20;

/** Rates every model's translation of one text into one language, without saying which model wrote which. */
async function judge(job: Job, text: BenchText) {
  const all: TranslateResult[] = await (await fetch('/api/bench/results')).json();
  const runs = all.filter((r) => r.kind === 'translate' && r.textId === job.textId && r.lang === job.lang && !r.error && r.paras);
  const reference = runs.find((r) => r.model === 'opus');
  const rnd = seeded(job.id);
  const order = runs.map((r) => ({ r, k: rnd() })).sort((a, b) => a.k - b.k).map((x) => x.r);
  const labels = order.map((_, i) => String.fromCharCode(65 + i));
  const wanted = text.paragraphs.map((_, i) => i).filter((i) => needsTranslation(text.paragraphs[i]));
  const paraText = (r: TranslateResult, i: number) => (r.paras?.[i] ? r.paras[i].tgt.map((s) => s.t).join('').trim() : '(missing)');
  const S = languageName(text.lang);
  const T = languageName(job.lang);

  const system = `You evaluate translations of news paragraphs from ${S} into ${T}, for a language-learning reader that shows the translation next to the original and lights up which part of the translation renders which source words. Be strict and consistent. Answer with JSON only.`;
  const user = [
    `SOURCE (${S}):`,
    ...wanted.map((i, k) => `[${k + 1}] ${srcText(tokenize(text.paragraphs[i].text, text.lang).map((t) => ({ t: t.t })))}`),
    '',
    reference
      ? `GUIDE: a strong ${T} translation, shown only to help you understand the source. It is not the answer to match: a different wording that is just as accurate and natural deserves the same score.`
      : '',
    ...(reference ? wanted.map((i, k) => `[${k + 1}] ${paraText(reference, i)}`) : []),
    '',
    ...order.flatMap((r, c) => [
      `CANDIDATE ${labels[c]}:`,
      ...wanted.map((i, k) => `[${k + 1}] ${paraText(r, i)}`),
      `Links of candidate ${labels[c]} (source words => the part of the translation lit up with them):`,
      ...sampleLinks(r.paras!, LINKS, `${job.id}|${r.model}`).map((l, k) => `L${k + 1}. ${l.src} => ${l.tgt}`),
      '',
    ]),
    `For every candidate, give per paragraph: accuracy (1-5: does it say what the source says, nothing lost, added or wrong?) and naturalness (1-5: is it fluent, idiomatic ${T} a newspaper could print?). A missing paragraph scores 1 on both. List the paragraphs not written in ${T}. For each link, 1 if the translation part really renders those source words (in this context), else 0.`,
    `Answer exactly: {"A": {"accuracy": [..], "naturalness": [..], "wrongLanguage": [..], "links": [..]}, "B": ...}`,
  ].join('\n');

  const answer = await completeWith('claude-code', job.model, { system, user });
  const json = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1));
  return {
    model: job.model,
    textId: job.textId,
    lang: job.lang,
    scores: Object.fromEntries(order.map((r, c) => [r.model, json[labels[c]] ?? null])),
  };
}

let started = false;

/** Starts taking jobs, if this window can run any. */
export async function start() {
  if (started) return;
  started = true;
  const window = Math.random().toString(36).slice(2, 8);
  const slots: Record<string, number> = { openrouter: 3, 'claude-code': 2 };
  const busy: Record<string, number> = { openrouter: 0, 'claude-code': 0 };

  const tick = async () => {
    const providers: string[] = [];
    if ((await getSettings()).apiKey.trim()) providers.push('openrouter');
    if (localStorage.getItem('bench-claude-code') === '1') providers.push('claude-code');
    for (;;) {
      const free = providers.filter((p) => busy[p] < slots[p]);
      if (!free.length) return;
      const { job } = (await post('/take', { providers: free, window })) as { job: Job | null };
      if (!job) return;
      busy[job.provider]++;
      void (async () => {
        try {
          const text = (await texts()).find((t) => t.id === job.textId);
          if (!text) throw new Error(`No text ${job.textId}`);
          const result = job.kind === 'judge' ? await judge(job, text) : await translate(job, text);
          await post('/result', { jobId: job.id, kind: job.kind, ...result });
        } catch (e) {
          await post('/result', { jobId: job.id, kind: job.kind, error: String(e instanceof Error ? e.message : e) });
        } finally {
          busy[job.provider]--;
          void tick();
        }
      })();
    }
  };
  void tick();
  setInterval(() => void tick(), 15_000);
}
