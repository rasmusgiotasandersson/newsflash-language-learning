/**
 * Level placement: a short adaptive vocabulary test. Words are drawn from bands of Zipf frequency. Each
 * answer moves the test: a known word moves it 0.25 towards rarer words, an unknown one 1.0 towards more
 * common ones. That weighted staircase settles where the reader knows about 80% of words (0.25 × 80% =
 * 1.0 × 20%). Words at or above the estimate start out as known.
 */
import { languageName } from './languages';
import { complete } from './model';

export interface PlacementWord {
  word: string;
  meaning: string;
  zipf: number;
}

export const BANDS = [7, 6.5, 6, 5.5, 5, 4.5, 4, 3.5, 3, 2.5, 2];
export const TRIALS = 24;
const STEP_KNOWN = 0.25;
const STEP_UNKNOWN = 1.0;

export async function generateWords(lang: string, known: string): Promise<PlacementWord[]> {
  const L = languageName(lang);
  const K = languageName(known);
  // These instructions are in English, which pulls weaker models into English meanings, so the meaning
  // language is named in the rules and again in the request.
  const notEnglish = known === 'en' ? '' : `, never in English`;
  const system = `You write word lists for a vocabulary placement test in ${L}, for a reader who knows ${K}. For each Zipf frequency band given, list 6 ${L} words whose Zipf frequency in general ${L} is close to that band. Use lemmas (dictionary forms), mix nouns, verbs, adjectives and adverbs, and avoid names, loanwords that are the same in ${K}, and words with several unrelated meanings. Write every meaning in ${K}${notEnglish}. Format:

# <band>
${L} word|its meaning in ${K}

Write nothing else.`;
  const user = `Meanings in ${K}. Bands: ${BANDS.join(', ')}`;
  const text = await complete({ system, user, maxTokens: 3000 });
  return parseWords(text);
}

export function parseWords(text: string): PlacementWord[] {
  const words: PlacementWord[] = [];
  let zipf = NaN;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const band = line.match(/^#\s*([\d.]+)/);
    if (band) {
      zipf = Number(band[1]);
    } else if (line.includes('|') && Number.isFinite(zipf)) {
      const [word, ...meaning] = line.split('|');
      if (word.trim()) words.push({ word: word.trim(), meaning: meaning.join('|').trim(), zipf });
    }
  }
  return words;
}

export class Staircase {
  level = 5.5;
  history: { word: PlacementWord; knew: boolean; level: number }[] = [];
  private used = new Set<string>();
  private words: PlacementWord[];

  constructor(words: PlacementWord[]) {
    this.words = words;
  }

  get done() {
    return this.history.length >= TRIALS || !this.next();
  }

  /** The unused word nearest the current level. */
  next(): PlacementWord | undefined {
    let best: PlacementWord | undefined;
    for (const w of this.words) {
      if (this.used.has(w.word)) continue;
      if (!best || Math.abs(w.zipf - this.level) < Math.abs(best.zipf - this.level)) best = w;
    }
    return best;
  }

  record(word: PlacementWord, knew: boolean) {
    this.used.add(word.word);
    this.history.push({ word, knew, level: this.level });
    this.level = Math.min(7.5, Math.max(1.5, this.level + (knew ? -STEP_KNOWN : STEP_UNKNOWN)));
  }

  /** The estimate: the average level over the second half of the test, once the staircase has settled. */
  estimate(): number {
    const tail = this.history.slice(Math.floor(this.history.length / 2)).map((h) => h.level);
    if (!tail.length) return this.level;
    return tail.reduce((a, b) => a + b, 0) / tail.length;
  }
}
