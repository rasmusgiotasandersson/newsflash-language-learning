# #15 Gloss a number as it is read in the translated sentence

Scope: project

A number's meaning in the word card follows how it is read in the translation: a date in French such as "22 décembre" keeps "vingt-deux" as its French reading, and its Swedish meaning is the ordinal "tjugoandra". Today the meaning comes out as the cardinal "tjugotvå". The change is one instruction in the translation prompt, `app/src/lib/translate.ts`, and applies to translations made from then on. Checked by the typecheck, the tests and, where a model can be reached, a sample translation of the sentence.

## Outcome

Done 2026-12-22. The prompt's line about meanings now asks, for a number written in digits, for the number as the translation is read at that place. A sample run through Claude Code (Sonnet) of a French sentence with "mardi 22 décembre" gave the reading "vingt-deux" and the Swedish meaning "tjugoandra", while the ages 16 and 17 stayed "sexton" and "sjutton". The default OpenRouter model was not sampled. Translations already stored keep their old meaning: the translation format number was left as it is, so that no article is translated again at the reader's cost. Tests pass (36) and the build works.
