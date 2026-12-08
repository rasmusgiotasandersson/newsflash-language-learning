import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { db, needsTranslation, type Article, type Settings } from '../lib/db';
import { itemKey, recordLookup, setStatus } from '../lib/glossary';
import { statusLabel } from '../lib/labels';
import type { ParaAnalysis } from '../lib/markup';
import { fetchTopStory } from '../lib/sources';
import { analyzeArticle, FORMAT } from '../lib/translate';

interface Highlight {
  para: number;
  /** Source unit numbers that are lit. */
  ids: number[];
  pinned: boolean;
}

const autoFetched = new Set<string>();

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
        // Keep an article that has a finished translation; refetch one that never finished.
        const stored = await db.articles.get(fetched.url);
        if (!stored || !Object.values(stored.analyses).some((a) => a.status === 'done')) {
          await db.articles.put({ ...fetched, id: fetched.url, lang, fetchedAt: stored?.fetchedAt ?? Date.now(), analyses: {} });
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

  // Translate whatever is missing into the current known language. After a failure, try again once when the
  // translation settings change or the app is opened again; otherwise wait for Retry.
  const analysis = article?.analyses[known];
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
          Top story
        </button>
        <button onClick={() => load(storyIndex + 1)} disabled={busy}>
          Next story
        </button>
        {articles && articles.length > 1 && (
          <select aria-label="Articles read" value={article?.id ?? ''} onChange={(e) => setSelectedId(e.target.value)}>
            {[...articles].reverse().map((a) => (
              <option key={a.id} value={a.id}>
                {new Date(a.fetchedAt).toLocaleDateString()} · {a.title.slice(0, 60)}
              </option>
            ))}
          </select>
        )}
        {busy && <span className="muted">Fetching…</span>}
      </div>
      {error && <p className="error">{error}</p>}
      {article && <ArticleView article={article} known={known} />}
    </div>
  );
}

function ArticleView({ article, known }: { article: Article; known: string }) {
  const [hl, setHl] = useState<Highlight | null>(null);
  const analysis = article.analyses[known];
  const done = analysis?.paras.filter(Boolean).length ?? 0;

  useEffect(() => setHl(null), [article.id, known]);

  const hover = (para: number, ids: number[]) => setHl((h) => (h?.pinned ? h : { para, ids, pinned: false }));
  const leave = () => setHl((h) => (h?.pinned ? h : null));
  const pin = (para: number, ids: number[]) => {
    setHl((h) => (h?.pinned && h.para === para && h.ids.join() === ids.join() ? null : { para, ids, pinned: true }));
    const gloss = analysis?.paras[para]?.gloss;
    for (const id of ids) {
      const g = gloss?.[id];
      if (g) void recordLookup(itemKey(article.lang, g.lemma));
    }
  };

  return (
    <article className="article">
      <p className="meta">
        <a href={article.url} target="_blank" rel="noreferrer">
          {article.source}
        </a>
        {analysis?.status === 'pending' && (
          <span className="muted">
            {' '}
            · translating {done}/{article.paragraphs.length}
            <Elapsed since={analysis.startedAt} />
          </span>
        )}
      </p>
      {analysis?.status === 'error' && (
        <p className="notice error-notice">
          Translation failed: {analysis.error}{' '}
          <button className="link" onClick={() => analyzeArticle(article.id, known)}>
            Retry
          </button>
        </p>
      )}
      {article.paragraphs.map((p, i) => {
        const para = analysis?.paras[i] ?? null;
        const lit = hl?.para === i ? hl.ids : [];
        return (
          <div key={i} className={`row ${i === 0 ? 'title' : p.kind === 'h' ? 'heading' : p.kind}`}>
            <div className="src" lang={article.lang}>
              {para ? <SourceText para={para} lit={lit} onHover={(ids) => hover(i, ids)} onLeave={leave} onPin={(ids) => pin(i, ids)} /> : p.text}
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
        <InfoBar lang={article.lang} para={analysis.paras[hl.para]!} ids={hl.ids} pinned={hl.pinned} onClose={() => setHl(null)} />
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

interface TextProps {
  para: ParaAnalysis;
  lit: number[];
  onHover: (ids: number[]) => void;
  onLeave: () => void;
  onPin: (ids: number[]) => void;
}

function SourceText({ para, lit, onHover, onLeave, onPin }: TextProps) {
  return (
    <>
      {para.src.map((s, k) =>
        s.u === undefined ? (
          s.t
        ) : (
          <span
            key={k}
            className={`unit ${lit.includes(s.u) ? 'lit' : ''}`}
            onMouseEnter={() => onHover([s.u!])}
            onMouseLeave={onLeave}
            onClick={() => onPin([s.u!])}
          >
            {s.t}
          </span>
        ),
      )}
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

function InfoBar({ lang, para, ids, pinned, onClose }: { lang: string; para: ParaAnalysis; ids: number[]; pinned: boolean; onClose: () => void }) {
  const lines = ids.map((id) => para.gloss[id]).filter((g, i, all) => g && all.findIndex((x) => x?.lemma === g.lemma) === i);
  const keys = lines.map((g) => itemKey(lang, g!.lemma));
  const items = useLiveQuery(() => db.items.bulkGet(keys), [keys.join()]);
  if (!lines.length) return null;
  return (
    <div className={`infobar ${pinned ? 'pinned' : ''}`}>
      {lines.map((g, i) => {
        const item = items?.[i];
        return (
          <div key={g!.lemma} className="gloss">
            <div>
              <strong lang={lang}>{g!.lemma}</strong> <span className="muted">{g!.pos}</span> — {g!.meaning}
            </div>
            {item && item.status !== 'ignored' && (
              <div className="actions">
                <span className="muted">{statusLabel(item.status)}</span>
                {item.status !== 'known' && <button onClick={() => setStatus(item.key, 'known')}>I know it</button>}
                {item.status === 'known' && <button onClick={() => setStatus(item.key, item.card ? 'learning' : 'new')}>Practise it</button>}
              </div>
            )}
          </div>
        );
      })}
      {pinned && (
        <button className="close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      )}
    </div>
  );
}
