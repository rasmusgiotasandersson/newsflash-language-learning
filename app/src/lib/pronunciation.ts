/**
 * Fills in what older glossary entries lack: which form of its word each form is (its grammar), and IPA
 * spellings of lemmas and of the forms they were met in. Words met
 * before translations carried them, or lines where the model left them out, have none. Forms from articles
 * read before forms were recorded are first collected from the stored translations. One short call covers
 * up to BATCH spellings, and each is asked for at most once a session, so one the model can't give isn't
 * asked for again and again.
 */
import { db, type Item } from './db';
import { addForm, ensureFormCards, formKey, itemKey } from './glossary';
import { languageName } from './languages';
import { formOf } from './markup';
import { complete } from './model';

const BATCH = 150;
const asked = new Set<string>();
const running = new Set<string>();
const collected = new Set<string>();

export function parsePronunciations(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(.+?)\s*\|\s*([/[].+[/\]])\s*$/);
    if (m) out.set(m[1].toLocaleLowerCase(), m[2]);
  }
  return out;
}

/** Records the forms met in articles translated before forms were kept. */
async function collectForms(lang: string) {
  const articles = await db.articles.where('lang').equals(lang).toArray();
  const forms = new Map<string, Set<string>>();
  for (const a of articles)
    for (const analysis of Object.values(a.analyses))
      for (const para of analysis.paras) {
        if (!para || para.partial) continue;
        for (const [id, g] of Object.entries(para.gloss)) {
          const key = itemKey(lang, g.lemma);
          if (!forms.has(key)) forms.set(key, new Set());
          forms.get(key)!.add(formOf(para.src, Number(id)));
        }
      }
  await db.transaction('rw', db.items, async () => {
    for (const [key, texts] of forms) {
      const item = await db.items.get(key);
      if (!item) continue;
      let changed = false;
      for (const t of texts) changed = addForm(item, t) || changed;
      if (changed) await db.items.put(item);
    }
  });
}

/** The spellings an item lacks: its lemma's and its forms'. */
const missingOf = (i: Item) => [...(i.ipa ? [] : [i.lemma]), ...(i.forms ?? []).filter((f) => !f.ipa).map((f) => f.text)];

/** Reads "44|vierundvierzig|/ˈfiːɐ̯ʊntˈfiːɐ̯t͡sɪç/" lines: a number, how it is read, and its pronunciation. */
export function parseNumbers(text: string): Map<string, { spoken: string; ipa?: string }> {
  const out = new Map<string, { spoken: string; ipa?: string }>();
  for (const line of text.split('\n')) {
    const [num, spoken, ipa] = line.split('|').map((s) => s.trim());
    if (num && spoken && /\d/.test(num)) out.set(num, { spoken, ...(ipa && /^[/[]/.test(ipa) ? { ipa } : {}) });
  }
  return out;
}

/** Numbers met before numbers were written out get how they are read, from the sentence they were met in. */
async function fillNumbers(lang: string) {
  const numbers = await db.items
    .where('lang')
    .equals(lang)
    .filter((i) => i.pos === 'num' && /\d/.test(i.lemma) && !i.spoken && !asked.has(i.key))
    .toArray();
  for (let k = 0; k < numbers.length; k += BATCH) {
    const batch = numbers.slice(k, k + BATCH);
    for (const i of batch) asked.add(i.key);
    const text = await complete({
      system: `Each line of input is a number from a ${languageName(lang)} text, a vertical bar, and the sentence it stood in. For each, write one line: the number exactly as given, a vertical bar, the number written out in ${languageName(lang)} words as it is read aloud in that sentence (an ordinal, a year or an inflected form where the sentence needs one), a vertical bar, and that reading in IPA between slashes:
<number>|<words>|/<IPA>/
Write nothing else.`,
      user: batch.map((i) => `${i.lemma}|${i.contexts[0]?.sentence ?? ''}`).join('\n'),
      maxTokens: 8000,
    });
    const found = parseNumbers(text);
    await db.transaction('rw', db.items, async () => {
      for (const i of batch) {
        const n = found.get(i.lemma);
        // The pronunciation follows the reading: an earlier one may be of the bare number, sechzehn for sechzehnten.
        if (n) await db.items.update(i.key, { spoken: n.spoken, ...(n.ipa ? { ipa: n.ipa } : {}) });
      }
    });
  }
}

/** Reads "hat … entschlossen|perfect, 3rd person singular" lines. */
export function parseGrammar(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split('\n')) {
    const at = line.lastIndexOf('|');
    if (at > 0 && line.slice(at + 1).trim()) out.set(line.slice(0, at).trim().toLocaleLowerCase(), line.slice(at + 1).trim());
  }
  return out;
}

/** Forms recorded before translations named their grammar get it, from the sentence they were met in. */
async function fillGrammar(lang: string, known: string) {
  for (;;) {
    const batch: { base: Item; text: string; sentence: string }[] = [];
    const items = await db.items.where('lang').equals(lang).toArray();
    const cards = new Map(items.filter((i) => i.of).map((i) => [i.key, i]));
    for (const base of items) {
      if (base.of || base.status === 'ignored') continue;
      for (const f of base.forms ?? []) {
        const id = `grammar|${known}|${base.key}|${f.text.toLocaleLowerCase()}`;
        if (f.grammar?.[known] || asked.has(id) || batch.length >= BATCH) continue;
        asked.add(id);
        const card = cards.get(formKey(base.key, f.text));
        batch.push({ base, text: f.text, sentence: card?.contexts[0]?.sentence ?? '' });
      }
    }
    if (!batch.length) return;
    const text = await complete({
      system: `Each line of input is a word or expression as it stood in a ${languageName(lang)} text, its dictionary form, and the sentence it stood in, separated by vertical bars. For each, write one line: the words exactly as given, a vertical bar, and which form of the dictionary form they are, named in ${languageName(known)} as a grammar book does: tense and person for a verb, case and number for a noun or article, degree for an adjective. Where the input has "…", other words stood between its parts.
<words>|<form>
Write nothing else.`,
      user: batch.map((b) => `${b.text}|${b.base.lemma}|${b.sentence}`).join('\n'),
      maxTokens: 8000,
    });
    const found = parseGrammar(text);
    await db.transaction('rw', db.items, async () => {
      for (const key of new Set(batch.map((b) => b.base.key))) {
        const item = await db.items.get(key);
        if (!item) continue;
        let changed = false;
        for (const b of batch.filter((x) => x.base.key === key)) {
          const g = found.get(b.text.toLocaleLowerCase());
          if (g) changed = addForm(item, b.text, undefined, { known, text: g }) || changed;
        }
        if (changed) await db.items.put(item);
      }
    });
  }
}

export async function fillPronunciations(lang: string, known: string): Promise<void> {
  if (running.has(lang)) return;
  running.add(lang);
  try {
    if (!collected.has(lang)) {
      collected.add(lang);
      await collectForms(lang);
      await ensureFormCards(lang, true);
    }
    await fillGrammar(lang, known);
    await fillNumbers(lang);
    for (;;) {
      const batch: { key: string; text: string }[] = [];
      await db.items
        .where('lang')
        .equals(lang)
        .until(() => batch.length >= BATCH)
        .each((i) => {
          // A form's card keeps its pronunciation on its word's item.
          if (i.of || (i.pos === 'num' && /\d/.test(i.lemma))) return;
          for (const text of missingOf(i)) {
            const id = `${i.key}|${text.toLocaleLowerCase()}`;
            if (!asked.has(id) && batch.length < BATCH) {
              asked.add(id);
              batch.push({ key: i.key, text });
            }
          }
        });
      if (!batch.length) return;
      const text = await complete({
        system: `You give the standard pronunciation of ${languageName(lang)} words and expressions in IPA, as a dictionary does. For each line of input, write one line: the input exactly as given, a vertical bar, and its IPA between slashes:
<input>|/<IPA>/
Where the input has "…", other words stood between its parts: pronounce only the parts given. Write nothing else.`,
        user: [...new Set(batch.map((b) => b.text))].join('\n'),
        maxTokens: 8000,
      });
      const found = parsePronunciations(text);
      await db.transaction('rw', db.items, async () => {
        for (const key of new Set(batch.map((b) => b.key))) {
          const item = await db.items.get(key);
          if (!item) continue;
          const lemma = found.get(item.lemma.toLocaleLowerCase());
          if (lemma && !item.ipa) item.ipa = lemma;
          for (const f of item.forms ?? []) f.ipa ??= found.get(f.text.toLocaleLowerCase());
          await db.items.put(item);
        }
      });
    }
  } catch (e) {
    console.warn('Could not fill in pronunciations:', e);
  } finally {
    running.delete(lang);
  }
}
