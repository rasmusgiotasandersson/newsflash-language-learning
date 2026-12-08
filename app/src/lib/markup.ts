/**
 * Parses the model's marked-up output. For each paragraph the model writes:
 *
 *   @P3
 *   S: [Die|1] [CDU|2] [hat|3] [sich|3] [entschlossen|3] ...
 *   T: [The|1] [CDU|2] [has decided|3] ...
 *   G:
 *   3|sich entschließen|verb|to decide|4.3
 *
 * S is the original paragraph with every word or expression in a numbered unit; a unit split across the
 * sentence repeats its number. T is the translation, each unit listing the source numbers it renders.
 * G gives each source unit's lemma, part of speech, meaning in context and estimated Zipf frequency.
 */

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
}

const SRC_UNIT = /\[([^[\]|]+)\|\s*(\d+)\s*\]/g;
const TGT_UNIT = /\[([^[\]|]+)\|\s*([\d,\s]+)\]/g;

function segments<T>(line: string, re: RegExp, unit: (text: string, ids: string) => T, plain: (text: string) => T): T[] {
  const out: T[] = [];
  let last = 0;
  for (const m of line.matchAll(re)) {
    if (m.index > last) out.push(plain(line.slice(last, m.index)));
    out.push(unit(m[1], m[2]));
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push(plain(line.slice(last)));
  return out;
}

export function parseSource(line: string): SrcSeg[] {
  return segments<SrcSeg>(line, SRC_UNIT, (t, id) => ({ t, u: Number(id) }), (t) => ({ t }));
}

export function parseTarget(line: string): TgtSeg[] {
  return segments<TgtSeg>(
    line,
    TGT_UNIT,
    (t, ids) => ({ t, u: ids.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n)) }),
    (t) => ({ t }),
  );
}

export function parseGlossLine(line: string): [number, GlossLine] | null {
  const parts = line.split('|').map((s) => s.trim());
  if (parts.length < 5) return null;
  const id = Number(parts[0]);
  const zipf = Number(parts[parts.length - 1]);
  if (!Number.isFinite(id)) return null;
  return [
    id,
    {
      lemma: parts[1],
      pos: parts[2].toLowerCase(),
      meaning: parts.slice(3, -1).join(' | '),
      zipf: Number.isFinite(zipf) ? zipf : 3,
    },
  ];
}

/** Parses a whole response into paragraph number → analysis. Paragraphs missing S or T are left out. */
export function parseResponse(text: string): Map<number, ParaAnalysis> {
  const result = new Map<number, ParaAnalysis>();
  for (const block of text.split(/^@P/m).slice(1)) {
    const lines = block.split('\n');
    const n = Number.parseInt(lines[0], 10);
    if (!Number.isFinite(n)) continue;
    let src: SrcSeg[] | null = null;
    let tgt: TgtSeg[] | null = null;
    const gloss: Record<number, GlossLine> = {};
    let inGloss = false;
    for (const raw of lines.slice(1)) {
      const line = raw.trim();
      if (line.startsWith('S:')) {
        src = parseSource(line.slice(2).trim());
        inGloss = false;
      } else if (line.startsWith('T:')) {
        tgt = parseTarget(line.slice(2).trim());
        inGloss = false;
      } else if (line.startsWith('G:')) {
        inGloss = true;
      } else if (inGloss && line) {
        const g = parseGlossLine(line);
        if (g) gloss[g[0]] = g[1];
      }
    }
    if (src && tgt) result.set(n, { src, tgt, gloss });
  }
  return result;
}

/** The plain text of a source paragraph, as the model reproduced it. */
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
