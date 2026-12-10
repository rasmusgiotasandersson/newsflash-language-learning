import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db, type ItemStatus, type Settings } from '../lib/db';
import { setStatus } from '../lib/glossary';
import { statusLabel } from '../lib/labels';
import { formatDate, posLabel, t, tn } from '../i18n';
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
        !i.of &&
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
        <input type="search" placeholder={t('glossary.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label={t('glossary.filter')} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">{t('glossary.all')}</option>
          <option value="new">{statusLabel('new')}</option>
          <option value="learning">{statusLabel('learning')}</option>
          <option value="known">{statusLabel('known')}</option>
          <option value="ignored">{t('glossary.namesNumbers')}</option>
        </select>
        <select aria-label={t('glossary.sort')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="recent">{t('glossary.recent')}</option>
          <option value="common">{t('glossary.common')}</option>
          <option value="alpha">{t('glossary.alpha')}</option>
        </select>
        <span className="muted">{tn('glossary.words', shown.length)}</span>
      </div>
      <ul className="entries">
        {shown.slice(0, limit).map((i) => (
          <li key={i.key}>
            <div className="head">
              <strong lang={lang}>{i.lemma}</strong> <Pronunciation text={i.lemma} ipa={i.ipa} lang={lang} rate={settings.speechRate} />{' '}
              <span className="muted">{posLabel(i.pos)}</span>
            </div>
            <div className="meaning">
              {i.spoken && (
                <span lang={lang}>
                  <span className="muted">{t('reader.readAs')}</span> {i.spoken}
                  {' · '}
                </span>
              )}
              {i.meanings[known] ?? Object.values(i.meanings)[0]}
            </div>
            {!!i.forms?.length && (
              <div className="forms">
                <span className="muted">{t('glossary.forms')}</span>{' '}
                {i.forms.map((f) => (
                  <span key={f.text} className="form" lang={lang}>
                    {f.text} <Pronunciation text={f.text} ipa={f.ipa} lang={lang} rate={settings.speechRate} />
                    {f.grammar?.[known] && <span className="muted grammar"> {f.grammar[known]}</span>}
                  </span>
                ))}
              </div>
            )}
            <div className="side">
              <select aria-label={t('glossary.statusOf', { word: i.lemma })} value={i.status} onChange={(e) => setStatus(i.key, e.target.value as ItemStatus)}>
                {(['new', 'learning', 'known', 'ignored'] as ItemStatus[])
                  .filter((s) => s !== 'learning' || i.card)
                  .map((s) => (
                    <option key={s} value={s}>
                      {s === 'ignored' ? t('status.ignoredShort') : statusLabel(s)}
                    </option>
                  ))}
              </select>
              <span className="muted small">
                {tn('glossary.metIn', i.encounters)}
                {i.due && i.status === 'learning' ? ` · ${t('glossary.next', { date: formatDate(i.due) })}` : ''}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {shown.length > limit && <button onClick={() => setLimit(limit + PAGE)}>{t('glossary.more')}</button>}
    </div>
  );
}
