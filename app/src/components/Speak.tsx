import { t } from '../i18n';
import { speak, useVoice } from '../lib/speech';

export function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

/** A button that says `text` aloud, shown only when the device has a voice for the language. */
export function SpeakButton({ text, lang, rate = 1 }: { text: string; lang: string; rate?: number }) {
  const voice = useVoice(lang);
  if (!voice) return null;
  return (
    <button
      className="speak"
      aria-label={t('speak.label', { text })}
      title={t('speak.title')}
      onClick={(e) => {
        e.stopPropagation();
        speak(text, voice, rate);
      }}
    >
      <SpeakerIcon />
    </button>
  );
}

/** A word's pronunciation: its IPA spelling, when known, and a button to hear it. */
export function Pronunciation({ text, ipa, lang, rate }: { text: string; ipa?: string; lang: string; rate?: number }) {
  return (
    <>
      {ipa && <span className="ipa">{ipa}</span>}
      <SpeakButton text={text} lang={lang} rate={rate} />
    </>
  );
}
