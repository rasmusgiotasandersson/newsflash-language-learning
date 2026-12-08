import { describe, expect, it } from 'vitest';
import { initialStatus } from './glossary';
import { contextOf, numbered, parseResponse, renderingOf, srcText, tokenize } from './markup';
import { parseWords, Staircase, TRIALS } from './placement';
import { newScore } from './scheduler';
import { chunk } from './translate';

const TEXT = 'Für die AfD tritt der Spitzenkandidat Ulrich Siegmund an. Die CDU hat sich kurzfristig entschlossen.';

// The shape of a model response to the translation prompt, for that paragraph sent as "Für{1} die{2} ...".
const RESPONSE = `@P3
T: [For the|1,2] [AfD|3], [the|5] [lead candidate|6] [Ulrich Siegmund|7,8] [is running|4,9]. [The|10] [CDU|11] [has decided|12,13,15] [at short notice|14].
G:
1|für|prep|for|6.4
2|die|det|the|6.9
3|AfD|name|AfD (Alternative for Germany, a political party)|3.5
4,9|antreten|verb|to stand, to run (as a candidate)|3.9
5|der|det|the|7.0
6|der Spitzenkandidat|noun|lead candidate, top candidate|2.6
7,8|Ulrich Siegmund|name|Ulrich Siegmund (AfD politician)|1.5
10|die|det|the|6.9
11|CDU|name|CDU (Christian Democratic Union)|3.8
12,13,15|sich entschließen|verb|to decide, to resolve (reflexive)|4.3
14|kurzfristig|adv|at short notice|3.5
`;

describe('tokenize', () => {
  it('numbers words and leaves punctuation unnumbered', () => {
    const t = tokenize(TEXT, 'de');
    expect(numbered(t).startsWith('Für{1} die{2} AfD{3} tritt{4}')).toBe(true);
    expect(numbered(t)).toContain('an{9}. Die{10}');
  });
});

describe('parseResponse', () => {
  const tokens = new Map([[3, tokenize(TEXT, 'de')]]);
  const para = parseResponse(RESPONSE, tokens).get(3)!;

  it('shows the original text, never a copy by the model', () => {
    expect(srcText(para.src)).toBe(TEXT);
  });

  it('links split units and multi-word target units', () => {
    expect(para.src.filter((s) => s.u === 4).map((s) => s.t)).toEqual(['tritt', 'an']);
    expect(para.tgt[0]).toEqual({ t: 'For the', u: [1, 2] });
    expect(renderingOf(para.tgt, 12)).toBe('has decided');
    expect(para.partial).toBeUndefined();
  });

  it('reads glossary lines, keyed by the first word of the unit', () => {
    expect(para.gloss[12]).toEqual({ lemma: 'sich entschließen', pos: 'verb', meaning: 'to decide, to resolve (reflexive)', zipf: 4.3 });
  });

  it('finds the sentence around a unit', () => {
    const c = contextOf(para.src, 12);
    expect(c.sentence).toBe('Die CDU hat sich kurzfristig entschlossen.');
    expect(c.sentence.slice(c.start, c.end)).toBe('hat sich kurzfristig entschlossen');
  });

  it('holds back an unfinished unit while streaming', () => {
    const cut = RESPONSE.slice(0, RESPONSE.indexOf('[is running') + 6);
    const partial = parseResponse(cut, tokens, false).get(3)!;
    expect(partial.partial).toBe(true);
    expect(partial.tgt.map((s) => s.t).join('')).toBe('For the AfD, the lead candidate Ulrich Siegmund ');
    expect(srcText(partial.src)).toBe(TEXT);
  });

  it('gives punctuation inside a unit to that unit, and drops wrapping quotes', () => {
    const t = new Map([[0, tokenize('In Sachsen-Anhalt', 'de')]]);
    const p = parseResponse('@P0\nT: "[In|1] [Saxony-Anhalt|2,3]"\nG:\n1|in|prep|in|7\n2,3|Sachsen-Anhalt|name|Saxony-Anhalt|3', t).get(0)!;
    expect(p.src.filter((s) => s.u === 2).map((s) => s.t)).toEqual(['Sachsen', '-', 'Anhalt']);
    expect(p.tgt.map((s) => s.t).join('')).toBe('In Saxony-Anhalt');
  });

  it('accepts numbers copied into the translation in the source style', () => {
    const p = parseResponse('@P3\nT: [For the{1} AfD{3}], the lead candidate{6} [is running|4,9].\nG:\n4,9|antreten|verb|to run|3.9', tokens).get(3)!;
    expect(p.tgt.map((s) => s.t).join('')).toBe('For the AfD, the lead candidate is running.');
    expect(p.tgt[0]).toEqual({ t: 'For the AfD', u: [1, 3] });
    expect(p.tgt.find((s) => s.t === 'candidate')?.u).toEqual([6]);
  });

  it('skips paragraphs without a translation', () => {
    expect(parseResponse('@P3\nG:\n1|für|prep|for|6.4', tokens).size).toBe(0);
  });
});

describe('chunk', () => {
  it('groups paragraphs by word count', () => {
    const p = (n: number) => ({ text: Array(n).fill('w').join(' ') });
    expect(chunk([p(100), p(50), p(30), p(200), p(10)], 160, 160)).toEqual([[0, 1], [2], [3], [4]]);
    // The first chunk is smaller, so the opening appears quickly.
    expect(chunk([p(10), p(40), p(30), p(50)], 160, 60)).toEqual([[0, 1], [2, 3]]);
  });
});

describe('initialStatus', () => {
  it('leaves names out and applies the threshold', () => {
    expect(initialStatus('name', 6, 5)).toBe('ignored');
    expect(initialStatus('det', 6.9, 5)).toBe('known');
    expect(initialStatus('noun', 4.1, 5)).toBe('new');
    expect(initialStatus('noun', 6.9, undefined)).toBe('new');
  });
});

describe('newScore', () => {
  it('prefers common words, then recent ones', () => {
    const now = Date.now();
    const base = { encounters: 1, lookups: 0, lastSeen: now };
    expect(newScore({ ...base, zipf: 6 }, now)).toBeGreaterThan(newScore({ ...base, zipf: 4 }, now));
    expect(newScore({ ...base, zipf: 4 }, now)).toBeGreaterThan(newScore({ ...base, zipf: 4, lastSeen: now - 30 * 86_400_000 }, now));
  });
});

describe('placement', () => {
  const words = parseWords(
    [7, 6.5, 6, 5.5, 5, 4.5, 4, 3.5, 3, 2.5, 2]
      .map((b) => `# ${b}\n` + Array.from({ length: 6 }, (_, i) => `w${b}-${i}|m`).join('\n'))
      .join('\n'),
  );

  it('parses bands', () => {
    expect(words).toHaveLength(66);
    expect(words[0]).toEqual({ word: 'w7-0', meaning: 'm', zipf: 7 });
  });

  it('settles near where the reader stops knowing words', () => {
    // A reader who knows every word with Zipf ≥ 4.5 and none below.
    const s = new Staircase(words);
    while (!s.done) {
      const w = s.next()!;
      s.record(w, w.zipf >= 4.5);
    }
    expect(s.history).toHaveLength(TRIALS);
    expect(s.estimate()).toBeGreaterThan(4);
    expect(s.estimate()).toBeLessThan(5.5);
  });
});
