/**
 * Translation and matching: the app numbers every word, and the model translates each paragraph, marking
 * which source words each part of the translation renders, with a glossary line for every word and expression
 * (see markup.ts). Paragraphs go in small chunks, several at once, and each answer is saved as it streams in.
 */
import { t } from '../i18n';
import { db, needsTranslation, type Article } from './db';
import { ingestParagraph } from './glossary';
import { languageName } from './languages';
import { numbered, parseResponse, tokenize, type ParaAnalysis, type WordToken } from './markup';
import { complete } from './model';

/**
 * The prompt's worked example, translated into each language the reader can know. With an English example
 * only, Haiku often translated into English whatever language was asked for.
 */
const EXAMPLES: Record<string, { t: string; the: string; cdu: string; decide: string; short: string }> = {
  en: { t: '[The|Die{1}] [CDU|CDU{2}] [has decided|hat{3} sich{4} entschlossen{6}] [at short notice|kurzfristig{5}].', the: 'the', cdu: 'CDU (Christian Democratic Union, a German party)', decide: 'to decide', short: 'at short notice' },
  sv: { t: '[CDU|Die{1} CDU{2}] [har bestämt sig|hat{3} sich{4} entschlossen{6}] [med kort varsel|kurzfristig{5}].', the: 'den, det (bestämd artikel)', cdu: 'CDU (Kristdemokratiska unionen, ett tyskt parti)', decide: 'bestämma sig', short: 'med kort varsel' },
  da: { t: '[CDU|Die{1} CDU{2}] [har besluttet sig|hat{3} sich{4} entschlossen{6}] [med kort varsel|kurzfristig{5}].', the: 'den, det (bestemt artikel)', cdu: 'CDU (Kristeligt Demokratisk Union, et tysk parti)', decide: 'beslutte sig', short: 'med kort varsel' },
  nb: { t: '[CDU|Die{1} CDU{2}] [har bestemt seg|hat{3} sich{4} entschlossen{6}] [på kort varsel|kurzfristig{5}].', the: 'den, det (bestemt artikkel)', cdu: 'CDU (Kristelig-demokratisk union, et tysk parti)', decide: 'bestemme seg', short: 'på kort varsel' },
  fi: { t: '[CDU|Die{1} CDU{2}] [on päättänyt|hat{3} sich{4} entschlossen{6}] [lyhyellä varoitusajalla|kurzfristig{5}].', the: 'määräinen artikkeli', cdu: 'CDU (Kristillisdemokraattinen unioni, saksalainen puolue)', decide: 'päättää', short: 'lyhyellä varoitusajalla' },
  de: { t: '[Die|Die{1}] [CDU|CDU{2}] [hat beschlossen|hat{3} sich{4} entschlossen{6}] [kurzfristig|kurzfristig{5}].', the: 'bestimmter Artikel', cdu: 'CDU (Christlich Demokratische Union, eine deutsche Partei)', decide: 'beschließen', short: 'auf die Schnelle' },
  fr: { t: '[La|Die{1}] [CDU|CDU{2}] [a décidé|hat{3} sich{4} entschlossen{6}] [au dernier moment|kurzfristig{5}].', the: 'la, le (article défini)', cdu: 'CDU (Union chrétienne-démocrate, un parti allemand)', decide: 'se décider', short: 'au dernier moment' },
  nl: { t: '[De|Die{1}] [CDU|CDU{2}] [heeft besloten|hat{3} sich{4} entschlossen{6}] [op korte termijn|kurzfristig{5}].', the: 'de, het (bepaald lidwoord)', cdu: 'CDU (Christen-Democratische Unie, een Duitse partij)', decide: 'besluiten', short: 'op korte termijn' },
  es: { t: '[La|Die{1}] [CDU|CDU{2}] [ha decidido|hat{3} sich{4} entschlossen{6}] [con poca antelación|kurzfristig{5}].', the: 'la, el (artículo definido)', cdu: 'CDU (Unión Demócrata Cristiana, un partido alemán)', decide: 'decidirse', short: 'con poca antelación' },
  it: { t: '[La|Die{1}] [CDU|CDU{2}] [ha deciso|hat{3} sich{4} entschlossen{6}] [all’ultimo momento|kurzfristig{5}].', the: 'la, il (articolo determinativo)', cdu: 'CDU (Unione Cristiano-Democratica, un partito tedesco)', decide: 'decidere', short: 'all’ultimo momento' },
  pt: { t: '[A|Die{1}] [CDU|CDU{2}] [decidiu|hat{3} sich{4} entschlossen{6}] [em cima da hora|kurzfristig{5}].', the: 'a, o (artigo definido)', cdu: 'CDU (União Democrata-Cristã, um partido alemão)', decide: 'decidir-se', short: 'em cima da hora' },
  pl: { t: '[CDU|Die{1} CDU{2}] [zdecydowała się|hat{3} sich{4} entschlossen{6}] [w ostatniej chwili|kurzfristig{5}].', the: 'rodzajnik określony', cdu: 'CDU (Unia Chrześcijańsko-Demokratyczna, niemiecka partia)', decide: 'zdecydować się', short: 'w ostatniej chwili' },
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
words|lemma|part of speech|meaning|frequency|lemma pronunciation|pronunciation in the text
- words: the unit's words copied exactly as they appear in the input, each with its number, such as Landtag{2} or tritt{4} an{8}.
- A unit is one word, or several words that together mean something their parts don't: an idiom, a fixed expression, a phrasal or reflexive verb, a separable verb, a compound tense, a name of several words. Its words may be apart in the sentence, as in tritt{4} ... an{8}.
- lemma: the dictionary form in ${S}. Verbs in the infinitive (separable verbs joined), nouns in the singular with their definite article if ${S} has grammatical gender, expressions in their canonical form. For a number written in digits, the lemma is the number written out in ${S} words as it is read aloud here, in the form the sentence needs (an ordinal, a year, an inflected form).
- part of speech: noun, verb, adj, adv, prep, conj, pron, det, num, expr, or name (people, places, organisations).
- meaning: a short ${T} gloss of the meaning in this context, dictionary style.
- frequency: your estimate of how common the lemma is in general ${S}, on the Zipf scale from 1 (very rare) to 7 (the most common words), with one decimal.
- lemma pronunciation: the lemma's standard pronunciation in IPA, between slashes, as a dictionary gives it.
- pronunciation in the text: the unit's words as they stand in the text, in IPA between slashes, in the order they appear.

Write the translation and every meaning in ${T}.

Example. Input:
@P0
Die{1} CDU{2} hat{3} sich{4} kurzfristig{5} entschlossen{6}.

Output:
@P0
T: ${e.t}
G:
Die{1}|die|det|${e.the}|6.9|/diː/|/diː/
CDU{2}|CDU|name|${e.cdu}|3.8|/tseːdeːˈʔuː/|/tseːdeːˈʔuː/
hat{3} sich{4} entschlossen{6}|sich entschließen|verb|${e.decide}|4.3|/zɪç ɛntˈʃliːsn̩/|/hat zɪç ɛntˈʃlɔsn̩/
kurzfristig{5}|kurzfristig|adv|${e.short}|3.5|/ˈkʊʁt͡sˌfʁɪstɪç/|/ˈkʊʁt͡sˌfʁɪstɪç/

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

    const after = (await db.articles.get(articleId))?.analyses[known];
    const finished = after && article.paragraphs.every((p, i) => !needsTranslation(p) || (after.paras[i] && !after.paras[i]!.partial));
    await setAnalysis(articleId, known, (a) =>
      finished
        ? { ...a, status: 'done', error: undefined }
        : { ...a, status: 'error', error: errors[0] ?? t('error.someParagraphs') },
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
