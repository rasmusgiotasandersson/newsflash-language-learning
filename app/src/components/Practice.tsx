import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import type { Item, Settings } from '../lib/db';
import { languageName } from '../lib/languages';
import { answer, nextCard, queueState, type Answer } from '../lib/scheduler';
import { Pronunciation } from './Speak';

const ANSWERS: [Answer, string][] = [
  ['again', "Didn't get it"],
  ['hard', 'Barely got it'],
  ['good', 'Got it'],
];

export function Practice({ settings, onPlacement }: { settings: Settings; onPlacement: (lang: string) => void }) {
  const lang = settings.activeLearning;
  const known = settings.activeKnown;
  const [card, setCard] = useState<Item | null | undefined>(undefined);
  const [flipped, setFlipped] = useState(false);
  const state = useLiveQuery(() => queueState(lang), [lang, card?.key]);

  const load = useCallback(
    async (skip?: string) => {
      setFlipped(false);
      setCard(await nextCard(lang, skip));
    },
    [lang],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const respond = useCallback(
    async (a: Answer) => {
      if (!card) return;
      await answer(card, a);
      await load(card.key);
    },
    [card, load],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card || (e.target as HTMLElement).closest('input, select, textarea')) return;
      if (!flipped && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && ['1', '2', '3'].includes(e.key)) {
        void respond(ANSWERS[Number(e.key) - 1][0]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, flipped, respond]);

  const placement = settings.placement[lang];

  return (
    <div className="practice">
      {!placement && (
        <p className="notice">
          Take the short level test, so words you already know in {languageName(lang)} skip practice.{' '}
          <button className="link" onClick={() => onPlacement(lang)}>
            Take the test
          </button>
        </p>
      )}
      {state && (
        <p className="muted counts">
          {state.due} due · {state.newLeft} new left today · {state.learning} practising · {state.known} known
        </p>
      )}
      {card === null && (
        <div className="card done">
          <p>Nothing more to practise right now.</p>
          <p className="muted">
            {state?.fresh ? `${state.fresh} words wait to be introduced; up to ${settings.newPerDay} a day.` : 'Read an article to fill the glossary.'}
          </p>
        </div>
      )}
      {card && (
        <div className="card" onClick={() => !flipped && setFlipped(true)}>
          <div className="lemma" lang={lang}>
            {card.lemma}
          </div>
          <div className="pronunciation">
            <Pronunciation text={card.lemma} ipa={card.ipa} lang={lang} rate={settings.speechRate} />
          </div>
          <div className="muted">{card.pos}</div>
          {card.contexts[0] && <ContextSentence item={card} lang={lang} />}
          {flipped ? (
            <div className="back">
              <div className="meaning">{card.meanings[known] ?? Object.values(card.meanings)[0]}</div>
              {card.contexts[0]?.rendering[known] &&
                card.contexts[0].rendering[known].toLowerCase() !== (card.meanings[known] ?? '').toLowerCase() && (
                <div className="muted">
                  here: <em>{card.contexts[0].rendering[known]}</em>
                </div>
              )}
            </div>
          ) : (
            <button className="flip" onClick={() => setFlipped(true)}>
              Show
            </button>
          )}
        </div>
      )}
      {card && flipped && (
        <div className="answers">
          {ANSWERS.map(([a, label], i) => (
            <button key={a} className={a} onClick={() => respond(a)}>
              {label}
              <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ContextSentence({ item, lang }: { item: Item; lang: string }) {
  const c = item.contexts[0];
  return (
    <p className="context" lang={lang}>
      {c.sentence.slice(0, c.start)}
      <mark>{c.sentence.slice(c.start, c.end)}</mark>
      {c.sentence.slice(c.end)}
    </p>
  );
}
