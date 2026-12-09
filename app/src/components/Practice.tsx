import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import type { Item, Settings } from '../lib/db';
import { languageLabel, posLabel, t, tn } from '../i18n';
import { answer, nextCard, queueState, type Answer } from '../lib/scheduler';
import { Pronunciation } from './Speak';

const ANSWERS: Answer[] = ['again', 'hard', 'good'];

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
        void respond(ANSWERS[Number(e.key) - 1]);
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
          {t('practice.placement', { language: languageLabel(lang) })}{' '}
          <button className="link" onClick={() => onPlacement(lang)}>
            {t('practice.takeTest')}
          </button>
        </p>
      )}
      {state && (
        <p className="muted counts">
          {t('practice.counts', { due: state.due, newLeft: state.newLeft, learning: state.learning, known: state.known })}
        </p>
      )}
      {card === null && (
        <div className="card done">
          <p>{t('practice.nothing')}</p>
          <p className="muted">
            {state?.fresh ? tn('practice.waiting', state.fresh, { perDay: settings.newPerDay }) : t('practice.readToFill')}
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
          <div className="muted">{posLabel(card.pos)}</div>
          {card.contexts[0] && <ContextSentence item={card} lang={lang} />}
          {flipped ? (
            <div className="back">
              <div className="meaning">{card.meanings[known] ?? Object.values(card.meanings)[0]}</div>
              {card.contexts[0]?.rendering[known] &&
                card.contexts[0].rendering[known].toLowerCase() !== (card.meanings[known] ?? '').toLowerCase() && (
                <div className="muted">
                  {t('practice.here')} <em>{card.contexts[0].rendering[known]}</em>
                </div>
              )}
            </div>
          ) : (
            <button className="flip" onClick={() => setFlipped(true)}>
              {t('show')}
            </button>
          )}
        </div>
      )}
      {card && flipped && (
        <div className="answers">
          {ANSWERS.map((a, i) => (
            <button key={a} className={a} onClick={() => respond(a)}>
              {t(`answer.${a}`)}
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
