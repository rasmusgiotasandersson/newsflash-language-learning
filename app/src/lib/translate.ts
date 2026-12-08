/**
 * Translation and matching: the app numbers every word, and the model translates each paragraph, marking
 * which source words each part of the translation renders, with a glossary line for every word and expression
 * (see markup.ts). Paragraphs go in small chunks, several at once, and each answer is saved as it streams in.
 */
import { db, needsTranslation, type Article } from './db';
import { ingestParagraph } from './glossary';
import { languageName } from './languages';
import { numbered, parseResponse, tokenize, type ParaAnalysis } from './markup';
import { complete } from './model';

export function systemPrompt(src: string, tgt: string): string {
  const S = languageName(src);
  const T = languageName(tgt);
  return `You are the translation engine of a language-learning news reader. You receive numbered paragraphs of a news article in ${S}. Every word carries its number in braces, like Landtag{2}. For each paragraph, write exactly:

@P<n>
T: <the translation into ${T}>
G:
<glossary lines>

Rules for T:
- A natural, faithful translation into ${T}, as a good newspaper translator would write it. No quotation marks around the line.
- Put each translated part in a unit [text|numbers], where numbers lists the source word numbers it renders, comma-separated, such as [for the|6] or [has convened|5,8].
- Words with no counterpart in the source may stand outside brackets.

Rules for G: one line per unit of the source paragraph, and every source word number in exactly one line.
numbers|lemma|part of speech|meaning|frequency
- A unit is one word, or several words that together mean something their parts don't: an idiom, a fixed expression, a phrasal or reflexive verb, a separable verb, a compound tense, a name of several words. Its words may be apart in the sentence, as in tritt{4} ... an{8} (4,8).
- lemma: the dictionary form in ${S}. Verbs in the infinitive (separable verbs joined), nouns in the singular with their definite article if ${S} has grammatical gender, expressions in their canonical form.
- part of speech: noun, verb, adj, adv, prep, conj, pron, det, num, expr, or name (people, places, organisations).
- meaning: a short ${T} gloss of the meaning in this context, dictionary style.
- frequency: your estimate of how common the lemma is in general ${S}, on the Zipf scale from 1 (very rare) to 7 (the most common words), with one decimal.

Example, for a German paragraph translated into English. Input:
@P0
Die{1} CDU{2} hat{3} sich{4} kurzfristig{5} entschlossen{6}.

Output:
@P0
T: [The|1] [CDU|2] [has decided|3,4,6] [at short notice|5].
G:
1|die|det|the|6.9
2|CDU|name|CDU (Christian Democratic Union, a German party)|3.8
3,4,6|sich entschließen|verb|to decide|4.3
5|kurzfristig|adv|at short notice|3.5

The translation never contains braces. Write nothing else.`;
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

/** How often a streaming answer is saved, so the page shows the translation as it arrives. */
const SAVE_EVERY_MS = 250;

/** Translates whatever is missing of an article into `known`. Safe to call repeatedly. */
export async function analyzeArticle(articleId: string, known: string, concurrency = 4): Promise<void> {
  const runKey = `${articleId}|${known}`;
  if (running.has(runKey)) return;
  running.add(runKey);
  try {
    const article = await db.articles.get(articleId);
    if (!article) return;
    const existing = article.analyses[known]?.paras ?? [];
    const missing = article.paragraphs.map((_, i) => i).filter((i) => needsTranslation(article.paragraphs[i]) && (!existing[i] || existing[i]?.partial));
    if (!missing.length) return;
    await setAnalysis(articleId, known, (a) => ({ ...a, status: 'pending', error: undefined, startedAt: Date.now() }));

    const tokens = new Map(article.paragraphs.map((p, i) => [i, tokenize(p.text, article.lang)]));
    const queue = chunk(missing.map((i) => article.paragraphs[i])).map((c) => c.map((j) => missing[j]));
    const system = systemPrompt(article.lang, known);
    const errors: string[] = [];

    const save = (parsed: Map<number, ParaAnalysis>, indexes: number[]) =>
      setAnalysis(articleId, known, (a) => {
        const paras = [...a.paras];
        for (const i of indexes) {
          const para = parsed.get(i);
          if (para && !(paras[i] && !paras[i]!.partial)) paras[i] = para;
        }
        return { ...a, paras };
      });

    const worker = async () => {
      for (let indexes = queue.shift(); indexes; indexes = queue.shift()) {
        const chunkTokens = new Map(indexes.map((i) => [i, tokens.get(i)!]));
        const user = indexes.map((i) => `@P${i}\n${numbered(tokens.get(i)!)}`).join('\n\n');
        let lastSave = 0;
        let saving = Promise.resolve();
        try {
          const text = await complete({
            system,
            user,
            onText: (soFar) => {
              const now = Date.now();
              if (now - lastSave < SAVE_EVERY_MS) return;
              lastSave = now;
              saving = saving.then(() => save(parseResponse(soFar, chunkTokens, false), indexes));
            },
          });
          await saving;
          const parsed = parseResponse(text, chunkTokens, true);
          await save(parsed, indexes);
          for (const i of indexes) {
            const para = parsed.get(i);
            if (para) await ingestParagraph(article, para, known);
          }
        } catch (e) {
          await saving.catch(() => undefined);
          errors.push(e instanceof Error ? e.message : String(e));
        }
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));

    const after = (await db.articles.get(articleId))?.analyses[known];
    const finished = after && article.paragraphs.every((p, i) => !needsTranslation(p) || (after.paras[i] && !after.paras[i]!.partial));
    await setAnalysis(articleId, known, (a) =>
      finished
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
