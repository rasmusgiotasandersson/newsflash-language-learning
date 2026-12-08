/**
 * Flashcard scheduling. Reviews follow FSRS (Free Spaced Repetition Scheduler), which models how fast each
 * item is forgotten and schedules the next review for when recall would drop to 90%. New items enter in
 * priority order: most common first, with a boost for items met in recent articles, met often, or tapped
 * while reading.
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';
import { db, getSettings, updateSettings, type Item } from './db';

export type Answer = 'again' | 'hard' | 'good';

const scheduler = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: true, enable_short_term: true }));

const DAY = 86_400_000;
/** A learning card due within this window is shown early once nothing else is left. */
const LOOKAHEAD = 20 * 60_000;

/** Priority of a new item: higher comes first. Zipf frequency dominates; recency and interest add to it. */
export function newScore(item: Pick<Item, 'zipf' | 'lastSeen' | 'encounters' | 'lookups'>, now: number): number {
  const daysSince = Math.max(0, (now - item.lastSeen) / DAY);
  const recency = 1.0 * Math.exp(-daysSince / 7);
  const repetition = 0.4 * Math.log2(1 + item.encounters);
  const interest = 0.3 * Math.min(item.lookups, 3);
  return item.zipf + recency + repetition + interest;
}

const startOfDay = (now: number) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export interface QueueState {
  due: number;
  newLeft: number;
  newToday: number;
  learning: number;
  known: number;
  fresh: number;
}

export async function queueState(lang: string, now = Date.now()): Promise<QueueState> {
  const settings = await getSettings();
  const items = await db.items.where('lang').equals(lang).toArray();
  const today = startOfDay(now);
  const newToday = items.filter((i) => (i.introducedAt ?? 0) >= today).length;
  const fresh = items.filter((i) => i.status === 'new').length;
  return {
    due: items.filter((i) => i.status === 'learning' && (i.due ?? 0) <= now).length,
    newToday,
    newLeft: Math.min(fresh, Math.max(0, settings.newPerDay - newToday)),
    learning: items.filter((i) => i.status === 'learning').length,
    known: items.filter((i) => i.status === 'known').length,
    fresh,
  };
}

/** The next card to show, or null when practice is done for now. */
export async function nextCard(lang: string, skipKey?: string, now = Date.now()): Promise<Item | null> {
  const settings = await getSettings();
  const items = (await db.items.where('lang').equals(lang).toArray()).filter((i) => i.key !== skipKey);
  const learning = items.filter((i) => i.status === 'learning').sort((a, b) => (a.due ?? 0) - (b.due ?? 0));
  if (learning[0] && (learning[0].due ?? 0) <= now) return learning[0];

  const today = startOfDay(now);
  const newToday = items.filter((i) => (i.introducedAt ?? 0) >= today).length;
  if (newToday < settings.newPerDay) {
    const fresh = items.filter((i) => i.status === 'new');
    if (fresh.length) return fresh.reduce((best, i) => (newScore(i, now) > newScore(best, now) ? i : best));
  }
  if (learning[0] && (learning[0].due ?? 0) <= now + LOOKAHEAD) return learning[0];
  return null;
}

/**
 * Records an answer. On a card's first showing, "got it" counts as Easy: the reader already knew it.
 * First answers also nudge the placement threshold: knowing a new word lowers it slightly, missing
 * one just below it raises it.
 */
export async function answer(item: Item, ans: Answer, now = new Date()) {
  const first = !item.card;
  const card: Card = item.card ?? (createEmptyCard(now) as Card);
  const grade: Grade = ans === 'again' ? Rating.Again : ans === 'hard' ? Rating.Hard : first ? Rating.Easy : Rating.Good;
  const next = scheduler.next(card, now, grade).card;
  await db.items.update(item.key, {
    card: next,
    due: next.due.getTime(),
    status: 'learning',
    introducedAt: item.introducedAt ?? now.getTime(),
  });
  await db.reviews.add({ key: item.key, lang: item.lang, answer: ans, at: now.getTime() });
  if (first) {
    await updateSettings((s) => {
      const p = s.placement[item.lang];
      if (!p) return {};
      const delta = ans === 'good' ? -0.02 : ans === 'again' && item.zipf >= p.threshold - 0.5 ? 0.05 : 0;
      if (!delta) return {};
      const threshold = Math.min(7.5, Math.max(1.5, p.threshold + delta));
      return { placement: { ...s.placement, [item.lang]: { ...p, threshold } } };
    });
  }
}
