import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db, type ItemStatus, type Settings } from '../lib/db';
import { setStatus } from '../lib/glossary';
import { statusLabel } from '../lib/labels';
import { Pronunciation } from './Speak';

type Filter = 'all' | ItemStatus;
type Sort = 'recent' | 'common' | 'alpha';
const PAGE = 200;

export function Glossary({ settings }: { settings: Settings }) {
  const lang = settings.activeLearning;
  const known = settings.activeKnown;
  const items = useLiveQuery(() => db.items.where('lang').equals(lang).toArray(), [lang]);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('recent');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (items ?? []).filter(
      (i) =>
        (filter === 'all' || i.status === filter) &&
        (!q || i.lemma.toLowerCase().includes(q) || Object.values(i.meanings).some((m) => m.toLowerCase().includes(q))),
    );
    const by = {
      recent: (a: typeof list[0], b: typeof list[0]) => b.lastSeen - a.lastSeen,
      common: (a: typeof list[0], b: typeof list[0]) => b.zipf - a.zipf,
      alpha: (a: typeof list[0], b: typeof list[0]) => a.lemma.localeCompare(b.lemma, lang),
    }[sort];
    return list.sort(by);
  }, [items, filter, sort, query, lang]);

  return (
    <div className="glossary">
      <div className="toolbar">
        <input type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">All</option>
          <option value="new">Not practised yet</option>
          <option value="learning">Practising</option>
          <option value="known">Known</option>
          <option value="ignored">Names and numbers</option>
        </select>
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="recent">Recently met</option>
          <option value="common">Most common</option>
          <option value="alpha">A–Z</option>
        </select>
        <span className="muted">{shown.length} words</span>
      </div>
      <ul className="entries">
        {shown.slice(0, limit).map((i) => (
          <li key={i.key}>
            <div className="head">
              <strong lang={lang}>{i.lemma}</strong> <Pronunciation text={i.lemma} ipa={i.ipa} lang={lang} rate={settings.speechRate} />{' '}
              <span className="muted">{i.pos}</span>
            </div>
            <div className="meaning">
              {i.spoken && (
                <span lang={lang}>
                  <span className="muted">read as</span> {i.spoken}
                  {' · '}
                </span>
              )}
              {i.meanings[known] ?? Object.values(i.meanings)[0]}
            </div>
            {!!i.forms?.length && (
              <div className="forms">
                <span className="muted">Forms met:</span>{' '}
                {i.forms.map((f) => (
                  <span key={f.text} className="form" lang={lang}>
                    {f.text} <Pronunciation text={f.text} ipa={f.ipa} lang={lang} rate={settings.speechRate} />
                  </span>
                ))}
              </div>
            )}
            <div className="side">
              <select aria-label={`Status of ${i.lemma}`} value={i.status} onChange={(e) => setStatus(i.key, e.target.value as ItemStatus)}>
                {(['new', 'learning', 'known', 'ignored'] as ItemStatus[])
                  .filter((s) => s !== 'learning' || i.card)
                  .map((s) => (
                    <option key={s} value={s}>
                      {statusLabel(s).replace(' (name or number)', '')}
                    </option>
                  ))}
              </select>
              <span className="muted small">
                met in {i.encounters} {i.encounters === 1 ? 'article' : 'articles'}
                {i.due && i.status === 'learning' ? ` · next ${new Date(i.due).toLocaleDateString()}` : ''}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {shown.length > limit && <button onClick={() => setLimit(limit + PAGE)}>Show more</button>}
    </div>
  );
}
