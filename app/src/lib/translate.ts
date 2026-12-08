/**
 * Translation and matching: the model translates each paragraph and marks which parts of the original and
 * the translation correspond, together with a glossary line for every word and expression (see markup.ts).
 * Paragraphs are sent in small chunks, several at once, and each chunk is saved as soon as it arrives.
 */
import { db, type Article } from './db';
import { ingestParagraph } from './glossary';
import { languageName } from './languages';
import { parseResponse } from './markup';
import { complete } from './model';

export function systemPrompt(src: string, tgt: string): string {
  const S = languageName(src);
  const T = languageName(tgt);
  return `You are the translation engine of a language-learning news reader. You receive numbered paragraphs of a news article in ${S}. For each paragraph, write three blocks exactly in this format:

@P<n>
S: <the paragraph, with every word or expression in a bracketed unit>
T: <the translation into ${T}, with bracketed units pointing back to the source>
G:
<one glossary line per source unit number>

Rules for S:
- Reproduce the paragraph exactly, character for character. Put each unit as [text|number]. Spaces and punctuation stay outside the brackets.
- A unit is one word, or several words that together mean something their parts don't: an idiom, a fixed expression, a phrasal or reflexive verb, a separable verb, a compound tense.
- When one unit is split across the sentence (such as German separable verbs and compound tenses, or French ne ... pas), give every part the same number.
- Number units 1, 2, 3 ... within each paragraph.

Rules for T:
- A natural, faithful translation into ${T}, written as a good newspaper translator would.
- Put each translated part in a unit [text|numbers], where numbers lists the source unit numbers it renders, comma-separated, such as [for the|6] or [has convened|5] or [the state election|3,4].
- Words with no counterpart in the source may stand outside brackets.

Rules for G, one line per source unit number:
number|lemma|part of speech|meaning|frequency
- lemma: the dictionary form in ${S}. Verbs in the infinitive (separable verbs joined), nouns in the singular with their definite article if ${S} has grammatical gender, expressions in their canonical form.
- part of speech: noun, verb, adj, adv, prep, conj, pron, det, num, expr, or name (people, places, organisations).
- meaning: a short ${T} gloss of the meaning in this context, dictionary style.
- frequency: your estimate of how common the lemma is in general ${S}, on the Zipf scale from 1 (very rare) to 7 (the most common words), with one decimal.

Write nothing else.`;
}

/**
 * Groups paragraph indexes into chunks of roughly `maxWords` words. The first chunk is kept to `firstWords`,
 * so the opening of the article appears quickly while the rest is still being translated.
 */
export function chunk(paragraphs: { text: string }[], maxWords = 160, firstWords = 60): number[][] {
  const chunks: number[][] = [];
  let current: number[] = [];
  let words = 0;
  paragraphs.forEach((p, i) => {
    const w = p.text.split(/\s+/).length;
    const limit = chunks.length ? maxWords : firstWords;
    if (current.length && words + w > limit) {
      chunks.push(current);
      current = [];
      words = 0;
    }
    current.push(i);
    words += w;
  });
  if (current.length) chunks.push(current);
  return chunks;
}

const running = new Set<string>();

/** Translates whatever is missing of an article into `known`. Safe to call repeatedly. */
export async function analyzeArticle(articleId: string, known: string, concurrency = 4): Promise<void> {
  const runKey = `${articleId}|${known}`;
  if (running.has(runKey)) return;
  running.add(runKey);
  try {
    const article = await db.articles.get(articleId);
    if (!article) return;
    const existing = article.analyses[known]?.paras ?? [];
    const missing = article.paragraphs.map((_, i) => i).filter((i) => !existing[i]);
    if (!missing.length) return;
    await setAnalysis(articleId, known, (a) => ({ ...a, status: 'pending', error: undefined, startedAt: Date.now() }));

    const queue = chunk(missing.map((i) => article.paragraphs[i])).map((c) => c.map((j) => missing[j]));
    const system = systemPrompt(article.lang, known);
    const errors: string[] = [];
    const worker = async () => {
      for (let indexes = queue.shift(); indexes; indexes = queue.shift()) {
        const user = indexes.map((i) => `@P${i}\n${article.paragraphs[i].text}`).join('\n\n');
        try {
          const parsed = parseResponse(await complete({ system, user }));
          for (const i of indexes) {
            const para = parsed.get(i);
            if (!para) continue;
            await setAnalysis(articleId, known, (a) => {
              const paras = [...a.paras];
              paras[i] = para;
              return { ...a, paras };
            });
            await ingestParagraph(article, para, known);
          }
        } catch (e) {
          errors.push(e instanceof Error ? e.message : String(e));
        }
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));

    const after = (await db.articles.get(articleId))?.analyses[known];
    const complete_ = after && article.paragraphs.every((_, i) => after.paras[i]);
    await setAnalysis(articleId, known, (a) =>
      complete_
        ? { ...a, status: 'done', error: undefined }
        : { ...a, status: 'error', error: errors[0] ?? 'Some paragraphs could not be translated.' },
    );
  } finally {
    running.delete(runKey);
  }
}

async function setAnalysis(
  articleId: string,
  known: string,
  update: (a: Article['analyses'][string]) => Article['analyses'][string],
) {
  await db.transaction('rw', db.articles, async () => {
    const article = await db.articles.get(articleId);
    if (!article) return;
    const current = article.analyses[known] ?? { status: 'pending' as const, paras: [] };
    await db.articles.update(articleId, { analyses: { ...article.analyses, [known]: update(current) } });
  });
}
