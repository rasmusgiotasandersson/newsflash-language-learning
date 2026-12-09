/**
 * The interface's language: the language the reader translates into, so the app speaks the language they
 * know best. Texts missing in a language fall back to English.
 */
import { Fragment, createElement, type ReactNode } from 'react';
import { da } from './da';
import { de } from './de';
import { en, type Strings } from './en';
import { es } from './es';
import { fi } from './fi';
import { fr } from './fr';
import { it } from './it';
import { nb } from './nb';
import { nl } from './nl';
import { pl } from './pl';
import { pt } from './pt';
import { sv } from './sv';

/** A language's texts: every key of the English, and _few and _many plural forms where its grammar has them. */
export type Dictionary = Strings & Record<string, string>;
type Key = keyof Strings;
type PluralKey = Key extends infer K ? (K extends `${infer B}_other` ? B : never) : never;

const DICTIONARIES: Record<string, Dictionary> = { en, sv, da, nb, fi, de, fr, nl, es, it, pt, pl };

let lang = 'en';

/** Sets the interface language; the app calls it with the reader's current known language. */
export function setUiLanguage(code: string) {
  lang = DICTIONARIES[code] ? code : 'en';
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.title = t('brand');
  }
}

export const uiLanguage = () => lang;

const lookup = (key: string): string => DICTIONARIES[lang][key] ?? (en as Record<string, string>)[key] ?? key;

const fill = (text: string, vars: Record<string, string | number> = {}) =>
  text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));

/** The text for `key` in the interface language, with {name} filled in from `vars`. */
export const t = (key: Key, vars?: Record<string, string | number>) => fill(lookup(key), vars);

/** A text that depends on a count `n`, in the plural form the language uses for it. */
export function tn(key: PluralKey, n: number, vars?: Record<string, string | number>) {
  const form = new Intl.PluralRules(lang).select(n);
  const text = DICTIONARIES[lang][`${key}_${form}`] ?? lookup(`${key}_other`);
  return fill(text, { n, ...vars });
}

/** Like t, with {name} filled in by React elements, such as a link or a button inside a sentence. */
export function tx(key: Key, parts: Record<string, ReactNode>): ReactNode {
  return createElement(
    Fragment,
    null,
    ...lookup(key)
      .split(/(\{\w+\})/)
      .map((piece, i) => {
        const name = piece.match(/^\{(\w+)\}$/)?.[1];
        return createElement(Fragment, { key: i }, name && name in parts ? parts[name] : piece);
      }),
  );
}

/** A language's name in the interface language, such as "tyska" for German in Swedish. */
export function languageLabel(code: string, capitalize = false): string {
  let name = code;
  try {
    name = new Intl.DisplayNames([lang], { type: 'language' }).of(code) ?? code;
  } catch {
    // An unknown code is shown as it is.
  }
  return capitalize ? name.charAt(0).toLocaleUpperCase(lang) + name.slice(1) : name;
}

/** A part of speech as the model writes it (noun, verb, …), in the interface language. */
export const posLabel = (pos: string) => (`pos.${pos}` in en ? t(`pos.${pos}` as Key) : pos);

export const formatDate = (ms: number) => new Date(ms).toLocaleDateString(lang);
