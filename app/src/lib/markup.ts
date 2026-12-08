/**
 * The translation format. The app numbers every word of a paragraph itself and sends it as
 * "Der{1} Landtag{2} von{3} ...". The model never copies the original, so the text shown is always the
 * publisher's. For each paragraph it writes:
 *
 *   @P3
 *   T: [The|1] [CDU|2] [has decided|3,4,6] ...
 *   G:
 *   3,4,6|sich entschließen|verb|to decide|4.3
 *
 * T is the translation, each unit listing the source word numbers it renders. Each G line groups source
 * words into one unit (a word, or an expression, possibly split across the sentence) and gives its lemma,
 * part of speech, meaning in context and estimated Zipf frequency. A unit is known by its first word number.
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
}

export interface ParaAnalysis {
  src: SrcSeg[];
  tgt: TgtSeg[];
  gloss: Record<number, GlossLine>;
  /** Still streaming in: the translation may be cut short and the glossary incomplete. */
  partial?: boolean;
}

/** Splits a paragraph into words (numbered) and the spaces and punctuation between them. */
export function tokenize(text: string, lang: string): WordToken[] {
  let n = 0;
  return [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)].map((s) =>
    s.isWordLike ? { t: s.segment, n: ++n } : { t: s.segment },
  );
}

/** The paragraph as sent to the model: "Der{1} Landtag{2} ...". */
export const numbered = (tokens: WordToken[]) => tokens.map((t) => (t.n ? `${t.t}{${t.n}}` : t.t)).join('');

const TGT_UNIT = /\[([^[\]|]+)\|\s*([\d,\s]+)\]/g;

/**
 * Models sometimes copy the source's numbering style into the translation, writing [the candidate{2}] or
 * candidate{2} instead of [the candidate|2]. Rewrites those into the expected form.
 */
export function normalizeTarget(line: string): string {
  return line
    .replace(/\[([^[\]|]*\{\d+\}[^[\]|]*)\]/g, (_, inner: string) => {
      const nums = [...inner.matchAll(/\{(\d+)\}/g)].map((m) => m[1]);
      return `[${inner.replace(/\{\d+\}/g, '').trim()}|${nums.join(',')}]`;
    })
    .replace(/(^|[^\w[|])([\p{L}\p{N}'’-]+)\{(\d+)\}/gu, (_, before: string, word: string, n: string) => `${before}[${word}|${n}]`);
}

/** Parses a translation line. Each unit's word numbers are mapped to unit ids with `unitOf`. */
export function parseTarget(raw: string, unitOf: (word: number) => number = (w) => w): TgtSeg[] {
  const line = normalizeTarget(raw);
  const out: TgtSeg[] = [];
  let last = 0;
  for (const m of line.matchAll(TGT_UNIT)) {
    if (m.index > last) out.push({ t: line.slice(last, m.index) });
    const words = m[2].split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0);
    out.push({ t: m[1], u: [...new Set(words.map(unitOf))] });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ t: line.slice(last) });
  return out;
}

export function parseGlossLine(line: string): { words: number[]; gloss: GlossLine } | null {
  const parts = line.split('|').map((s) => s.trim());
  if (parts.length < 5) return null;
  const words = parts[0].split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n) && n > 0);
  if (!words.length) return null;
  const zipf = Number(parts[parts.length - 1]);
  return {
    words,
    gloss: { lemma: parts[1], pos: parts[2].toLowerCase(), meaning: parts.slice(3, -1).join(' | '), zipf: Number.isFinite(zipf) ? zipf : 3 },
  };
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
        const id = Math.min(...g.words);
        for (const w of g.words) if (!units.has(w)) units.set(w, id);
        gloss[id] = g.gloss;
      }
    });
    if (tLine === null) return;
    const unitOf = (w: number) => units.get(w) ?? w;
    result.set(n, { src: buildSource(words, unitOf), tgt: parseTarget(tLine, unitOf), gloss, partial: !complete || undefined });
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

/** How unit `u` was rendered in the translation, e.g. "has decided". */
export function renderingOf(tgt: TgtSeg[], u: number): string {
  return tgt
    .filter((s) => s.u?.includes(u))
    .map((s) => s.t)
    .join(' … ');
}
