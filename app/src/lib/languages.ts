/** Language names, in English, as the model's prompts name them. */
export const LANGUAGES: Record<string, string> = {
  en: 'English',
  sv: 'Swedish',
  de: 'German',
  fr: 'French',
  it: 'Italian',
};

/**
 * Languages the reader can know (translation targets and interface languages). Features are settled on
 * these before more are added; each new one needs a worked example in the translation prompt and a file of
 * interface texts.
 */
export const KNOWN = ['en', 'sv'];

/** Languages that can be learned: those with a news source that allows direct fetching (see sources.ts). */
export const LEARNABLE = ['de', 'fr', 'it'];

export const languageName = (code: string) => LANGUAGES[code] ?? code;
