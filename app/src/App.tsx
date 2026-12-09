import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Glossary } from './components/Glossary';
import { PlacementTest } from './components/PlacementTest';
import { Practice } from './components/Practice';
import { Reader } from './components/Reader';
import { SettingsView } from './components/SettingsView';
import { getSettings, updateSettings } from './lib/db';
import { languageLabel, setUiLanguage, t } from './i18n';

type Tab = 'read' | 'practice' | 'glossary' | 'settings';
const TABS: Tab[] = ['read', 'practice', 'glossary', 'settings'];

export default function App() {
  const settings = useLiveQuery(getSettings, []);
  const [tab, setTab] = useState<Tab>('read');
  const [placementLang, setPlacementLang] = useState<string | null>(null);

  const ready = !!settings && (settings.provider === 'claude-code' || !!settings.apiKey) && !!settings.activeLearning;
  useEffect(() => {
    if (settings && !ready) setTab('settings');
  }, [settings, ready]);

  if (!settings) return null;
  // The interface speaks the language the reader translates into. Every view re-renders with the app, so a
  // change of language shows everywhere at once.
  setUiLanguage(settings.activeKnown);

  if (placementLang) {
    return (
      <div className="app">
        <PlacementTest lang={placementLang} settings={settings} onDone={() => setPlacementLang(null)} />
      </div>
    );
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">{t('brand')}</div>
        {ready && (
          <div className="pair">
            <select
              aria-label={t('header.learning')}
              value={settings.activeLearning}
              onChange={(e) => updateSettings({ activeLearning: e.target.value })}
            >
              {settings.learningLangs.map((l) => (
                <option key={l} value={l}>
                  {languageLabel(l, true)}
                </option>
              ))}
            </select>
            <span aria-hidden>→</span>
            <select
              aria-label={t('header.known')}
              value={settings.activeKnown}
              onChange={(e) => updateSettings({ activeKnown: e.target.value })}
            >
              {settings.knownLangs.map((l) => (
                <option key={l} value={l}>
                  {languageLabel(l, true)}
                </option>
              ))}
            </select>
          </div>
        )}
        <nav className="tabs">
          {TABS.map((id) => (
            <button key={id} className={tab === id ? 'active' : ''} disabled={!ready && id !== 'settings'} onClick={() => setTab(id)}>
              {t(`tab.${id}`)}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {tab === 'read' && ready && <Reader settings={settings} />}
        {tab === 'practice' && ready && <Practice settings={settings} onPlacement={setPlacementLang} />}
        {tab === 'glossary' && ready && <Glossary settings={settings} />}
        {tab === 'settings' && <SettingsView settings={settings} ready={ready} onPlacement={setPlacementLang} />}
      </main>
    </div>
  );
}
