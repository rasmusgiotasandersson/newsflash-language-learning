import { describe, expect, it } from 'vitest';
import { addForm, initialStatus, unitItem } from './glossary';
import { unlookedKeys, type Item } from './db';
import { contextOf, formOf, numbered, parseGlossLine, parseRefs, parseResponse, renderingOf, resolveWords, srcText, tokenize } from './markup';
import { parseWords, Staircase, TRIALS } from './placement';
import { sentences } from './speech';
import { parseGrammar, parseNumbers, parsePronunciations } from './pronunciation';
import { newScore } from './scheduler';
import { carryOver, chunk } from './translate';
import type { Article } from './db';
import type { ParaAnalysis } from './markup';

const TEXT = 'Für die AfD tritt der Spitzenkandidat Ulrich Siegmund an. Die CDU hat sich kurzfristig entschlossen.';

// The shape of a model response to the translation prompt, for that paragraph sent as "Für{1} die{2} ...".
const RESPONSE = `@P3
T: [For the|Für{1} die{2}] [AfD|AfD{3}], [the|der{5}] [lead candidate|Spitzenkandidat{6}] [Ulrich Siegmund|Ulrich{7} Siegmund{8}] [is running|tritt{4} an{9}]. [The|Die{10}] [CDU|CDU{11}] [has decided|hat{12} sich{13} entschlossen{15}] [at short notice|kurzfristig{14}].
G:
Für{1}|für|prep|for|6.4
die{2}|die|det|the|6.9
AfD{3}|AfD|name|AfD (Alternative for Germany, a political party)|3.5
tritt{4} an{9}|antreten|verb|to stand, to run (as a candidate)|3.9
der{5}|der|det|the|7.0
Spitzenkandidat{6}|der Spitzenkandidat|noun|lead candidate, top candidate|2.6
Ulrich{7} Siegmund{8}|Ulrich Siegmund|name|Ulrich Siegmund (AfD politician)|1.5
Die{10}|die|det|the|6.9
CDU{11}|CDU|name|CDU (Christian Democratic Union)|3.8
hat{12} sich{13} entschlossen{15}|sich entschließen|verb|to decide, to resolve (reflexive)|4.3
kurzfristig{14}|kurzfristig|adv|at short notice|3.5
`;

describe('tokenize', () => {
  it('numbers words and leaves punctuation unnumbered', () => {
    const t = tokenize(TEXT, 'de');
    expect(numbered(t).startsWith('Für{1} die{2} AfD{3} tritt{4}')).toBe(true);
    expect(numbered(t)).toContain('an{9}. Die{10}');
  });

  it('keeps spaced thousands and decimals whole, so a description stays on its own number', () => {
    const t = tokenize('autour de 1\u202f000 euros, à 3,1 milliards en 2026 150 fois', 'fr');
    expect(t.filter((w) => w.n).map((w) => w.t)).toEqual(['autour', 'de', '1\u202f000', 'euros', 'à', '3,1', 'milliards', 'en', '2026', '150', 'fois']);
    expect(resolveWords(parseRefs('3,1{6}'), t).words).toEqual([6]);
    expect(resolveWords(parseRefs('1 000{2}'), t).words).toEqual([3]);
  });

  it('keeps a percent sign with its number, with or without a space', () => {
    const t = tokenize('de 55% à 72\u00a0% en 2026.', 'fr');
    expect(numbered(t)).toBe('de{1} 55%{2} à{3} 72\u00a0%{4} en{5} 2026{6}.');
    expect(resolveWords(parseRefs('72 %{3}'), t).words).toEqual([4]);
  });
});

describe('pronunciation', () => {
  it('reads the IPA at the end of a gloss line, and lines without one', () => {
    const tokens = new Map([[3, tokenize(TEXT, 'de')]]);
    const withIpa = RESPONSE.replace('kurzfristig|adv|at short notice|3.5', 'kurzfristig|adv|at short notice|3.5|/ˈkʊʁt͡sˌfʁɪstɪç/');
    const para = parseResponse(withIpa, tokens).get(3)!;
    expect(para.gloss[14]).toMatchObject({ lemma: 'kurzfristig', meaning: 'at short notice', zipf: 3.5, ipa: '/ˈkʊʁt͡sˌfʁɪstɪç/' });
    expect(para.gloss[1].ipa).toBeUndefined();
    expect(para.gloss[1].zipf).toBe(6.4);
  });
  it('reads the pronunciation of the words as they stand after the lemma\'s', () => {
    const tokens = new Map([[3, tokenize(TEXT, 'de')]]);
    const line = 'hat{12} sich{13} entschlossen{15}|sich entschließen|verb|to decide, to resolve (reflexive)|4.3';
    const para = parseResponse(RESPONSE.replace(line, line + '|/zɪç ɛntˈʃliːsn̩/|/hat zɪç ɛntˈʃlɔsn̩/'), tokens).get(3)!;
    expect(para.gloss[12]).toMatchObject({ zipf: 4.3, ipa: '/zɪç ɛntˈʃliːsn̩/', formIpa: '/hat zɪç ɛntˈʃlɔsn̩/' });
  });

  it('gives each unit as it stands in the text', () => {
    const para = parseResponse(RESPONSE, new Map([[3, tokenize(TEXT, 'de')]])).get(3)!;
    expect(formOf(para.src, 12)).toBe('hat sich … entschlossen');
    expect(formOf(para.src, 4)).toBe('tritt … an');
    expect(formOf(para.src, 7)).toBe('Ulrich Siegmund');
  });

  it('records forms met under the lemma, not the lemma itself', () => {
    const item = { lemma: 'sich entschließen' } as Item;
    expect(addForm(item, 'hat sich … entschlossen')).toBe(true);
    expect(addForm(item, 'Hat sich … entschlossen', '/hat zɪç ɛntˈʃlɔsn̩/')).toBe(true);
    expect(addForm(item, 'sich entschließen')).toBe(false);
    expect(addForm({ lemma: 'der Bundestag' } as Item, 'Bundestag')).toBe(false);
    expect(addForm({ lemma: 'der Arzt' } as Item, 'Ärzte')).toBe(true);
    expect(item.forms).toEqual([{ text: 'hat sich … entschlossen', ipa: '/hat zɪç ɛntˈʃlɔsn̩/' }]);
  });

  it('keeps every form, with its grammar per known language', () => {
    const item = { lemma: 'sein' } as Item;
    for (let n = 0; n < 30; n++) addForm(item, `form${n}`);
    expect(item.forms).toHaveLength(30);
    expect(addForm(item, 'form3', undefined, { known: 'sv', text: 'preteritum' })).toBe(true);
    expect(addForm(item, 'form3', undefined, { known: 'sv', text: 'annat' })).toBe(false);
    expect(item.forms![3].grammar).toEqual({ sv: 'preteritum' });
  });

  it('reads the grammar of a form after its two pronunciations', () => {
    const line = (tail: string) => parseGlossLine(`hat{3} sich{4} entschlossen{6}|sich entschließen|verb|to decide|4.3|/zɪç ɛntˈʃliːsn̩/|/hat zɪç ɛntˈʃlɔsn̩/${tail}`)!.gloss;
    expect(line('|perfect, 3rd person singular')).toMatchObject({ formIpa: '/hat zɪç ɛntˈʃlɔsn̩/', grammar: 'perfect, 3rd person singular' });
    expect(line('|')).toMatchObject({ formIpa: '/hat zɪç ɛntˈʃlɔsn̩/', meaning: 'to decide' });
    expect(line('|').grammar).toBeUndefined();
    expect(line('')).toMatchObject({ ipa: '/zɪç ɛntˈʃliːsn̩/', formIpa: '/hat zɪç ɛntˈʃlɔsn̩/' });
  });

  it('parses grammar lines', () => {
    expect(parseGrammar('Hat … entschlossen|perfekt, tredje person singular\nnonsense').get('hat … entschlossen')).toBe('perfekt, tredje person singular');
  });
});

describe('reading aloud', () => {
  it('splits a paragraph into sentences with their offsets', () => {
    const s = sentences(TEXT, 'de');
    expect(s.map((x) => x.text)).toEqual(['Für die AfD tritt der Spitzenkandidat Ulrich Siegmund an.', 'Die CDU hat sich kurzfristig entschlossen.']);
    expect(TEXT.slice(s[1].start, s[1].end)).toBe(s[1].text);
  });
});

describe('filling in pronunciations', () => {
  it('reads lemma|/ipa/ lines, matching lemmas without regard to case', () => {
    const p = parsePronunciations('der Landtag|/deːɐ̯ ˈlantˌtaːk/\nsich entschließen | /zɪç ɛntˈʃliːsn̩/\nnonsense line');
    expect(p.get('der landtag')).toBe('/deːɐ̯ ˈlantˌtaːk/');
    expect(p.get('sich entschließen')).toBe('/zɪç ɛntˈʃliːsn̩/');
    expect(p.size).toBe(2);
  });
});

describe('numbers', () => {
  it('reads how numbers are read, with their pronunciation', () => {
    const n = parseNumbers('44|vierundvierzig|/ˈfiːɐ̯ʊntˈfiːɐ̯t͡sɪç/\n3|dritten\nnonsense|line');
    expect(n.get('44')).toEqual({ spoken: 'vierundvierzig', ipa: '/ˈfiːɐ̯ʊntˈfiːɐ̯t͡sɪç/' });
    expect(n.get('3')).toEqual({ spoken: 'dritten' });
    expect(n.size).toBe(2);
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
    const p = parseResponse('@P0\nT: "[In|1] [Saxony-Anhalt|2,3]"\nG:\nIn{1}|in|prep|in|7\nSachsen{2} Anhalt{3}|Sachsen-Anhalt|name|Saxony-Anhalt|3', t).get(0)!;
    expect(p.src.filter((s) => s.u === 2).map((s) => s.t)).toEqual(['Sachsen', '-', 'Anhalt']);
    expect(p.tgt.map((s) => s.t).join('')).toBe('In Saxony-Anhalt');
  });

  it('accepts numbers copied into the translation in the source style', () => {
    const p = parseResponse('@P3\nT: [For the{1} AfD{3}], the lead candidate{6} [is running|4,9].\nG:\ntritt{4} an{9}|antreten|verb|to run|3.9', tokens).get(3)!;
    expect(p.tgt.map((s) => s.t).join('')).toBe('For the AfD, the lead candidate is running.');
    expect(p.tgt[0]).toEqual({ t: 'For the AfD', u: [1, 3] });
    expect(p.tgt.find((s) => s.t === 'candidate')?.u).toEqual([6]);
  });

  it('moves numbers that point at the wrong word, in the glossary and the translation alike', () => {
    // "im" is word 4; the model counted it as two words, so everything after it is one too high.
    const t = new Map([[0, tokenize('Einfache Mehrheit reicht im dritten Wahlgang', 'de')]]);
    const p = parseResponse(
      '@P0\nT: [Simple|1] [majority|2] [is enough|3] [in the|4] [third|6] [ballot|7]\nG:\nEinfache{1}|einfach|adj|simple|4.5\nMehrheit{2}|die Mehrheit|noun|majority|4.6\nreicht{3}|reichen|verb|to suffice|4.8\nim{4}|in|prep|in the|6.8\ndritten{6}|dritte|adj|third|4.9\nWahlgang{7}|der Wahlgang|noun|ballot|2.9',
      t,
    ).get(0)!;
    expect(p.src.find((s) => s.t === 'dritten')?.u).toBe(5);
    expect(p.gloss[5].lemma).toBe('dritte');
    expect(p.gloss[6].lemma).toBe('der Wahlgang');
    expect(p.tgt.find((s) => s.t === 'third')?.u).toEqual([5]);
    expect(p.tgt.find((s) => s.t === 'ballot')?.u).toEqual([6]);
  });

  it('checks the words a translation unit copies, whatever numbers it gives them', () => {
    // From a real response: the glossary counted right, the translation lost count after "im".
    const t = new Map([[0, tokenize('Es hat im ersten Wahlgang keine Entscheidung gegeben.', 'de')]]);
    const p = parseResponse(
      '@P0\nT: [In|im{3}] [the first|ersten{5}] [ballot|Wahlgang{6}]\nG:\nim{3}|in|prep|in|6.9\nersten{4}|erst|adj|first|6.8\nWahlgang{5}|der Wahlgang|noun|ballot|3.2',
      t,
    ).get(0)!;
    expect(p.tgt.find((s) => s.t === 'the first')?.u).toEqual([4]);
    expect(p.tgt.find((s) => s.t === 'ballot')?.u).toEqual([5]);
  });

  it('still reads glossary lines that give numbers only', () => {
    expect(parseResponse('@P3\nT: [For|1]\nG:\n4,9|antreten|verb|to run|3.9', tokens).get(3)!.gloss[4].lemma).toBe('antreten');
  });

  it('never shows stray numbering in the translation', () => {
    const p = parseResponse('@P3\nT: [For|Für{1}] Sachsen-Anhalt{9,10} and} more{', tokens).get(3)!;
    expect(p.tgt.map((s) => s.t).join('')).toBe('For Sachsen-Anhalt and more');
    expect(p.tgt.find((s) => s.t === 'Sachsen-Anhalt')?.u).toEqual([9, 10]);
  });

  it('skips paragraphs without a translation', () => {
    expect(parseResponse('@P3\nG:\nFür{1}|für|prep|for|6.4', tokens).size).toBe(0);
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

describe('carryOver', () => {
  const para = (s: string, partial = false): ParaAnalysis => ({ src: [{ t: s }], tgt: [], gloss: {}, partial });
  const stored: Article = {
    id: 'u', lang: 'de', source: 's', url: 'u', title: 'T', fetchedAt: 0,
    paragraphs: [
      { kind: 'h', text: 'Titel' },
      { kind: 'byline', text: 'Von A' },
      { kind: 'p', text: 'Eins.' },
      { kind: 'p', text: 'Zwei.' },
    ],
    analyses: {
      en: { status: 'done', format: 2, paras: [para('Titel'), null, para('Eins.'), para('Zwei.')] },
      sv: { status: 'pending', format: 2, paras: [para('Titel'), null, para('Eins.', true), null] },
    },
  };

  it('keeps unchanged paragraphs wherever they now stand, and drops changed ones', () => {
    const fetched = [
      { kind: 'h' as const, text: 'Titel' },
      { kind: 'byline' as const, text: 'Von A' },
      { kind: 'p' as const, text: 'Neu.' },
      { kind: 'p' as const, text: 'Eins.' },
      { kind: 'p' as const, text: 'Zwei, geändert.' },
    ];
    const a = carryOver(stored, fetched);
    expect(a.en.paras).toEqual([para('Titel'), null, null, para('Eins.'), null]);
    expect(a.en.status).toBe('pending');
    expect(a.en.format).toBe(2);
    // A half-streamed paragraph is kept as it is, and translated again by the next run.
    expect(a.sv.paras).toEqual([para('Titel'), null, null, para('Eins.', true), null]);
    expect(a.sv.status).toBe('pending');
  });

  it('stays done when only an untranslated paragraph changed', () => {
    const fetched = stored.paragraphs.map((p) => (p.kind === 'byline' ? { ...p, text: 'Von B' } : p));
    expect(carryOver(stored, fetched).en.status).toBe('done');
  });

  it('matches a repeated paragraph once per occurrence', () => {
    const twice = { ...stored, paragraphs: [{ kind: 'p' as const, text: 'Ja.' }], analyses: { en: { status: 'done' as const, paras: [para('Ja.')] } } };
    expect(carryOver(twice, [{ kind: 'p', text: 'Ja.' }, { kind: 'p', text: 'Ja.' }]).en.paras).toEqual([para('Ja.'), null]);
  });
});

describe('initialStatus', () => {
  it('leaves names and numbers out of practice, and starts every other looked-up word as new', () => {
    expect(initialStatus('name')).toBe('ignored');
    expect(initialStatus('num')).toBe('ignored');
    expect(initialStatus('noun')).toBe('new');
    expect(initialStatus('det')).toBe('new');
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

describe('the glossary holds only looked-up words', () => {
  const tokens = new Map([[3, tokenize(TEXT, 'de')]]);
  const para = parseResponse(RESPONSE, tokens).get(3)!;
  const article = { id: 'a1', lang: 'de' } as Article;
  const now = 1_000_000;

  it('adds nothing for a word that was only met in a translation', () => {
    expect(unitItem(undefined, article, para, 6, 'en', {})).toBeNull();
  });

  it('adds the looked-up word with its sentence, and nothing else', () => {
    const made = unitItem(undefined, article, para, 6, 'en', { create: true, now })!;
    expect(made.item.lemma).toBe('der Spitzenkandidat');
    expect(made.item.status).toBe('new');
    expect(made.item.meanings.en).toBe('lead candidate, top candidate');
    expect(made.item.contexts).toHaveLength(1);
    expect(made.item.encounters).toBe(1);
  });

  it('updates a word already in the glossary without counting its article twice', () => {
    const first = unitItem(undefined, article, para, 6, 'en', { create: true, now })!.item;
    const again = unitItem(first, article, para, 6, 'en', {})!.item;
    expect(again.encounters).toBe(1);
    expect(again.contexts).toHaveLength(1);
  });

  it('leaves names out of practice', () => {
    expect(unitItem(undefined, article, para, 3, 'en', { create: true, now })!.item.status).toBe('ignored');
  });
});

describe('unlookedKeys', () => {
  const item = (key: string, over: Partial<Item> = {}): Item => ({
    key, lang: 'de', lemma: key, pos: 'noun', zipf: 4, meanings: {}, contexts: [], encounters: 1, lookups: 0, firstSeen: 0, lastSeen: 0, status: 'new', ...over,
  });
  it('drops words never looked up or practised, and form cards that were never practised', () => {
    const items = [
      item('a'),
      item('b', { lookups: 2 }),
      item('c', { status: 'learning' }),
      item('d', { status: 'known' }),
      item('b|x', { of: 'b' }),
      item('b|y', { of: 'b', card: {} as Item['card'] }),
      item('a|z', { of: 'a', card: {} as Item['card'] }),
    ];
    expect(unlookedKeys(items).sort()).toEqual(['a', 'a|z', 'b|x', 'd']);
  });
});
