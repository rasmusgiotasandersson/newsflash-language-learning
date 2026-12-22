/**
 * Translation and matching: the app numbers every word, and the model translates each paragraph, marking
 * which source words each part of the translation renders, with a glossary line for every word and expression
 * (see markup.ts). Paragraphs go in small chunks, several at once, and each answer is saved as it streams in.
 */
import { t } from '../i18n';
import { db, needsTranslation, type Article, type Paragraph } from './db';
import { ingestParagraph } from './glossary';
import { languageName } from './languages';
import { numbered, parseResponse, tokenize, type ParaAnalysis, type WordToken } from './markup';
import { complete } from './model';

/**
 * The prompt's worked example, translated into each language the reader can know (KNOWN in languages.ts). With an English example
 * only, Haiku often translated into English whatever language was asked for.
 */
const EXAMPLES: Record<string, { t: string; the: string; cdu: string; decide: string; short: string; grammar: string }> = {
  en: { t: '[The|Die{1}] [CDU|CDU{2}] [has decided|hat{3} sich{4} entschlossen{6}] [at short notice|kurzfristig{5}].', the: 'the', cdu: 'CDU (Christian Democratic Union, a German party)', decide: 'to decide', short: 'at short notice', grammar: 'perfect, 3rd person singular' },
  sv: { t: '[CDU|Die{1} CDU{2}] [har bestämt sig|hat{3} sich{4} entschlossen{6}] [med kort varsel|kurzfristig{5}].', the: 'den, det (bestämd artikel)', cdu: 'CDU (Kristdemokratiska unionen, ett tyskt parti)', decide: 'bestämma sig', short: 'med kort varsel', grammar: 'perfekt, tredje person singular' },
};

export function systemPrompt(src: string, tgt: string): string {
  const S = languageName(src);
  const T = languageName(tgt);
  const e = EXAMPLES[tgt] ?? EXAMPLES.en;
  return `You are the translation engine of a language-learning news reader. You receive numbered paragraphs of a news article in ${S}. Every word carries its number in braces, like Landtag{2}. For each paragraph, write exactly:

@P<n>
T: <the translation into ${T}>
G:
<glossary lines>

Rules for T:
- A natural, faithful translation into ${T}, as a good newspaper translator would write it. No quotation marks around the line.
- Put each translated part in a unit [text|source words], where source words are the words it renders, copied exactly from the input with their numbers, as in the example below.
- Follow ${T} word order, not the source's: units come in whatever order the ${T} sentence needs, and one unit may render several source words.
- Words with no counterpart in the source may stand outside brackets.

Rules for G: one line per unit of the source paragraph, and every source word in exactly one line.
words|lemma|part of speech|meaning|frequency|lemma pronunciation|pronunciation in the text|form
- words: the unit's words copied exactly as they appear in the input, each with its number, such as Landtag{2} or tritt{4} an{8}.
- A unit is one word, or several words that together mean something their parts don't: an idiom, a fixed expression, a phrasal or reflexive verb, a separable verb, a compound tense, a name of several words. Its words may be apart in the sentence, as in tritt{4} ... an{8}.
- lemma: the dictionary form in ${S}. Verbs in the infinitive (separable verbs joined), nouns in the singular with their definite article if ${S} has grammatical gender, expressions in their canonical form. For a number written in digits, the lemma is the number written out in ${S} words as it is read aloud here, in the form the sentence needs (an ordinal, a year, an inflected form). A percent or per mille sign is part of its number's word and is read with it, so the lemma, both pronunciations and the meaning include it.
- part of speech: noun, verb, adj, adv, prep, conj, pron, det, num, expr, or name (people, places, organisations).
- meaning: a short ${T} gloss of the meaning in this context, dictionary style. For a number written in digits, the meaning is the number written out in ${T} words as your translation is read aloud at that place, which may be another form than ${S} uses (an ordinal where ${S} has a cardinal, as in a date).
- frequency: your estimate of how common the lemma is in general ${S}, on the Zipf scale from 1 (very rare) to 7 (the most common words), with one decimal.
- lemma pronunciation: the lemma's standard pronunciation in IPA, between slashes, as a dictionary gives it.
- pronunciation in the text: the unit's words as they stand in the text, in IPA between slashes, in the order they appear.
- form: when the words in the text are not the lemma itself, which form of it they are, named in ${T} as a grammar book does: tense and person for a verb, case and number for a noun or article, degree for an adjective. Empty when the words are the lemma, but keep the bar before it.

Write the translation and every meaning in ${T}.

Example. Input:
@P0
Die{1} CDU{2} hat{3} sich{4} kurzfristig{5} entschlossen{6}.

Output:
@P0
T: ${e.t}
G:
Die{1}|die|det|${e.the}|6.9|/diː/|/diː/|
CDU{2}|CDU|name|${e.cdu}|3.8|/tseːdeːˈʔuː/|/tseːdeːˈʔuː/|
hat{3} sich{4} entschlossen{6}|sich entschließen|verb|${e.decide}|4.3|/zɪç ɛntˈʃliːsn̩/|/hat zɪç ɛntˈʃlɔsn̩/|${e.grammar}
kurzfristig{5}|kurzfristig|adv|${e.short}|3.5|/ˈkʊʁt͡sˌfʁɪstɪç/|/ˈkʊʁt͡sˌfʁɪstɪç/|

A contraction such as im{4} is one word with one number: never split it into its parts. Braces appear only inside the units, never in the translated text. Write nothing else.`;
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

/**
 * Raised when a change makes earlier translations worth redoing. 2: source words are copied into each unit,
 * so word numbers can be checked, and the target language is named in each request.
 */
export const FORMAT = 2;

/**
 * One chunk's request. The target language is named here too: told only in the system prompt, Haiku followed
 * the English example and translated into English.
 */
export const userMessage = (indexes: number[], tokens: Map<number, WordToken[]>, known: string) =>
  `Translate into ${languageName(known)}.\n\n` + indexes.map((i) => `@P${i}\n${numbered(tokens.get(i)!)}`).join('\n\n');

const running = new Set<string>();

/**
 * The translations to keep when the publisher has changed an article's text: each paragraph whose kind and text
 * are unchanged keeps its translation in every known language, wherever it now stands, and the rest are
 * translated again. A translation with a paragraph left to translate is no longer done.
 */
export function carryOver(stored: Article, paragraphs: Paragraph[]): Article['analyses'] {
  const unused = new Map<string, number[]>();
  stored.paragraphs.forEach((p, i) => {
    const key = `${p.kind}|${p.text}`;
    unused.set(key, [...(unused.get(key) ?? []), i]);
  });
  const from = paragraphs.map((p) => unused.get(`${p.kind}|${p.text}`)?.shift());
  return Object.fromEntries(
    Object.entries(stored.analyses).map(([known, a]) => {
      const paras = from.map((i) => (i === undefined ? null : (a.paras[i] ?? null)));
      const finished = paragraphs.every((p, i) => !needsTranslation(p) || (paras[i] && !paras[i]!.partial));
      return [known, { ...a, paras, status: a.status === 'done' && !finished ? 'pending' : a.status }];
    }),
  );
}

/** How often a streaming answer is saved, so the page shows the translation as it arrives. */
const SAVE_EVERY_MS = 250;

/** Translates whatever is missing of an article into `known`. Safe to call repeatedly. */
export async function analyzeArticle(articleId: string, known: string, concurrency = 4): Promise<void> {
  const runKey = `${articleId}|${known}`;
  if (running.has(runKey)) return;
  running.add(runKey);
  let changedDuringRun = false;
  try {
    const article = await db.articles.get(articleId);
    if (!article) return;
    const outdated = article.analyses[known] !== undefined && article.analyses[known].format !== FORMAT;
    const existing = outdated ? [] : (article.analyses[known]?.paras ?? []);
    const missing = article.paragraphs.map((_, i) => i).filter((i) => needsTranslation(article.paragraphs[i]) && (!existing[i] || existing[i]?.partial));
    if (!missing.length) return;
    await setAnalysis(articleId, known, (a) => ({
      status: 'pending',
      startedAt: Date.now(),
      format: FORMAT,
      paras: outdated ? [] : a.paras,
    }));

    const tokens = new Map(article.paragraphs.map((p, i) => [i, tokenize(p.text, article.lang)]));
    const queue = chunk(missing.map((i) => article.paragraphs[i])).map((c) => c.map((j) => missing[j]));
    const system = systemPrompt(article.lang, known);
    const errors: string[] = [];

    // A paragraph the publisher has changed since this run began is not saved: it stands elsewhere now, or no
    // longer exists, and the next run translates the new text.
    const save = (parsed: Map<number, ParaAnalysis>, indexes: number[]) =>
      setAnalysis(articleId, known, (a, latest) => {
        const paras = [...a.paras];
        for (const i of indexes) {
          const para = parsed.get(i);
          if (latest.paragraphs[i]?.text !== article.paragraphs[i].text) continue;
          if (para && !(paras[i] && !paras[i]!.partial)) paras[i] = para;
        }
        return { ...a, paras };
      });

    const worker = async () => {
      for (let indexes = queue.shift(); indexes; indexes = queue.shift()) {
        const chunkTokens = new Map(indexes.map((i) => [i, tokens.get(i)!]));
        const user = userMessage(indexes, tokens, known);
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
            if (para) await ingestParagraph(article, para, known, outdated);
          }
        } catch (e) {
          await saving.catch(() => undefined);
          errors.push(e instanceof Error ? e.message : String(e));
        }
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));

    const latest = await db.articles.get(articleId);
    if (latest && JSON.stringify(latest.paragraphs) !== JSON.stringify(article.paragraphs)) changedDuringRun = true;
    const after = latest?.analyses[known];
    const finished = latest && after && latest.paragraphs.every((p, i) => !needsTranslation(p) || (after.paras[i] && !after.paras[i]!.partial));
    await setAnalysis(articleId, known, (a) =>
      finished
        ? { ...a, status: 'done', error: undefined }
        : { ...a, status: 'error', error: errors[0] ?? t('error.someParagraphs') },
    );
  } finally {
    running.delete(runKey);
  }
  if (changedDuringRun) await analyzeArticle(articleId, known, concurrency);
}

async function setAnalysis(
  articleId: string,
  known: string,
  update: (a: Article['analyses'][string], article: Article) => Article['analyses'][string],
) {
  await db.transaction('rw', db.articles, async () => {
    const article = await db.articles.get(articleId);
    if (!article) return;
    const current = article.analyses[known] ?? { status: 'pending' as const, paras: [] };
    await db.articles.update(articleId, { analyses: { ...article.analyses, [known]: update(current, article) } });
  });
}
