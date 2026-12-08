import { describe, expect, it } from 'vitest';
import { initialStatus } from './glossary';
import { contextOf, parseResponse, renderingOf, srcText } from './markup';
import { parseWords, Staircase, TRIALS } from './placement';
import { newScore } from './scheduler';
import { chunk } from './translate';

// A real Claude Haiku 5.5 response to the translation prompt, shortened.
const RESPONSE = `@P3
S: [Für|1] [die|2] [AfD|3] [tritt|4] [der|5] [Spitzenkandidat|6] [Ulrich Siegmund|7] [an|4]. [Die|8] [CDU|9] [hat|10] [sich|10] [kurzfristig|11] [entschlossen|10].
T: [For the|1,2] [AfD|3], [the|5] [lead candidate|6] [Ulrich Siegmund|7] [is running|4]. [The|8] [CDU|9] [has decided|10] [at short notice|11].
G:
1|für|prep|for|6.4
2|die|det|the|6.9
3|AfD|name|AfD (Alternative for Germany, a political party)|3.5
4|antreten|verb|to stand, to run (as a candidate)|3.9
5|der|det|the|7.0
6|der Spitzenkandidat|noun|lead candidate, top candidate|2.6
7|Ulrich Siegmund|name|Ulrich Siegmund (AfD politician)|1.5
8|die|det|the|6.9
9|CDU|name|CDU (Christian Democratic Union)|3.8
10|sich entschließen|verb|to decide, to resolve (reflexive)|4.3
11|kurzfristig|adv|at short notice|3.5
`;

describe('parseResponse', () => {
  const para = parseResponse(RESPONSE).get(3)!;

  it('reproduces the source text', () => {
    expect(srcText(para.src)).toBe(
      'Für die AfD tritt der Spitzenkandidat Ulrich Siegmund an. Die CDU hat sich kurzfristig entschlossen.',
    );
  });

  it('links split units and multi-source target units', () => {
    expect(para.src.filter((s) => s.u === 4).map((s) => s.t)).toEqual(['tritt', 'an']);
    expect(para.tgt[0]).toEqual({ t: 'For the', u: [1, 2] });
    expect(renderingOf(para.tgt, 10)).toBe('has decided');
  });

  it('reads glossary lines', () => {
    expect(para.gloss[10]).toEqual({ lemma: 'sich entschließen', pos: 'verb', meaning: 'to decide, to resolve (reflexive)', zipf: 4.3 });
  });

  it('finds the sentence around a unit', () => {
    const c = contextOf(para.src, 10);
    expect(c.sentence).toBe('Die CDU hat sich kurzfristig entschlossen.');
    expect(c.sentence.slice(c.start, c.end)).toBe('hat sich kurzfristig entschlossen');
  });

  it('skips paragraphs without S and T', () => {
    expect(parseResponse('@P1\nG:\n1|und|conj|and|7').size).toBe(0);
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
