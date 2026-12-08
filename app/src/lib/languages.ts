/** Languages the reader can know (translation targets). */
export const LANGUAGES: Record<string, string> = {
  en: 'English',
  sv: 'Swedish',
  da: 'Danish',
  nb: 'Norwegian',
  fi: 'Finnish',
  de: 'German',
  fr: 'French',
  nl: 'Dutch',
  es: 'Spanish',
  it: 'Italian',
  pt: 'Portuguese',
  pl: 'Polish',
};

/** Languages that can be learned: those with a news source that allows direct fetching (see sources.ts). */
export const LEARNABLE = ['de', 'fr'];

export const languageName = (code: string) => LANGUAGES[code] ?? code;
