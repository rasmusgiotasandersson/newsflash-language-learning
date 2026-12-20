/**
 * The storage layer: all of the reader's data is read and written here, in the browser's own storage
 * (IndexedDB). Keeping it in one place lets a sync service sit behind it later.
 */
import Dexie, { type Table } from 'dexie';
import type { Card } from 'ts-fsrs';
import { t } from '../i18n';
import { KNOWN } from './languages';
import type { ParaAnalysis } from './markup';

export interface Paragraph {
  /** h: headline or subheading; lead: the standfirst under the headline; byline: author line; p: body text. */
  kind: 'h' | 'lead' | 'byline' | 'p';
  text: string;
}

/** Bylines are shown but not translated: they are mostly names. */
export const needsTranslation = (p: Paragraph) => p.kind !== 'byline';

export interface Analysis {
  status: 'pending' | 'done' | 'error';
  error?: string;
  /** When the current translation run started, for showing elapsed time. */
  startedAt?: number;
  /** The translation format it was made with; one made with an older format is translated again. */
  format?: number;
  /** One entry per paragraph, null until that paragraph is translated. */
  paras: (ParaAnalysis | null)[];
}

export interface Article {
  id: string; // the article's URL
  lang: string;
  source: string;
  url: string;
  title: string;
  /** paragraphs[0] is the title. */
  paragraphs: Paragraph[];
  fetchedAt: number;
  /** Translations, by known-language code. */
  analyses: Record<string, Analysis>;
}

export type ItemStatus = 'new' | 'learning' | 'known' | 'ignored';

export interface Context {
  articleId: string;
  sentence: string;
  start: number;
  end: number;
  /** How the unit was rendered in the translation, by known-language code. */
  rendering: Record<string, string>;
  at: number;
}

export interface Form {
  text: string;
  ipa?: string;
  /** Which form of the lemma it is (tense, person, case and so on), by known-language code. */
  grammar?: Record<string, string>;
}


export interface Item {
  key: string; // `${lang}|${lemma lowercased}`
  lang: string;
  lemma: string;
  pos: string;
  zipf: number;
  /** Pronunciation in IPA. */
  ipa?: string;
  /** For a number in digits met before numbers were written out: how it is read, in words. */
  spoken?: string;
  /** Every form it has been met in, as it stood in the text, with its pronunciation and grammar once known. */
  forms?: Form[];
  /**
   * Set on a form's own practice card: the key of its base form's item. Such an item's lemma is the form as
   * it stood in the text; its pronunciation and grammar stay on the base item's forms.
   */
  of?: string;
  /** Meaning in context, by known-language code. */
  meanings: Record<string, string>;
  contexts: Context[]; // newest first, at most MAX_CONTEXTS
  encounters: number; // number of articles it appeared in
  lookups: number; // times the reader tapped it while reading
  firstSeen: number;
  lastSeen: number;
  status: ItemStatus;
  card?: Card;
  due?: number;
  introducedAt?: number;
}

export interface Review {
  id?: number;
  key: string;
  lang: string;
  answer: string;
  at: number;
}

export interface Placement {
  /** Words at or above this Zipf frequency are assumed known. */
  threshold: number;
  testedAt: number;
}

export interface Settings {
  /** Which service translates: OpenRouter on the reader's key, or Claude Code when running locally. */
  provider: 'openrouter' | 'claude-code';
  /** Set once the reader picks a service. Until then, an OpenRouter key means OpenRouter. */
  providerChosen?: boolean;
  apiKey: string;
  model: string;
  /** Claude Code model alias: haiku, sonnet or opus. */
  claudeModel: string;
  knownLangs: string[];
  learningLangs: string[];
  activeKnown: string;
  activeLearning: string;
  newPerDay: number;
  placement: Record<string, Placement>;
  spend: number; // dollars spent on OpenRouter, as it reports
  /** Speed of speech, 1 being the voice's normal speed. */
  speechRate: number;
}

export const MAX_CONTEXTS = 5;

export const DEFAULT_SETTINGS: Settings = {
  provider: __CLAUDE_CODE__ ? 'claude-code' : 'openrouter',
  apiKey: '',
  model: 'deepseek/deepseek-v4.1-flash-1017',
  claudeModel: 'opus',
  knownLangs: ['en'],
  learningLangs: [],
  activeKnown: 'en',
  activeLearning: '',
  newPerDay: 15,
  placement: {},
  spend: 0,
  speechRate: 1,
};

class Database extends Dexie {
  articles!: Table<Article, string>;
  items!: Table<Item, string>;
  reviews!: Table<Review, number>;
  kv!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('language-learning');
    this.version(1).stores({
      articles: 'id, lang, fetchedAt',
      items: 'key, lang, [lang+status]',
      reviews: '++id, key, lang, at',
      kv: 'key',
    });
    // Settings used to be saved whole, defaults included, so a changed default never reached anyone. Drop the
    // values that were only the first version's defaults; from now on only what the reader chose is saved.
    this.version(2).stores({}).upgrade(async (tx) => {
      const row = await tx.table('kv').get('settings');
      if (!row) return;
      const v = { ...(row.value as Record<string, unknown>) };
      const firstDefaults: Record<string, unknown> = { claudeModel: 'haiku', model: 'anthropic/claude-haiku-5.5', newPerDay: 15 };
      for (const [k, d] of Object.entries(firstDefaults)) if (v[k] === d) delete v[k];
      if (!v.providerChosen) delete v.provider;
      await tx.table('kv').put({ key: 'settings', value: v });
    });
    // The glossary used to hold every word of every article read. It now holds the words the reader looked up.
    this.version(3).stores({}).upgrade(async (tx) => {
      const items = await tx.table('items').toArray();
      await tx.table('items').bulkDelete(unlookedKeys(items));
    });
  }
}

/**
 * The keys of items a glossary that holds only looked-up words does not keep: words never looked up and
 * never practised, and form cards never practised. A word the reader marked as learning stays.
 */
export function unlookedKeys(items: Item[]): string[] {
  const kept = (i: Item) => !i.of && (i.lookups > 0 || !!i.card || i.status === 'learning');
  const bases = new Set(items.filter(kept).map((i) => i.key));
  return items.filter((i) => (i.of ? !i.card || !bases.has(i.of) : !kept(i))).map((i) => i.key);
}

export const db = new Database();

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings');
  const settings: Settings = { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
  if (!settings.providerChosen) settings.provider = __CLAUDE_CODE__ && !settings.apiKey.trim() ? 'claude-code' : 'openrouter';
  // A known language the app no longer offers, from when it offered more, falls back to one it does.
  settings.knownLangs = settings.knownLangs.filter((l) => KNOWN.includes(l));
  if (!settings.knownLangs.length) settings.knownLangs = ['en'];
  if (!settings.knownLangs.includes(settings.activeKnown)) settings.activeKnown = settings.knownLangs[0];
  return settings;
}

export async function updateSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)): Promise<Settings> {
  return db.transaction('rw', db.kv, async () => {
    const current = await getSettings();
    const changes = typeof patch === 'function' ? patch(current) : patch;
    // Only what the reader chose is saved, so a later change of default reaches everyone else.
    const saved = ((await db.kv.get('settings'))?.value as Partial<Settings>) ?? {};
    await db.kv.put({ key: 'settings', value: { ...saved, ...changes } });
    return { ...current, ...changes };
  });
}

/** Everything the reader owns, for export. */
export async function exportData() {
  return {
    format: 'language-learning/1',
    exportedAt: new Date().toISOString(),
    settings: { ...(await getSettings()), apiKey: '' },
    items: await db.items.toArray(),
    reviews: await db.reviews.toArray(),
  };
}

export async function importData(data: Awaited<ReturnType<typeof exportData>>) {
  if (data?.format !== 'language-learning/1') throw new Error(t('error.notExport'));
  await db.transaction('rw', db.items, db.reviews, db.kv, async () => {
    const current = await getSettings();
    await db.items.bulkPut(data.items);
    await db.reviews.bulkPut(data.reviews);
    await db.kv.put({ key: 'settings', value: { ...data.settings, apiKey: current.apiKey } });
  });
}
