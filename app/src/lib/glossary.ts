/**
 * The glossary: every word and expression the reader looks up while reading (a click, a tap, or a hover that
 * stays) becomes an item, one glossary per language being learned. Words only met in an article are not
 * added. Names and numbers are kept but left out of practice. Each form a word is looked up in (a tense, a
 * case, a plural) is listed under the word and gets a practice card of its own, which waits until the word
 * itself has been practised.
 */
import { db, MAX_CONTEXTS, type Article, type Context, type Form, type Item, type ItemStatus } from './db';
import { contextOf, formOf, renderingOf, type ParaAnalysis } from './markup';

export const itemKey = (lang: string, lemma: string) => `${lang}|${lemma.trim().toLowerCase()}`;

/** The key of the practice card for form `text` of the item `baseKey`. */
export const formKey = (baseKey: string, text: string) => `${baseKey}|${text.trim().toLowerCase()}`;

const IGNORED_POS = new Set(['name', 'num']);

const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** Definite articles a noun's lemma starts with, in languages with grammatical gender. */
const ARTICLE = /^(der|die|das|le|la|les|l['’])\s*/i;

/** Whether `text` is the lemma itself: a noun met without the article its lemma carries is not another form. */
export const isLemma = (text: string, lemma: string) => same(text, lemma) || same(text, lemma.replace(ARTICLE, ''));

/** The form `text` of an item, if it has been met in it. */
export const findForm = (item: Item | undefined, text: string): Form | undefined => item?.forms?.find((f) => same(f.text, text));

/**
 * Records that an item was met in form `text`, with its pronunciation and its grammar in known language
 * `known`, where given. The lemma itself is not a form. Returns whether anything changed.
 */
export function addForm(item: Item, text: string, ipa?: string, grammar?: { known: string; text: string; redo?: boolean }): boolean {
  if (!text || isLemma(text, item.lemma)) return false;
  let form = findForm(item, text);
  let changed = false;
  if (!form) {
    form = { text };
    item.forms = [...(item.forms ?? []), form];
    changed = true;
  }
  if (ipa && !form.ipa) changed = !!(form.ipa = ipa);
  if (grammar?.text && (!form.grammar?.[grammar.known] || grammar.redo)) {
    form.grammar = { ...form.grammar, [grammar.known]: grammar.text };
    changed = true;
  }
  return changed;
}

/** Whether an item is a word whose forms are practised: not a form's card, a name or a number. */
const practised = (i: Item) => !i.of && i.status !== 'ignored' && !IGNORED_POS.has(i.pos);

/** Whether an item's forms may enter practice: once the word itself has been practised or is known. */
export const opensForms = (base: Item | undefined) => !!base && (!!base.card || base.status === 'known');

/**
 * The practice card of form `text` of `base`, created if there is none, with `context` added when it is
 * from an article the card has no sentence from yet.
 */
async function formCard(base: Item, text: string, now: number, context?: Context): Promise<Item | null> {
  if (!text || isLemma(text, base.lemma)) return null;
  const key = formKey(base.key, text);
  const card: Item = (await db.items.get(key)) ?? {
    key,
    of: base.key,
    lang: base.lang,
    lemma: text,
    pos: base.pos,
    zipf: base.zipf,
    meanings: {},
    contexts: [],
    encounters: 0,
    lookups: 0,
    firstSeen: now,
    lastSeen: now,
    status: base.status === 'ignored' ? 'ignored' : initialStatus(base.pos),
  };
  if (context && !card.contexts.some((c) => c.articleId === context.articleId)) {
    card.encounters += 1;
    card.contexts = [context, ...card.contexts].slice(0, MAX_CONTEXTS);
    card.lastSeen = now;
  }
  return card;
}

const prepared = new Set<string>();

/**
 * Cleans up forms recorded before a bare noun counted as its lemma: they are dropped, with any card they
 * got. Runs once a session per language.
 */
export async function ensureFormCards(lang: string, force = false) {
  if (prepared.has(lang) && !force) return;
  prepared.add(lang);
  await db.transaction('rw', db.items, async () => {
    const items = await db.items.where('lang').equals(lang).toArray();
    for (const base of items) {
      if (base.of || !base.forms?.some((f) => isLemma(f.text, base.lemma))) continue;
      const extra = base.forms.filter((f) => isLemma(f.text, base.lemma));
      base.forms = base.forms.filter((f) => !isLemma(f.text, base.lemma));
      await db.items.put(base);
      await db.items.bulkDelete(extra.map((f) => formKey(base.key, f.text)));
    }
  });
}

/** The status an item starts with when the reader looks it up: names and numbers are left out of practice. */
export function initialStatus(pos: string): ItemStatus {
  return IGNORED_POS.has(pos) ? 'ignored' : 'new';
}

/**
 * The glossary item for unit `id` of a translated paragraph, with the unit's meaning, forms and sentence
 * added: a new item when `prev` is none and `create` is set, otherwise null. `redo` marks a new translation
 * of an article translated before: its meanings replace the earlier ones instead of only filling gaps.
 * Also returns the unit's form, for its practice card.
 */
export function unitItem(
  prev: Item | undefined,
  article: Article,
  para: ParaAnalysis,
  id: number,
  known: string,
  opts: { redo?: boolean; create?: boolean; now?: number },
): { item: Item; form: string; context: Context } | null {
  const g = para.gloss[id];
  if (!g?.lemma || (!prev && !opts.create)) return null;
  const now = opts.now ?? Date.now();
  const redo = !!opts.redo;
  const key = itemKey(article.lang, g.lemma);
  const ctx = contextOf(para.src, id);
  const rendering = renderingOf(para.tgt, id);
  const item: Item = prev ?? {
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
    status: initialStatus(g.pos),
  };
  if (!item.meanings[known] || redo) item.meanings[known] = g.meaning;
  if (g.ipa && (!item.ipa || redo)) item.ipa = g.ipa;
  const form = formOf(para.src, id);
  addForm(item, form, g.formIpa, g.grammar ? { known, text: g.grammar, redo } : undefined);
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
  return { item, form, context: { articleId: article.id, sentence: ctx.sentence, start: ctx.start, end: ctx.end, rendering: { [known]: rendering }, at: now } };
}

/**
 * Brings the items already in the glossary up to date with a newly translated paragraph: meanings in the
 * known language, pronunciations and sentences. Words the reader has not looked up are not added.
 */
export async function ingestParagraph(article: Article, para: ParaAnalysis, known: string, redo = false) {
  await db.transaction('rw', db.items, async () => {
    for (const idText of Object.keys(para.gloss)) {
      const id = Number(idText);
      const g = para.gloss[id];
      if (!g?.lemma) continue;
      const prev = await db.items.get(itemKey(article.lang, g.lemma));
      const made = unitItem(prev, article, para, id, known, { redo });
      if (made) await db.items.put(made.item);
    }
  });
}

/**
 * The reader looked up units `ids` of a paragraph: each goes into the glossary, with the form it stood in
 * and its sentence, and its form gets a practice card. Looking up again raises its priority in practice.
 */
export async function lookUp(article: Article, para: ParaAnalysis, ids: number[], known: string) {
  const now = Date.now();
  await db.transaction('rw', db.items, async () => {
    const seen = new Set<string>();
    for (const id of ids) {
      const lemma = para.gloss[id]?.lemma;
      if (!lemma || seen.has(lemma)) continue;
      seen.add(lemma);
      const made = unitItem(await db.items.get(itemKey(article.lang, lemma)), article, para, id, known, { create: true, now });
      if (!made) continue;
      made.item.lookups += 1;
      await db.items.put(made.item);
      if (practised(made.item)) {
        const card = await formCard(made.item, made.form, now, made.context);
        if (card) await db.items.put(card);
      }
    }
  });
}

export async function setStatus(key: string, status: ItemStatus) {
  await db.items.update(key, { status });
}

