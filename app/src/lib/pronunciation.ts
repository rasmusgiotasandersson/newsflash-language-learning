/**
 * Fills in the IPA spelling of glossary items that have none: words met before translations carried it, or
 * lines where the model left it out. One short call covers up to BATCH lemmas, and each lemma is asked for
 * at most once a session, so a word the model can't spell isn't asked for again and again.
 */
import { db } from './db';
import { languageName } from './languages';
import { complete } from './model';

const BATCH = 150;
const asked = new Set<string>();
const running = new Set<string>();

export function parsePronunciations(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(.+?)\s*\|\s*([/[].+[/\]])\s*$/);
    if (m) out.set(m[1].toLowerCase(), m[2]);
  }
  return out;
}

export async function fillPronunciations(lang: string): Promise<void> {
  if (running.has(lang)) return;
  running.add(lang);
  try {
    for (;;) {
      const missing = await db.items
        .where('lang')
        .equals(lang)
        .filter((i) => !i.ipa && i.pos !== 'num' && !asked.has(i.key))
        .limit(BATCH)
        .toArray();
      if (!missing.length) return;
      for (const i of missing) asked.add(i.key);
      const L = languageName(lang);
      const text = await complete({
        system: `You give the standard pronunciation of ${L} words and expressions in IPA, as a dictionary does. For each line of input, write one line: the input exactly as given, a vertical bar, and its IPA between slashes:
<input>|/<IPA>/
Write nothing else.`,
        user: missing.map((i) => i.lemma).join('\n'),
        maxTokens: 8000,
      });
      const found = parsePronunciations(text);
      await db.transaction('rw', db.items, async () => {
        for (const i of missing) {
          const ipa = found.get(i.lemma.toLowerCase());
          if (ipa) await db.items.update(i.key, { ipa });
        }
      });
    }
  } catch (e) {
    console.warn('Could not fill in pronunciations:', e);
  } finally {
    running.delete(lang);
  }
}
