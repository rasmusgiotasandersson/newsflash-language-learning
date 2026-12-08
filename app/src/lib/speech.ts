/**
 * Speech through the browser's own voices (the Web Speech API): free, on the device, no key and no server.
 * Which voices exist depends on the device; a language with no voice simply has no speech.
 */
import { useEffect, useState } from 'react';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

/** The device's voices for a language, best first: enhanced or premium voices, then on-device ones. */
export function voicesFor(lang: string): SpeechSynthesisVoice[] {
  if (!synth) return [];
  const score = (v: SpeechSynthesisVoice) =>
    (/premium|enhanced|natural|neural/i.test(v.name) ? 4 : 0) + (v.localService ? 2 : 0) + (v.default ? 1 : 0);
  return synth
    .getVoices()
    .filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang)
    .sort((a, b) => score(b) - score(a));
}

/** The best voice for a language, updated when the browser finishes loading its voices. */
export function useVoice(lang: string): SpeechSynthesisVoice | undefined {
  const [voice, setVoice] = useState(() => voicesFor(lang)[0]);
  useEffect(() => {
    if (!synth) return;
    const update = () => setVoice(voicesFor(lang)[0]);
    update();
    synth.addEventListener('voiceschanged', update);
    return () => synth.removeEventListener('voiceschanged', update);
  }, [lang]);
  return voice;
}

let current = 0;
let cutOff: (() => void) | undefined;

/**
 * Says `text`, cutting off anything being said. `onEnd` runs when it finishes on its own; `onCut` when it is
 * cut off by `stop` or another `speak`, such as a word's speaker button while the article is read aloud.
 */
export function speak(text: string, voice: SpeechSynthesisVoice, rate = 1, onEnd?: () => void, onCut?: () => void) {
  if (!synth) return;
  const id = ++current;
  const previous = cutOff;
  cutOff = onCut;
  synth.cancel();
  previous?.();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = rate;
  u.onend = () => {
    if (id !== current) return;
    cutOff = undefined;
    onEnd?.();
  };
  synth.speak(u);
}

/** Stops speaking. Pausing is done by stopping and starting the sentence again, which works in every browser. */
export function stop() {
  current++;
  const previous = cutOff;
  cutOff = undefined;
  synth?.cancel();
  previous?.();
}

/** Splits a paragraph into sentences, with their offsets, for reading aloud. */
export function sentences(text: string, lang: string): { start: number; end: number; text: string }[] {
  return [...new Intl.Segmenter(lang, { granularity: 'sentence' }).segment(text)]
    .map((s) => ({ start: s.index, end: s.index + s.segment.trimEnd().length, text: s.segment.trim() }))
    .filter((s) => /[\p{L}\p{N}]/u.test(s.text));
}
