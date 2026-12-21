import { useEffect, useState } from 'react';
import { exportData, importData, updateSettings, type Settings } from '../lib/db';
import { KNOWN, LEARNABLE } from '../lib/languages';
import { languageLabel, t, tx } from '../i18n';
import { levelLabel } from '../lib/labels';
import { CLAUDE_CODE_AVAILABLE, claudeCodeStatus, type ClaudeCodeStatus } from '../lib/model';

/**
 * Suggested models, with what two articles a day cost a month, as measured in the translation benchmark of
 * December 2026 (see translation-benchmark.md in the repository).
 */
const MODELS: { id: string; name: string; note?: 'settings.recommended' | 'settings.weakerOutsideEnglish' | 'settings.highlightsWrong'; price: string }[] = [
  { id: 'deepseek/deepseek-v4.1-flash-1017', name: 'DeepSeek V4.1 Flash', note: 'settings.recommended', price: '$0.40' },
  { id: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', note: 'settings.weakerOutsideEnglish', price: '$0.50' },
  { id: 'openai/gpt-6-luna', name: 'GPT-6 Luna', note: 'settings.highlightsWrong', price: '$0.50' },
  { id: 'anthropic/claude-sonnet-5.5', name: 'Claude Sonnet 5.5', price: '$11' },
];

const modelLabel = (m: (typeof MODELS)[number]) => [m.name, m.note && t(m.note), t('settings.perMonth', { price: m.price })].filter(Boolean).join(' · ');

export function SettingsView({ settings, ready, onPlacement }: { settings: Settings; ready: boolean; onPlacement: (lang: string) => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const custom = !MODELS.some((m) => m.id === settings.model);
  const [cc, setCc] = useState<ClaudeCodeStatus | null>(null);
  const useClaudeCode = CLAUDE_CODE_AVAILABLE && settings.provider === 'claude-code';

  useEffect(() => {
    if (useClaudeCode) void claudeCodeStatus().then(setCc);
  }, [useClaudeCode]);

  const toggle = (list: 'knownLangs' | 'learningLangs', code: string) =>
    updateSettings((s) => {
      const next = s[list].includes(code) ? s[list].filter((c) => c !== code) : [...s[list], code];
      const active = list === 'knownLangs' ? 'activeKnown' : 'activeLearning';
      return { [list]: next, [active]: next.includes(s[active]) ? s[active] : (next[0] ?? '') };
    });

  const download = async () => {
    const blob = new Blob([JSON.stringify(await exportData())], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `language-learning-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const upload = async (file: File) => {
    try {
      await importData(JSON.parse(await file.text()));
      setMessage(t('settings.imported'));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="settings">
      {!ready && (
        <p className="notice">{useClaudeCode ? t('settings.setupClaude') : t('settings.setupOpenRouter')}</p>
      )}

      {CLAUDE_CODE_AVAILABLE && (
        <section>
          <h2>{t('settings.service')}</h2>
          <div className="checks">
            <label className="check">
              <input type="radio" name="provider" checked={settings.provider === 'claude-code'} onChange={() => updateSettings({ provider: 'claude-code', providerChosen: true })} />
              {t('settings.claudeCode')}
            </label>
            <label className="check">
              <input type="radio" name="provider" checked={settings.provider === 'openrouter'} onChange={() => updateSettings({ provider: 'openrouter', providerChosen: true })} />
              OpenRouter
            </label>
          </div>
          <p className="muted small">{t('settings.claudeCodeNote')}</p>
        </section>
      )}

      {useClaudeCode && (
        <section>
          <h2>Claude Code</h2>
          {cc && !cc.available && <p className="error small">{t('settings.ccNotFound')}</p>}
          {cc?.available && !cc.loggedIn && (
            <p className="error small">
              {tx('settings.ccNotSignedIn', {
                command: <code>claude auth login</code>,
                checkAgain: (
                  <button className="link" onClick={() => claudeCodeStatus().then(setCc)}>
                    {t('settings.checkAgain')}
                  </button>
                ),
              })}
            </p>
          )}
          {cc?.loggedIn && <p className="muted small">{cc.detail ? t('settings.signedInAs', { detail: cc.detail }) : t('settings.signedIn')}</p>}
          <label>
            {t('settings.model')}
            <select value={settings.claudeModel} onChange={(e) => updateSettings({ claudeModel: e.target.value })}>
              <option value="opus">{t('settings.opus')}</option>
              <option value="sonnet">{t('settings.sonnet')}</option>
              <option value="haiku">{t('settings.haiku')}</option>
            </select>
          </label>
        </section>
      )}

      {!useClaudeCode && (
      <section>
        <h2>OpenRouter</h2>
        <label>
          {t('settings.key')}
          <input
            type="password"
            autoComplete="off"
            placeholder="sk-or-…"
            value={settings.apiKey}
            onChange={(e) => updateSettings({ apiKey: e.target.value })}
          />
        </label>
        <p className="muted small">
          {tx('settings.keyNote', {
            link: (
              <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
                openrouter.ai/keys
              </a>
            ),
            spent: '$' + settings.spend.toFixed(3),
          })}
        </p>
        <p className="muted small">
          {tx('settings.keyGuide', {
            link: (
              <a href="guide.html" target="_blank" rel="noreferrer">
                {t('settings.keyGuideLink')}
              </a>
            ),
          })}
        </p>
        <label>
          {t('settings.model')}
          <select value={custom ? 'custom' : settings.model} onChange={(e) => e.target.value !== 'custom' && updateSettings({ model: e.target.value })}>
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {modelLabel(m)}
              </option>
            ))}
            <option value="custom">{t('settings.other')}</option>
          </select>
        </label>
        {custom && (
          <label>
            {t('settings.modelId')}
            <input value={settings.model} onChange={(e) => updateSettings({ model: e.target.value })} placeholder="provider/model" />
          </label>
        )}
      </section>
      )}

      <section>
        <h2>{t('settings.learning')}</h2>
        <div className="checks">
          {LEARNABLE.map((code) => (
            <label key={code} className="check">
              <input type="checkbox" checked={settings.learningLangs.includes(code)} onChange={() => toggle('learningLangs', code)} />
              {languageLabel(code, true)}
            </label>
          ))}
        </div>
        <p className="muted small">{t('settings.learnableNote')}</p>
        {settings.learningLangs.map((code) => {
          const p = settings.placement[code];
          return (
            <p key={code} className="small">
              {languageLabel(code, true)}: {p ? t('settings.level', { level: levelLabel(p.threshold), threshold: p.threshold.toFixed(1) }) : t('settings.noTest')}{' '}
              <button className="link" disabled={!useClaudeCode && !settings.apiKey} onClick={() => onPlacement(code)}>
                {p ? t('settings.retake') : t('settings.take')}
              </button>
            </p>
          );
        })}
      </section>

      <section>
        <h2>{t('settings.known')}</h2>
        <div className="checks">
          {KNOWN.map((code) => (
            <label key={code} className="check">
              <input type="checkbox" checked={settings.knownLangs.includes(code)} onChange={() => toggle('knownLangs', code)} />
              {languageLabel(code, true)}
            </label>
          ))}
        </div>
        <p className="muted small">{t('settings.knownNote')}</p>
      </section>

      <section>
        <h2>{t('settings.practice')}</h2>
        <label>
          {t('settings.newPerDay')}
          <input
            type="number"
            min={0}
            max={200}
            value={settings.newPerDay}
            onChange={(e) => updateSettings({ newPerDay: Math.max(0, Number(e.target.value) || 0) })}
          />
        </label>
      </section>

      <section>
        <h2>{t('settings.data')}</h2>
        <p className="muted small">{t('settings.dataNote')}</p>
        <div className="row-buttons">
          <button onClick={download}>{t('settings.export')}</button>
          <label className="button">
            {t('settings.import')}
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
        </div>
        {message && <p className="small">{message}</p>}
      </section>
    </div>
  );
}
