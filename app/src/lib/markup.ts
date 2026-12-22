/**
 * The translation format. The app numbers every word of a paragraph itself and sends it as
 * "Der{1} Landtag{2} von{3} ...". The model never copies the original, so the text shown is always the
 * publisher's. For each paragraph it writes:
 *
 *   @P3
 *   T: [The|1] [CDU|2] [has decided|3,4,6] ...
 *   G:
 *   hat{3} sich{4} entschlossen{6}|sich entschließen|verb|to decide|4.3|/zɪç ɛntˈʃliːsn̩/|/hat zɪç ɛntˈʃlɔsn̩/
 *
 * T is the translation, each unit listing the source word numbers it renders. Each G line groups source
 * words into one unit (a word, or an expression, possibly split across the sentence) and gives its lemma,
 * part of speech, meaning in context, estimated Zipf frequency, and pronunciation in IPA (the International
 * Phonetic Alphabet): the lemma's, then the words' as they stand in the text. Older lines end at the
 * frequency, or after the lemma's pronunciation. A unit is known by its first word number.
 *
 * Models lose count in long paragraphs, so each G line copies its words along with their numbers, and the
 * app checks every number against the word it should point at (see resolveWords).
 */

export interface WordToken {
  t: string;
  /** Word number, 1-based; absent for spaces and punctuation. */
  n?: number;
}

export interface SrcSeg {
  t: string;
  u?: number;
}

export interface TgtSeg {
  t: string;
  u?: number[];
}

export interface GlossLine {
  lemma: string;
  pos: string;
  meaning: string;
  zipf: number;
  /** The lemma's pronunciation in IPA, between slashes. */
  ipa?: string;
  /** The pronunciation of the unit's words as they stand in the text. */
  formIpa?: string;
  /** When the words in the text are not the lemma itself, which form they are: tense, person, case and so on. */
  grammar?: string;
}

export interface ParaAnalysis {
  src: SrcSeg[];
  tgt: TgtSeg[];
  gloss: Record<number, GlossLine>;
  /** Still streaming in: the translation may be cut short and the glossary incomplete. */
  partial?: boolean;
}

/**
 * Splits a paragraph into words (numbered) and the spaces and punctuation between them. A number stays one word
 * with spaces between its thousands, as in "1 000", and a percent or per mille sign belongs to its number, with
 * or without a space, since it is read with it.
 */
export function tokenize(text: string, lang: string): WordToken[] {
  const segs = [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)];
  const out: WordToken[] = [];
  let n = 0;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (!s.isWordLike) {
      out.push({ t: s.segment });
      continue;
    }
    let t = s.segment;
    if (/^\p{N}{1,3}$/u.test(t)) {
      while (/^[ \u00a0\u2009\u202f]$/.test(segs[i + 1]?.segment ?? '') && /^\p{N}{3}([.,]\p{N}+)?$/u.test(segs[i + 2]?.segment ?? '')) {
        t += segs[++i].segment + segs[++i].segment;
      }
    }
    const sign = /^\s+$/.test(segs[i + 1]?.segment ?? '') ? i + 2 : i + 1;
    if (/\p{N}$/u.test(t) && /^[%‰]$/.test(segs[sign]?.segment ?? '')) {
      while (i < sign) t += segs[++i].segment;
    }
    out.push({ t, n: ++n });
  }
  return out;
}

/** The paragraph as sent to the model: "Der{1} Landtag{2} ...". */
export const numbered = (tokens: WordToken[]) => tokens.map((t) => (t.n ? `${t.t}{${t.n}}` : t.t)).join('');

/** A unit of the translation: [text|source words], the words copied with their numbers or as numbers only. */
const TGT_UNIT = /\[([^[\]|]+)\|([^[\]|]+)\]/g;

/**
 * Models sometimes copy the source's numbering style into the translation, writing [the candidate{2}] or
 * candidate{2} instead of [the candidate|candidate{2}]. Rewrites those into the expected form, and drops
 * stray braces so they never show.
 */
export function normalizeTarget(line: string): string {
  return line
    .replace(/\[([^[\]|]*\{\d+\}[^[\]|]*)\]/g, (_, inner: string) => {
      const nums = [...inner.matchAll(/\{(\d+)\}/g)].map((m) => m[1]);
      return `[${inner.replace(/\{\d+\}/g, '').trim()}|${nums.join(',')}]`;
    })
    .split(/(\[[^[\]]*\])/)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(/(\p{N}[\p{N}.,]*(?:\s*[%‰])?(?=\{)|[\p{L}\p{M}\p{N}'’%‰-]+)\{([\d,\s]+)\}/gu, (_, word: string, n: string) => `[${word}|${n}]`)
            // Whatever numbering is left over is never shown.
            .replace(/\{[\d,\s]*\}?|\}/g, ''),
    )
    .join('');
}

/** A word as the model names it: its number, and the word itself when the model copied it. */
export interface WordRef {
  n: number;
  word?: string;
}

/**
 * A copied word and its number. A number is read whole, with its decimals, spaced thousands and percent sign:
 * only its last digits would point at another word.
 */
const COPIED = /(\p{N}(?:[\p{N}.,]|\s(?=\p{N}{3}(?!\p{N})))*(?:\s*[%‰])?(?=\{)|[\p{L}\p{M}\p{N}'’]+)\{(\d+)\}/gu;

/** Reads "ersten{10} Wahlgang{11}", or the older "10,11". */
export function parseRefs(field: string): WordRef[] {
  const copied = [...field.matchAll(COPIED)].map((m) => ({ n: Number(m[2]), word: m[1] }));
  const refs = copied.length ? copied : field.split(',').map((s) => ({ n: Number(s.trim()) }));
  return refs.filter((r) => Number.isFinite(r.n) && r.n > 0);
}

/**
 * Parses a translation line. Copied words are checked against the paragraph's `tokens`. A bare number is
 * corrected by `moved`, the corrections found in the glossary, which counted the same way. Word numbers are
 * then mapped to unit ids with `unitOf`.
 */
export function parseTarget(
  raw: string,
  unitOf: (word: number) => number = (w) => w,
  tokens?: WordToken[],
  moved: Map<number, number> = new Map(),
): TgtSeg[] {
  const line = normalizeTarget(raw);
  const out: TgtSeg[] = [];
  let last = 0;
  for (const m of line.matchAll(TGT_UNIT)) {
    if (m.index > last) out.push({ t: line.slice(last, m.index) });
    const refs = parseRefs(m[2]);
    const words = refs.map((r) => (r.word && tokens ? resolveWords([r], tokens).words[0] : (moved.get(r.n) ?? r.n)));
    out.push({ t: m[1], u: [...new Set(words.map(unitOf))] });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ t: line.slice(last) });
  return out;
}

export function parseGlossLine(line: string): { refs: WordRef[]; gloss: GlossLine } | null {
  const parts = line.split('|').map((s) => s.trim());
  const isIpa = (s: string) => /^[/[].+[/\]]$/.test(s);
  // Newest field last: the grammar of the form, after the two pronunciations (empty when the words are the lemma).
  const grammar = parts.length >= 8 && isIpa(parts.at(-2)!) && !isIpa(parts.at(-1)!) ? parts.pop() : undefined;
  const trailing: string[] = [];
  while (trailing.length < 2 && parts.length >= 6 && isIpa(parts.at(-1)!)) trailing.unshift(parts.pop()!);
  const [ipa, formIpa] = trailing;
  if (parts.length < 5) return null;
  const refs = parseRefs(parts[0]);
  if (!refs.length) return null;
  const zipf = Number(parts[parts.length - 1]);
  return {
    refs,
    gloss: {
      lemma: parts[1],
      pos: parts[2].toLowerCase(),
      meaning: parts.slice(3, -1).join(' | '),
      zipf: Number.isFinite(zipf) ? zipf : 3,
      ...(ipa ? { ipa } : {}),
      ...(formIpa ? { formIpa } : {}),
      ...(grammar ? { grammar } : {}),
    },
  };
}

// Spaces are dropped: a model may copy "55 %" without its space, or with another kind of space.
const fold = (s: string) => s.normalize('NFC').replace(/\s/g, '').toLocaleLowerCase();

/**
 * Checks each word number of a G line against the paragraph. When the number points at a different word
 * than the one the model copied, it is moved to the nearest occurrence of that word. Returns the word
 * numbers, and each number that moved, so the translation's numbers can be corrected the same way.
 */
export function resolveWords(refs: WordRef[], tokens: WordToken[]): { words: number[]; moved: Map<number, number> } {
  const text = new Map<number, string>();
  for (const t of tokens) if (t.n) text.set(t.n, fold(t.t));
  const moved = new Map<number, number>();
  const words = refs.map(({ n, word }) => {
    if (!word || text.get(n) === fold(word)) return n;
    let best: number | undefined;
    for (const [m, t] of text) if (t === fold(word) && (best === undefined || Math.abs(m - n) < Math.abs(best - n))) best = m;
    if (best === undefined) return n;
    moved.set(n, best);
    return best;
  });
  return { words: [...new Set(words)], moved };
}

/** Source segments from the original tokens, each word tagged with its unit. */
export function buildSource(tokens: WordToken[], unitOf: (word: number) => number): SrcSeg[] {
  const segs: SrcSeg[] = tokens.map((t) => (t.n ? { t: t.t, u: unitOf(t.n) } : { t: t.t }));
  // Punctuation inside one unit, like the hyphen in "Sachsen-Anhalt", belongs to it.
  for (let i = 1; i < segs.length - 1; i++) {
    const [prev, cur, next] = [segs[i - 1], segs[i], segs[i + 1]];
    if (cur.u === undefined && !/\s/.test(cur.t) && prev.u !== undefined && prev.u === next.u) cur.u = prev.u;
  }
  return segs;
}

/** Drops quotation marks wrapped around a whole line, which models sometimes add. */
function unquote(line: string): string {
  const m = line.match(/^["“„«]\s*([\s\S]*?)\s*["”“»]$/);
  return m ? m[1] : line;
}

/**
 * Parses a response, complete or still streaming, into paragraph number → analysis. `tokens` gives each
 * paragraph's original words. While streaming (`final` false), the last paragraph is marked partial and an
 * unfinished unit at the end of its translation is held back.
 */
export function parseResponse(text: string, tokens: Map<number, WordToken[]>, final = true): Map<number, ParaAnalysis> {
  const result = new Map<number, ParaAnalysis>();
  const blocks = text.split(/^@P/m).slice(1);
  blocks.forEach((block, b) => {
    const complete = final || b < blocks.length - 1;
    const lines = block.split('\n');
    const n = Number.parseInt(lines[0], 10);
    const words = tokens.get(n);
    if (!Number.isFinite(n) || !words) return;
    let tLine: string | null = null;
    const units = new Map<number, number>();
    const gloss: Record<number, GlossLine> = {};
    const moved = new Map<number, number>();
    let inGloss = false;
    lines.slice(1).forEach((raw, i, all) => {
      const line = raw.trim();
      if (line.startsWith('T:')) {
        tLine = unquote(line.slice(2).trim());
        // Mid-stream, hold back a unit whose closing bracket hasn't arrived yet.
        if (!complete && i === all.length - 1) tLine = tLine.replace(/\[[^\]]*$/, '');
        inGloss = false;
      } else if (line.startsWith('G:')) {
        inGloss = true;
      } else if (inGloss && line && (complete || i < all.length - 1)) {
        const g = parseGlossLine(line);
        if (!g) return;
        const r = resolveWords(g.refs, words);
        for (const [from, to] of r.moved) moved.set(from, to);
        const id = Math.min(...r.words);
        for (const w of r.words) if (!units.has(w)) units.set(w, id);
        gloss[id] = g.gloss;
      }
    });
    if (tLine === null) return;
    const unitOf = (w: number) => units.get(w) ?? w;
    result.set(n, { src: buildSource(words, unitOf), tgt: parseTarget(tLine, unitOf, words, moved), gloss, partial: !complete || undefined });
  });
  return result;
}

/** The plain text of a source paragraph. */
export const srcText = (src: SrcSeg[]) => src.map((s) => s.t).join('');

/** The sentence around the first occurrence of unit `u`, with that occurrence's offsets in it. */
export function contextOf(src: SrcSeg[], u: number): { sentence: string; start: number; end: number } {
  const text = srcText(src);
  let offset = 0;
  let start = -1;
  let end = -1;
  for (const s of src) {
    if (s.u === u) {
      if (start < 0) start = offset;
      end = offset + s.t.length;
    }
    offset += s.t.length;
  }
  if (start < 0) return { sentence: text, start: 0, end: 0 };
  const seg = new Intl.Segmenter(undefined, { granularity: 'sentence' });
  for (const piece of seg.segment(text)) {
    const pStart = piece.index;
    const pEnd = piece.index + piece.segment.length;
    if (start >= pStart && start < pEnd) {
      const sentence = piece.segment.trimEnd();
      return { sentence, start: start - pStart, end: Math.min(end - pStart, sentence.length) };
    }
  }
  return { sentence: text, start, end };
}

/**
 * Unit `u` as it stands in the text, such as "entschlossen", or "hat sich … entschlossen" when other words
 * come between its parts.
 */
export function formOf(src: SrcSeg[], u: number): string {
  let out = '';
  let gap = '';
  let started = false;
  let apart = false;
  for (const s of src) {
    if (s.u === u) {
      if (started) out += apart ? ' … ' : gap;
      out += s.t;
      started = true;
      gap = '';
      apart = false;
    } else if (started) {
      if (s.u !== undefined) apart = true;
      else gap += s.t;
    }
  }
  return out.trim();
}

/** How unit `u` was rendered in the translation, e.g. "has decided". */
export function renderingOf(tgt: TgtSeg[], u: number): string {
  return tgt
    .filter((s) => s.u?.includes(u))
    .map((s) => s.t)
    .join(' … ');
}
