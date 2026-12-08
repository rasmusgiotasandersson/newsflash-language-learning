import { useEffect, useState } from 'react';
import { exportData, importData, updateSettings, type Settings } from '../lib/db';
import { LANGUAGES, LEARNABLE, languageName } from '../lib/languages';
import { levelLabel } from '../lib/labels';
import { CLAUDE_CODE_AVAILABLE, claudeCodeStatus, type ClaudeCodeStatus } from '../lib/model';

/**
 * Suggested models, with what two articles a day cost a month, as measured in the translation benchmark of
 * December 2026 (see translation-benchmark.md in the repository).
 */
const MODELS: [string, string][] = [
  ['deepseek/deepseek-v4.1-flash-1017', 'DeepSeek V4.1 Flash · recommended · about $0.40 a month'],
  ['anthropic/claude-haiku-5.5', 'Claude Haiku 5.5 · weaker outside English · about $0.50 a month'],
  ['openai/gpt-6-luna', 'GPT-6 Luna · highlights often wrong · about $0.50 a month'],
  ['anthropic/claude-sonnet-5.5', 'Claude Sonnet 5.5 · about $11 a month'],
];

export function SettingsView({ settings, ready, onPlacement }: { settings: Settings; ready: boolean; onPlacement: (lang: string) => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const custom = !MODELS.some(([id]) => id === settings.model);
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
      setMessage('Imported.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="settings">
      {!ready && (
        <p className="notice">
          To start, {useClaudeCode ? '' : 'add an OpenRouter key and '}pick a language to learn. The app runs in your browser: articles come
          straight from the publisher and are translated {useClaudeCode ? 'by Claude Code on this computer' : 'through OpenRouter on your key'}.
        </p>
      )}

      {CLAUDE_CODE_AVAILABLE && (
        <section>
          <h2>Translation service</h2>
          <div className="checks">
            <label className="check">
              <input type="radio" name="provider" checked={settings.provider === 'claude-code'} onChange={() => updateSettings({ provider: 'claude-code', providerChosen: true })} />
              Claude Code on this computer
            </label>
            <label className="check">
              <input type="radio" name="provider" checked={settings.provider === 'openrouter'} onChange={() => updateSettings({ provider: 'openrouter', providerChosen: true })} />
              OpenRouter
            </label>
          </div>
          <p className="muted small">
            Claude Code is offered only while the app runs locally (npm run dev). It uses your Claude subscription, with all of Claude Code's tools
            turned off.
          </p>
        </section>
      )}

      {useClaudeCode && (
        <section>
          <h2>Claude Code</h2>
          {cc && !cc.available && <p className="error small">Claude Code was not found on this computer.</p>}
          {cc?.available && !cc.loggedIn && (
            <p className="error small">
              Claude Code is not signed in. Run <code>claude auth login</code> in a terminal, then{' '}
              <button className="link" onClick={() => claudeCodeStatus().then(setCc)}>
                check again
              </button>
              .
            </p>
          )}
          {cc?.loggedIn && <p className="muted small">Signed in{cc.detail ? ` (${cc.detail})` : ''}.</p>}
          <label>
            Model
            <select value={settings.claudeModel} onChange={(e) => updateSettings({ claudeModel: e.target.value })}>
              <option value="opus">Opus: best, slowest (recommended)</option>
              <option value="sonnet">Sonnet: sometimes leaves paragraphs out</option>
              <option value="haiku">Haiku: fastest, weaker outside English</option>
            </select>
          </label>
        </section>
      )}

      {!useClaudeCode && (
      <section>
        <h2>OpenRouter</h2>
        <label>
          Key
          <input
            type="password"
            autoComplete="off"
            placeholder="sk-or-…"
            value={settings.apiKey}
            onChange={(e) => updateSettings({ apiKey: e.target.value })}
          />
        </label>
        <p className="muted small">
          Get one at <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">openrouter.ai/keys</a>. It is stored only in this
          browser. Spent so far through this app: ${settings.spend.toFixed(3)}.
        </p>
        <label>
          Model
          <select value={custom ? 'custom' : settings.model} onChange={(e) => e.target.value !== 'custom' && updateSettings({ model: e.target.value })}>
            {MODELS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
            <option value="custom">Other…</option>
          </select>
        </label>
        {custom && (
          <label>
            Model ID
            <input value={settings.model} onChange={(e) => updateSettings({ model: e.target.value })} placeholder="provider/model" />
          </label>
        )}
      </section>
      )}

      <section>
        <h2>Languages you're learning</h2>
        <div className="checks">
          {LEARNABLE.map((code) => (
            <label key={code} className="check">
              <input type="checkbox" checked={settings.learningLangs.includes(code)} onChange={() => toggle('learningLangs', code)} />
              {languageName(code)}
            </label>
          ))}
        </div>
        <p className="muted small">Only languages with a news source the app can fetch directly are offered.</p>
        {settings.learningLangs.map((code) => {
          const p = settings.placement[code];
          return (
            <p key={code} className="small">
              {languageName(code)}: {p ? `${levelLabel(p.threshold)} (frequency level ${p.threshold.toFixed(1)})` : 'no level test yet'}{' '}
              <button className="link" disabled={!useClaudeCode && !settings.apiKey} onClick={() => onPlacement(code)}>
                {p ? 'Retake level test' : 'Take level test'}
              </button>
            </p>
          );
        })}
      </section>

      <section>
        <h2>Languages you know</h2>
        <div className="checks">
          {Object.keys(LANGUAGES).map((code) => (
            <label key={code} className="check">
              <input type="checkbox" checked={settings.knownLangs.includes(code)} onChange={() => toggle('knownLangs', code)} />
              {languageName(code)}
            </label>
          ))}
        </div>
      </section>

      <section>
        <h2>Practice</h2>
        <label>
          New words a day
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
        <h2>Your data</h2>
        <p className="muted small">
          Everything stays in this browser. To move it to another device, export it here and import it there. The file holds your glossary and
          practice history, without your key.
        </p>
        <div className="row-buttons">
          <button onClick={download}>Export</button>
          <label className="button">
            Import
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
        </div>
        {message && <p className="small">{message}</p>}
      </section>
    </div>
  );
}
