import { useRef, useState } from 'react';
import { updateSettings, type Settings } from '../lib/db';
import { applyThreshold } from '../lib/glossary';
import { levelLabel } from '../lib/labels';
import { languageLabel, t } from '../i18n';
import { generateWords, Staircase, TRIALS, type PlacementWord } from '../lib/placement';

type Phase = 'intro' | 'loading' | 'testing' | 'result';

export function PlacementTest({ lang, settings, onDone }: { lang: string; settings: Settings; onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [error, setError] = useState<string | null>(null);
  const [word, setWord] = useState<PlacementWord | undefined>();
  const [revealed, setRevealed] = useState(false);
  const [threshold, setThreshold] = useState(0);
  const [asked, setAsked] = useState(0);
  const stair = useRef<Staircase | null>(null);

  const finish = async (t: number) => {
    setThreshold(t);
    await updateSettings((s) => ({ placement: { ...s.placement, [lang]: { threshold: t, testedAt: Date.now() } } }));
    await applyThreshold(lang, t);
    setPhase('result');
  };

  const start = async () => {
    setPhase('loading');
    setError(null);
    try {
      const words = await generateWords(lang, settings.activeKnown);
      if (words.length < TRIALS) throw new Error(t('placement.tooShort'));
      stair.current = new Staircase(words);
      setWord(stair.current.next());
      setRevealed(false);
      setAsked(0);
      setPhase('testing');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('intro');
    }
  };

  const record = (knew: boolean) => {
    const s = stair.current!;
    s.record(word!, knew);
    setAsked(s.history.length);
    if (s.done) {
      void finish(s.estimate());
    } else {
      setWord(s.next());
      setRevealed(false);
    }
  };

  const name = languageLabel(lang);
  return (
    <div className="placement">
      {phase === 'intro' && (
        <div className="card">
          <h2>{t('placement.title', { language: name })}</h2>
          <p>{t('placement.intro', { n: TRIALS, language: name })}</p>
          {error && <p className="error">{error}</p>}
          <div className="answers">
            <button onClick={onDone}>{t('placement.cancel')}</button>
            <button onClick={() => finish(7.5)}>{t('placement.skip')}</button>
            <button className="good" onClick={start}>
              {t('placement.start')}
            </button>
          </div>
        </div>
      )}
      {phase === 'loading' && <p className="muted">{t('placement.preparing')}</p>}
      {phase === 'testing' && word && (
        <>
          <p className="muted counts">
            {t('placement.progress', { n: asked + 1, total: TRIALS })}
          </p>
          <div className="card" onClick={() => setRevealed(true)}>
            <div className="lemma" lang={lang}>
              {word.word}
            </div>
            {revealed ? <div className="meaning">{word.meaning}</div> : <button className="flip">{t('show')}</button>}
          </div>
          {revealed && (
            <div className="answers">
              <button className="again" onClick={() => record(false)}>
                {t('placement.didntKnow')}
              </button>
              <button className="good" onClick={() => record(true)}>
                {t('placement.knew')}
              </button>
            </div>
          )}
        </>
      )}
      {phase === 'result' && (
        <div className="card">
          <h2>
            {languageLabel(lang, true)}: {levelLabel(threshold)}
          </h2>
          <p>{t('placement.result', { level: threshold.toFixed(1) })}</p>
          <div className="answers">
            <button className="good" onClick={onDone}>
              {t('placement.done')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
