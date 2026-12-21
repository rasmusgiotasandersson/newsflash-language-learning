/**
 * News sources, one per learnable language. Each is fetched straight from the publisher by the reader's
 * browser, so only sources that allow cross-origin fetching can be used (see PROJECT.md, Platform).
 */
import { Readability } from '@mozilla/readability';
import { languageLabel, t } from '../i18n';
import type { Paragraph } from './db';

export interface FetchedArticle {
  source: string;
  url: string;
  title: string;
  paragraphs: Paragraph[]; // paragraphs[0] is the title
}

interface Source {
  name: string;
  /** The `index`-th top story (0 = the top story). */
  fetch(index: number): Promise<FetchedArticle>;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function htmlToText(html: string): string {
  return clean(new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '');
}

async function getText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(t('error.answered', { host: new URL(url).host, status: res.status }));
  return res.text();
}

/** Tagesschau (ARD): its data feed carries full article text as structured blocks. */
const tagesschau: Source = {
  name: 'Tagesschau',
  async fetch(index) {
    const data = JSON.parse(await getText('https://www.tagesschau.de/api2u/homepage/'));
    const stories = (data.news as any[]).filter((n) => {
      const url: string = n.detailsweb ?? n.shareURL ?? '';
      const texts = (n.content ?? []).filter((c: any) => c.type === 'text').length;
      return n.type === 'story' && texts >= 4 && !/liveblog|newsticker|eilmeldung/.test(url);
    });
    const n = stories[index];
    if (!n) throw new Error(t('error.noMoreStories'));
    const paragraphs: Paragraph[] = [{ kind: 'h', text: clean(n.title) }];
    for (const c of n.content) {
      if (c.type !== 'text' && c.type !== 'headline') continue;
      const text = htmlToText(c.value);
      // Skip video captions such as "tagesschau 24 | Nachrichten | 08.12.2026 | 09:00 Uhr".
      if (!text || /\|\s*\d{2}\.\d{2}\.\d{4}/.test(text)) continue;
      const value: string = c.value.trim();
      // The lead is the first text block, set in bold; a byline is a whole block in italics starting "Von".
      const kind: Paragraph['kind'] =
        c.type === 'headline'
          ? 'h'
          : paragraphs.length === 1 && value.startsWith('<strong>')
            ? 'lead'
            : /^<em>\s*Von\s/.test(value) && value.endsWith('</em>')
              ? 'byline'
              : 'p';
      paragraphs.push({ kind, text });
    }
    return { source: this.name, url: n.detailsweb ?? n.shareURL, title: clean(n.title), paragraphs };
  },
};

/** Paragraphs and headings of an article body found by Readability, for pages without a known layout. */
function readabilityParagraphs(doc: Document, url: string): Paragraph[] {
  const base = doc.createElement('base');
  base.href = url;
  doc.head.append(base);
  const parsed = new Readability(doc).parse();
  if (!parsed?.content) return [];
  const body = new DOMParser().parseFromString(parsed.content, 'text/html').body;
  return [...body.querySelectorAll('p, h2, h3')]
    .filter((el) => !el.closest('figure, figcaption, aside, blockquote'))
    .map((el) => ({ kind: el.tagName === 'P' ? ('p' as const) : ('h' as const), text: clean(el.textContent ?? '') }))
    .filter((p) => p.text.length > 1);
}

/** franceinfo (France Télévisions / Radio France): headlines feed, then the article page itself. */
const franceinfo: Source = {
  name: 'franceinfo',
  async fetch(index) {
    const feed = new DOMParser().parseFromString(await getText('https://www.franceinfo.fr/titres.rss'), 'text/xml');
    const items = [...feed.querySelectorAll('item')];
    const item = items[index];
    if (!item) throw new Error(t('error.noMoreStories'));
    const url = (item.querySelector('link')?.textContent ?? '').split('#')[0];
    const doc = new DOMParser().parseFromString(await getText(url), 'text/html');
    const title = clean(doc.querySelector('h1')?.textContent ?? item.querySelector('title')?.textContent ?? '');
    // The standfirst (.c-chapo) and the body's own paragraphs and subheadings; embedded cards are skipped.
    let body: Paragraph[] = [...doc.querySelectorAll('.c-chapo, .c-body > p, .c-body > h2, .c-body > h3')]
      .map((el) => ({
        kind: el.classList.contains('c-chapo') ? ('lead' as const) : el.tagName === 'P' ? ('p' as const) : ('h' as const),
        text: clean(el.textContent ?? ''),
      }))
      .filter((p) => p.text.length > 1);
    if (body.length < 2) body = readabilityParagraphs(doc, url);
    if (!body.length) throw new Error(t('error.unreadable'));
    const paragraphs: Paragraph[] = [{ kind: 'h', text: title }, ...body];
    return { source: this.name, url, title, paragraphs };
  },
};

/**
 * La Stampa (Turin): the cover feed, then the article page. Many stories are paid: for those the page holds
 * a subscription frame instead of the text, so they are skipped, and "the n-th story" means the n-th story
 * of the cover feed that arrives in full with at least four paragraphs.
 */
const lastampa: Source = {
  name: 'La Stampa',
  async fetch(index) {
    const feed = new DOMParser().parseFromString(await getText('https://www.lastampa.it/rss/copertina.xml'), 'text/xml');
    const urls = [...feed.querySelectorAll('item > link')].map((l) => clean(l.textContent ?? ''));
    let found = -1;
    for (const url of urls) {
      let doc: Document;
      try {
        doc = new DOMParser().parseFromString(await getText(url), 'text/html');
      } catch {
        continue; // a page that does not answer is skipped, like a paid one
      }
      // The body's own paragraphs and subheadings; embedded "inline-article" cards are not part of the story.
      const body: Paragraph[] = [...doc.querySelectorAll('#article-body .story__text > p, #article-body .story__text > h2, #article-body .story__text > h3')]
        .map((el) => ({ kind: el.tagName === 'P' ? ('p' as const) : ('h' as const), text: clean(el.textContent ?? '') }))
        .filter((p) => p.text.length > 1);
      if (body.filter((p) => p.kind === 'p').length < 4) continue;
      if (++found < index) continue;
      const title = clean(doc.querySelector('h1')?.textContent ?? '');
      const lead = clean(doc.querySelector('.detail-header__summary')?.textContent ?? '');
      const paragraphs: Paragraph[] = [{ kind: 'h', text: title }, ...(lead ? [{ kind: 'lead' as const, text: lead }] : []), ...body];
      return { source: this.name, url, title, paragraphs };
    }
    throw new Error(t('error.noMoreStories'));
  },
};

export const SOURCES: Record<string, Source> = { de: tagesschau, fr: franceinfo, it: lastampa };

export async function fetchTopStory(lang: string, index = 0): Promise<FetchedArticle> {
  const source = SOURCES[lang];
  if (!source) throw new Error(t('error.noSource', { language: languageLabel(lang) }));
  return source.fetch(index);
}
