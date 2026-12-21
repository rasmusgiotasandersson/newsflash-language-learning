import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db, needsTranslation, updateSettings, type Article, type Settings } from '../lib/db';
import { findForm, isLemma, itemKey, lookUp, setStatus } from '../lib/glossary';
import { statusLabel } from '../lib/labels';
import { formatDate, languageLabel, posLabel, t } from '../i18n';
import { formOf, type ParaAnalysis } from '../lib/markup';
import { fillPronunciations } from '../lib/pronunciation';
import { fetchTopStory } from '../lib/sources';
import { sentences, speak, stop, useVoice } from '../lib/speech';
import { analyzeArticle, carryOver, FORMAT } from '../lib/translate';
import { Pronunciation, SpeakerIcon } from './Speak';

interface Highlight {
  para: number;
  /** Source unit numbers that are lit. */
  ids: number[];
  pinned: boolean;
}

const autoFetched = new Set<string>();

/** How long the pointer stays on a word before hovering counts as looking it up. */
const DWELL_MS = 600;

export function Reader({ settings }: { settings: Settings }) {
  const lang = settings.activeLearning;
  const known = settings.activeKnown;
  const articles = useLiveQuery(() => db.articles.where('lang').equals(lang).sortBy('fetchedAt'), [lang]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [storyIndex, setStoryIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const article = articles?.find((a) => a.id === selectedId) ?? articles?.at(-1);

  const load = useCallback(
    async (index: number) => {
      setBusy(true);
      setError(null);
      try {
        const fetched = await fetchTopStory(lang, index);
        // When the publisher has changed the text since it was stored, the paragraphs that stayed the same keep
        // their translations, and only the changed ones are translated again.
        const stored = await db.articles.get(fetched.url);
        const changed = JSON.stringify(stored?.paragraphs) !== JSON.stringify(fetched.paragraphs);
        if (!stored || changed) {
          const analyses = stored ? carryOver(stored, fetched.paragraphs) : {};
          await db.articles.put({ ...fetched, id: fetched.url, lang, fetchedAt: stored?.fetchedAt ?? Date.now(), analyses });
        }
        setSelectedId(fetched.url);
        setStoryIndex(index);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [lang],
  );

  // Fetch the day's top story once each time the app opens (per language).
  useEffect(() => {
    if (autoFetched.has(lang)) return;
    autoFetched.add(lang);
    setSelectedId(null);
    void load(0);
  }, [lang, load]);

  const analysis = article?.analyses[known];

  // Words met before translations carried their pronunciation, or whose line left it out, get it now.
  useEffect(() => {
    if (analysis?.status === 'done') void fillPronunciations(lang, known);
  }, [lang, analysis?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Translate whatever is missing into the current known language. After a failure, try again once when the
  // translation settings change or the app is opened again; otherwise wait for Retry.
  const config = [settings.provider, settings.apiKey, settings.model, settings.claudeModel].join('|');
  const triedWith = useRef<string | null>(null);
  useEffect(() => {
    if (!article || (analysis?.status === 'done' && analysis.format === FORMAT)) return;
    if (analysis?.status === 'error' && triedWith.current === `${article.id}|${known}|${config}`) return;
    triedWith.current = `${article.id}|${known}|${config}`;
    void analyzeArticle(article.id, known);
  }, [article?.id, known, analysis?.status, config]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="reader">
      <div className="toolbar">
        <button onClick={() => load(0)} disabled={busy}>
          {t('reader.topStory')}
        </button>
        <button onClick={() => load(storyIndex + 1)} disabled={busy}>
          {t('reader.nextStory')}
        </button>
        {articles && articles.length > 1 && (
          <select aria-label={t('reader.articlesRead')} value={article?.id ?? ''} onChange={(e) => setSelectedId(e.target.value)}>
            {[...articles].reverse().map((a) => (
              <option key={a.id} value={a.id}>
                {formatDate(a.fetchedAt)} · {a.title.slice(0, 60)}
              </option>
            ))}
          </select>
        )}
        {busy && <span className="muted">{t('reader.fetching')}</span>}
      </div>
      {error && <p className="error">{error}</p>}
      {article && <ArticleView article={article} known={known} rate={settings.speechRate} />}
    </div>
  );
}

/** A stretch of a paragraph being read aloud. */
interface Span {
  para: number;
  start: number;
  end: number;
}

function ArticleView({ article, known, rate }: { article: Article; known: string; rate: number }) {
  const [hl, setHl] = useState<Highlight | null>(null);
  const [reading, setReading] = useState<Span | null>(null);
  const analysis = article.analyses[known];
  const done = analysis?.paras.filter(Boolean).length ?? 0;

  const looked = useRef(new Set<string>());
  const dwell = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    setHl(null);
    looked.current.clear();
    return () => clearTimeout(dwell.current);
  }, [article.id, known]);

  /** Adds the units to the glossary, once per stretch of text while the article is open. */
  const look = (para: number, ids: number[]) => {
    const key = `${para}:${ids.join()}`;
    const p = analysis?.paras[para];
    if (looked.current.has(key) || !p) return;
    looked.current.add(key);
    void lookUp(article, p, ids, known);
  };

  // Hovering counts as a lookup only once the pointer has stayed for a moment, so passing over text adds nothing.
  const hover = (para: number, ids: number[]) => {
    setHl((h) => (h?.pinned ? h : { para, ids, pinned: false }));
    clearTimeout(dwell.current);
    dwell.current = setTimeout(() => look(para, ids), DWELL_MS);
  };
  const leave = () => {
    clearTimeout(dwell.current);
    setHl((h) => (h?.pinned ? h : null));
  };
  const pin = (para: number, ids: number[]) => {
    clearTimeout(dwell.current);
    const unpin = hl?.pinned && hl.para === para && hl.ids.join() === ids.join();
    setHl(unpin ? null : { para, ids, pinned: true });
    if (!unpin) look(para, ids);
  };

  return (
    <article className="article">
      <p className="meta">
        <a href={article.url} target="_blank" rel="noreferrer">
          {article.source}
        </a>
        <ReadAloud article={article} rate={rate} onSentence={setReading} />
        {analysis?.status === 'pending' && (
          <span className="muted">
            {' '}
            · {t('reader.translating', { done, total: article.paragraphs.length })}
            <Elapsed since={analysis.startedAt} />
          </span>
        )}
      </p>
      <p className="muted reading-hint">{t('reader.stopAnywhere')}</p>
      {analysis?.status === 'error' && (
        <p className="notice error-notice">
          {t('reader.failed', { error: analysis.error ?? '' })}{' '}
          <button className="link" onClick={() => analyzeArticle(article.id, known)}>
            {t('reader.retry')}
          </button>
        </p>
      )}
      {article.paragraphs.map((p, i) => {
        const para = analysis?.paras[i] ?? null;
        const lit = hl?.para === i ? hl.ids : [];
        const read = reading?.para === i ? reading : null;
        return (
          <div key={i} data-para={i} className={`row ${i === 0 ? 'title' : p.kind === 'h' ? 'heading' : p.kind}`}>
            <div className="src" lang={article.lang}>
              {para ? (
                <SourceText para={para} lit={lit} reading={read} onHover={(ids) => hover(i, ids)} onLeave={leave} onPin={(ids) => pin(i, ids)} />
              ) : read ? (
                <>
                  {p.text.slice(0, read.start)}
                  <span className="reading">{p.text.slice(read.start, read.end)}</span>
                  {p.text.slice(read.end)}
                </>
              ) : (
                p.text
              )}
            </div>
            <div className="tgt" lang={known}>
              {para ? (
                <>
                  <TargetText para={para} lit={lit} onHover={(ids) => hover(i, ids)} onLeave={leave} onPin={(ids) => pin(i, ids)} />
                  {para.partial && <span className="cursor" />}
                </>
              ) : (
                needsTranslation(p) && <span className={`placeholder ${analysis?.status === 'error' ? 'stopped' : ''}`} />
              )}
            </div>
          </div>
        );
      })}
      {hl && analysis?.paras[hl.para] && (
        <InfoBar lang={article.lang} known={known} para={analysis.paras[hl.para]!} ids={hl.ids} pinned={hl.pinned} rate={rate} onClose={() => setHl(null)} />
      )}
    </article>
  );
}

/** Seconds since `since`, updated every second. */
function Elapsed({ since }: { since?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!since) return null;
  return <> · {Math.max(0, Math.round((now - since) / 1000))} s</>;
}

const SPEEDS = [0.5, 0.75, 1, 1.25];

/**
 * Reads the article aloud with the device's voice, a sentence at a time, lighting up the sentence being
 * read. Pausing stops the sentence and resuming starts it again; the speed is kept in settings.
 */
function ReadAloud({ article, rate, onSentence }: { article: Article; rate: number; onSentence: (s: Span | null) => void }) {
  const voice = useVoice(article.lang);
  const list = useMemo(
    () => article.paragraphs.flatMap((p, para) => (p.kind === 'byline' ? [] : sentences(p.text, article.lang).map((s) => ({ ...s, para })))),
    [article],
  );
  const [pos, setPos] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  const play = useCallback(
    function play(i: number, speed = rate) {
      if (!voice || i >= list.length) {
        setPos(null);
        setPlaying(false);
        return;
      }
      speak(
        list[i].text,
        voice,
        speed,
        () => play(i + 1, speed),
        () => setPlaying(false),
      );
      setPos(i);
      setPlaying(true);
    },
    [voice, list, rate],
  );

  useEffect(() => () => stop(), [article.id]);

  useEffect(() => {
    const s = pos === null ? null : list[pos];
    onSentence(s ? { para: s.para, start: s.start, end: s.end } : null);
    if (s) document.querySelector(`[data-para="${s.para}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [pos, list, onSentence]);

  if (!voice) return <span className="muted">{t('reader.noVoice', { language: languageLabel(article.lang) })}</span>;
  return (
    <span className="player">
      {playing ? (
        <button
          onClick={() => {
            stop();
            setPlaying(false);
          }}
        >
          {t('reader.pause')}
        </button>
      ) : (
        <button onClick={() => play(pos ?? 0)}>
          <SpeakerIcon /> {pos === null ? t('reader.readAloud') : t('reader.resume')}
        </button>
      )}
      {pos !== null && (
        <button
          onClick={() => {
            stop();
            setPlaying(false);
            setPos(null);
          }}
        >
          {t('reader.stop')}
        </button>
      )}
      <select aria-label={t('reader.speed')} value={rate} 
        onChange={(e) => {
          const speed = Number(e.target.value);
          void updateSettings({ speechRate: speed });
          // A new speed applies from the current sentence on.
          if (playing && pos !== null) play(pos, speed);
        }}
      >
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}×
          </option>
        ))}
      </select>
    </span>
  );
}

interface TextProps {
  para: ParaAnalysis;
  lit: number[];
  /** The sentence being read aloud, as offsets in the paragraph. */
  reading?: Span | null;
  onHover: (ids: number[]) => void;
  onLeave: () => void;
  onPin: (ids: number[]) => void;
}

function SourceText({ para, lit, reading, onHover, onLeave, onPin }: TextProps) {
  const starts = [0];
  for (const s of para.src) starts.push(starts.at(-1)! + s.t.length);
  return (
    <>
      {para.src.map((s, k) => {
        const start = starts[k];
        const read = reading && start < reading.end && start + s.t.length > reading.start ? 'reading' : '';
        return s.u === undefined ? (
          read ? (
            <span key={k} className={read}>
              {s.t}
            </span>
          ) : (
            s.t
          )
        ) : (
          <span
            key={k}
            className={`unit ${lit.includes(s.u) ? 'lit' : ''} ${read}`}
            onMouseEnter={() => onHover([s.u!])}
            onMouseLeave={onLeave}
            onClick={() => onPin([s.u!])}
          >
            {s.t}
          </span>
        );
      })}
    </>
  );
}

function TargetText({ para, lit, onHover, onLeave, onPin }: TextProps) {
  return (
    <>
      {para.tgt.map((s, k) =>
        !s.u?.length ? (
          s.t
        ) : (
          <span
            key={k}
            className={`unit ${s.u.some((u) => lit.includes(u)) ? 'lit' : ''}`}
            onMouseEnter={() => onHover(s.u!)}
            onMouseLeave={onLeave}
            onClick={() => onPin(s.u!)}
          >
            {s.t}
          </span>
        ),
      )}
    </>
  );
}

function InfoBar({
  lang,
  known,
  para,
  ids,
  pinned,
  rate,
  onClose,
}: {
  lang: string;
  known: string;
  para: ParaAnalysis;
  ids: number[];
  pinned: boolean;
  rate: number;
  onClose: () => void;
}) {
  const lines = ids
    .map((id) => ({ id, g: para.gloss[id] }))
    .filter(({ g }, i, all) => g && all.findIndex((x) => x.g?.lemma === g.lemma) === i)
    .map(({ id, g }) => ({ g: g!, form: formOf(para.src, id) }));
  const keys = lines.map(({ g }) => itemKey(lang, g.lemma));
  const items = useLiveQuery(() => db.items.bulkGet(keys), [keys.join()]);
  if (!lines.length) return null;
  return (
    <div className={`infobar ${pinned ? 'pinned' : ''}`}>
      {lines.map(({ g, form }, i) => {
        const item = items?.[i];
        const lemma = <Pronunciation text={g.lemma} ipa={g.ipa ?? item?.ipa} lang={lang} rate={rate} />;
        const asLemma = !form || isLemma(form, g.lemma);
        // A number is shown as written, with how it is read here: the lemma, or for an older translation,
        // the reading filled in on the glossary item.
        const inDigits = /\d/.test(g.lemma);
        const spoken = g.pos === 'num' ? (inDigits ? item?.spoken : g.lemma) : undefined;
        return (
          <div key={g.lemma} className="gloss">
            <div>
              {g.pos === 'num' ? (
                <>
                  <strong lang={lang}>{form || g.lemma}</strong>{' '}
                  <Pronunciation
                    text={spoken ?? form ?? g.lemma}
                    ipa={g.formIpa ?? (inDigits ? item?.ipa : findForm(item, form)?.ipa ?? g.ipa)}
                    lang={lang}
                    rate={rate}
                  />
                  {spoken && (
                    <span className="base">
                      <span className="muted">{t('reader.readAs')}</span> <span lang={lang}>{spoken}</span>
                    </span>
                  )}
                </>
              ) : asLemma ? (
                <>
                  <strong lang={lang}>{g.lemma}</strong> {lemma}
                </>
              ) : (
                <>
                  <strong lang={lang}>{form}</strong>{' '}
                  <Pronunciation text={form} ipa={g.formIpa ?? findForm(item, form)?.ipa} lang={lang} rate={rate} />
                  {(g.grammar ?? findForm(item, form)?.grammar?.[known]) && (
                    <span className="muted grammar"> {g.grammar ?? findForm(item, form)?.grammar?.[known]}</span>
                  )}
                  <span className="base">
                    <span className="muted">{t('reader.baseForm')}</span> <span lang={lang}>{g.lemma}</span> {lemma}
                  </span>
                </>
              )}
            </div>
            <div>
              <span className="muted">{posLabel(g.pos)}</span> — {g.meaning}
            </div>
            {item && item.status !== 'ignored' && (
              <div className="actions">
                <span className="muted">{statusLabel(item.status)}</span>
                {item.status !== 'known' && <button onClick={() => setStatus(item.key, 'known')}>{t('reader.iKnowIt')}</button>}
                {item.status === 'known' && <button onClick={() => setStatus(item.key, item.card ? 'learning' : 'new')}>{t('reader.practiseIt')}</button>}
              </div>
            )}
          </div>
        );
      })}
      {pinned && (
        <button className="close" aria-label={t('close')} onClick={onClose}>
          ×
        </button>
      )}
    </div>
  );
}
