/**
 * The glossary: every word and expression of every article read becomes an item, one glossary per
 * language being learned. Names and numbers are kept but left out of practice. Each form a word is met in
 * (a tense, a case, a plural) is listed under the word and gets a practice card of its own, which waits
 * until the word itself has been practised.
 */
import { db, getSettings, MAX_CONTEXTS, type Article, type Context, type Form, type Item, type ItemStatus } from './db';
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
async function formCard(base: Item, text: string, threshold: number | undefined, now: number, context?: Context): Promise<Item | null> {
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
    status: base.status === 'ignored' ? 'ignored' : initialStatus(base.pos, base.zipf, threshold),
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
 * Gives every form already in the glossary its practice card, with the sentences of its word it was met in.
 * Forms recorded before forms had cards have none. Runs once a session per language.
 */
export async function ensureFormCards(lang: string, force = false) {
  if (prepared.has(lang) && !force) return;
  prepared.add(lang);
  const threshold = (await getSettings()).placement[lang]?.threshold;
  const now = Date.now();
  await db.transaction('rw', db.items, async () => {
    const items = await db.items.where('lang').equals(lang).toArray();
    // Forms recorded before a bare noun counted as its lemma are dropped, with any card they got.
    for (const base of items) {
      if (base.of || !base.forms?.some((f) => isLemma(f.text, base.lemma))) continue;
      const extra = base.forms.filter((f) => isLemma(f.text, base.lemma));
      base.forms = base.forms.filter((f) => !isLemma(f.text, base.lemma));
      await db.items.put(base);
      await db.items.bulkDelete(extra.map((f) => formKey(base.key, f.text)));
    }
    const have = new Set(items.map((i) => i.key));
    for (const base of items) {
      if (!practised(base)) continue;
      for (const f of base.forms ?? []) {
        if (have.has(formKey(base.key, f.text))) continue;
        const card = await formCard(base, f.text, threshold, now);
        if (!card) continue;
        const parts = f.text.split(' … ').map((p) => p.toLocaleLowerCase());
        card.contexts = base.contexts.filter((c) => {
          const marked = c.sentence.slice(c.start, c.end);
          return same(marked, f.text) || parts.every((p) => c.sentence.toLocaleLowerCase().includes(p));
        });
        card.encounters = Math.max(1, card.contexts.length);
        card.firstSeen = card.lastSeen = Math.max(0, ...card.contexts.map((c) => c.at)) || base.lastSeen;
        await db.items.put(card);
      }
    }
  });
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
      await db.items.put(item);
      if (practised(item)) {
        const card = await formCard(item, form, threshold, now, {
          articleId: article.id,
          sentence: ctx.sentence,
          start: ctx.start,
          end: ctx.end,
          rendering: { [known]: rendering },
          at: now,
        });
        if (card) await db.items.put(card);
      }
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
