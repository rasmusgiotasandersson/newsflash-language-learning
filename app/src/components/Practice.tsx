import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import { db, type Item, type Settings } from '../lib/db';
import { findForm } from '../lib/glossary';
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
  // A form's card shows its word: the base form, its meaning, and the form's pronunciation and grammar.
  const base = useLiveQuery(async () => (card?.of ? ((await db.items.get(card.of)) ?? null) : null), [card?.of]);
  const form = base && card ? findForm(base, card.lemma) : undefined;
  const meaningOf = (i: Item) => i.meanings[known] ?? Object.values(i.meanings)[0];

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
            <Pronunciation text={card.lemma} ipa={card.of ? form?.ipa : card.ipa} lang={lang} rate={settings.speechRate} />
          </div>
          <div className="muted">{card.of ? t('practice.formCard', { pos: posLabel(card.pos) }) : posLabel(card.pos)}</div>
          {card.contexts[0] && <ContextSentence item={card} lang={lang} />}
          {flipped ? (
            <div className="back">
              {base ? (
                <>
                  {form?.grammar?.[known] && <div className="meaning">{form.grammar[known]}</div>}
                  <div>
                    <span className="muted">{t('reader.baseForm')}</span> <strong lang={lang}>{base.lemma}</strong>{' '}
                    <Pronunciation text={base.lemma} ipa={base.ipa} lang={lang} rate={settings.speechRate} /> — {meaningOf(base)}
                  </div>
                </>
              ) : (
                <div className="meaning">{meaningOf(card)}</div>
              )}
              {card.contexts[0]?.rendering[known] &&
                card.contexts[0].rendering[known].toLowerCase() !== (meaningOf(base ?? card) ?? '').toLowerCase() && (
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
