import { useRef, useState } from 'react';
import { updateSettings, type Settings } from '../lib/db';
import { applyThreshold } from '../lib/glossary';
import { levelLabel } from '../lib/labels';
import { languageName } from '../lib/languages';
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
      const words = await generateWords(settings.model, lang, settings.activeKnown);
      if (words.length < TRIALS) throw new Error('The word list came back too short. Try again.');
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

  const name = languageName(lang);
  return (
    <div className="placement">
      {phase === 'intro' && (
        <div className="card">
          <h2>Level test: {name}</h2>
          <p>
            You'll see {TRIALS} {name} words, one at a time, getting rarer or more common depending on your answers. Think of what each means, turn
            it, and say honestly whether you knew it. Words at about your level and more common ones will then count as known, so practice starts
            where you are. Your practice keeps adjusting this afterwards.
          </p>
          {error && <p className="error">{error}</p>}
          <div className="answers">
            <button onClick={onDone}>Cancel</button>
            <button onClick={() => finish(7.5)}>Skip: I'm a beginner</button>
            <button className="good" onClick={start}>
              Start
            </button>
          </div>
        </div>
      )}
      {phase === 'loading' && <p className="muted">Preparing words…</p>}
      {phase === 'testing' && word && (
        <>
          <p className="muted counts">
            {asked + 1} of {TRIALS}
          </p>
          <div className="card" onClick={() => setRevealed(true)}>
            <div className="lemma" lang={lang}>
              {word.word}
            </div>
            {revealed ? <div className="meaning">{word.meaning}</div> : <button className="flip">Show</button>}
          </div>
          {revealed && (
            <div className="answers">
              <button className="again" onClick={() => record(false)}>
                Didn't know it
              </button>
              <button className="good" onClick={() => record(true)}>
                Knew it
              </button>
            </div>
          )}
        </>
      )}
      {phase === 'result' && (
        <div className="card">
          <h2>{name}: {levelLabel(threshold)}</h2>
          <p>
            Words as common as frequency level {threshold.toFixed(1)} or more common now count as known. The scale runs from 7 (the most common words)
            down to 1 (very rare ones). You can mark any word for practice in the glossary or while reading.
          </p>
          <div className="answers">
            <button className="good" onClick={onDone}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
