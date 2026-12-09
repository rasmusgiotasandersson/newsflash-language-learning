/**
 * The glossary: every word and expression of every article read becomes an item, one glossary per
 * language being learned. Names and numbers are kept but left out of practice.
 */
import { db, getSettings, MAX_CONTEXTS, MAX_FORMS, type Article, type Form, type Item, type ItemStatus } from './db';
import { contextOf, formOf, renderingOf, type ParaAnalysis } from './markup';

export const itemKey = (lang: string, lemma: string) => `${lang}|${lemma.trim().toLowerCase()}`;

const IGNORED_POS = new Set(['name', 'num']);

const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** The form `text` of an item, if it has been met in it. */
export const findForm = (item: Item | undefined, text: string): Form | undefined => item?.forms?.find((f) => same(f.text, text));

/**
 * Records that an item was met in form `text`, with its pronunciation if known. The lemma itself is not a
 * form. Returns whether anything changed.
 */
export function addForm(item: Item, text: string, ipa?: string): boolean {
  if (!text || same(text, item.lemma)) return false;
  const known = findForm(item, text);
  if (known) {
    if (ipa && !known.ipa) return !!(known.ipa = ipa);
    return false;
  }
  item.forms = [...(item.forms ?? []), { text, ...(ipa ? { ipa } : {}) }].slice(-MAX_FORMS);
  return true;
}

/** The status a newly met item starts with, given the reader's placement threshold. */
export function initialStatus(pos: string, zipf: number, threshold: number | undefined): ItemStatus {
  if (IGNORED_POS.has(pos)) return 'ignored';
  if (threshold !== undefined && zipf >= threshold) return 'known';
  return 'new';
}

/**
 * Adds a translated paragraph's words and expressions to the glossary. `redo` marks a new translation of an
 * article translated before: its meanings replace the earlier ones instead of only filling gaps.
 */
export async function ingestParagraph(article: Article, para: ParaAnalysis, known: string, redo = false) {
  const settings = await getSettings();
  const threshold = settings.placement[article.lang]?.threshold;
  const now = Date.now();
  await db.transaction('rw', db.items, async () => {
    for (const [idText, g] of Object.entries(para.gloss)) {
      const id = Number(idText);
      if (!g.lemma) continue;
      const key = itemKey(article.lang, g.lemma);
      const ctx = contextOf(para.src, id);
      const rendering = renderingOf(para.tgt, id);
      const item: Item = (await db.items.get(key)) ?? {
        key,
        lang: article.lang,
        lemma: g.lemma,
        pos: g.pos,
        zipf: g.zipf,
        meanings: {},
        contexts: [],
        encounters: 0,
        lookups: 0,
        firstSeen: now,
        lastSeen: now,
        status: initialStatus(g.pos, g.zipf, threshold),
      };
      if (!item.meanings[known] || redo) item.meanings[known] = g.meaning;
      if (g.ipa && (!item.ipa || redo)) item.ipa = g.ipa;
      addForm(item, formOf(para.src, id), g.formIpa);
      const sameArticle = item.contexts.find((c) => c.articleId === article.id);
      if (sameArticle) {
        if ((!sameArticle.rendering[known] || redo) && rendering) sameArticle.rendering[known] = rendering;
        if (redo) Object.assign(sameArticle, { sentence: ctx.sentence, start: ctx.start, end: ctx.end });
      } else {
        item.encounters += 1;
        item.contexts = [
          { articleId: article.id, sentence: ctx.sentence, start: ctx.start, end: ctx.end, rendering: { [known]: rendering }, at: now },
          ...item.contexts,
        ].slice(0, MAX_CONTEXTS);
      }
      item.lastSeen = now;
      await db.items.put(item);
    }
  });
}

/** Records that the reader tapped an item while reading, which raises its priority in practice. */
export async function recordLookup(key: string) {
  await db.items
    .where('key')
    .equals(key)
    .modify((i) => {
      i.lookups += 1;
    });
}

export async function setStatus(key: string, status: ItemStatus) {
  await db.items.update(key, { status });
}

/** Re-sorts items never practised into known or new after the placement threshold changes. */
export async function applyThreshold(lang: string, threshold: number) {
  await db.items
    .where('lang')
    .equals(lang)
    .modify((i) => {
      if (i.card || i.status === 'ignored' || i.status === 'learning') return;
      i.status = i.zipf >= threshold ? 'known' : 'new';
    });
}
