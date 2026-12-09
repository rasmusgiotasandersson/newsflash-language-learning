/**
 * Fills in missing IPA spellings in the glossary: of lemmas, and of the forms they were met in. Words met
 * before translations carried them, or lines where the model left them out, have none. Forms from articles
 * read before forms were recorded are first collected from the stored translations. One short call covers
 * up to BATCH spellings, and each is asked for at most once a session, so one the model can't give isn't
 * asked for again and again.
 */
import { db, type Item } from './db';
import { addForm, itemKey } from './glossary';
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

export async function fillPronunciations(lang: string): Promise<void> {
  if (running.has(lang)) return;
  running.add(lang);
  try {
    if (!collected.has(lang)) {
      collected.add(lang);
      await collectForms(lang);
    }
    for (;;) {
      const batch: { key: string; text: string }[] = [];
      await db.items
        .where('lang')
        .equals(lang)
        .until(() => batch.length >= BATCH)
        .each((i) => {
          if (i.pos === 'num') return;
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
