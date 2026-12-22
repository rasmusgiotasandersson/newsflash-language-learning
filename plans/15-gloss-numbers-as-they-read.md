# #15 Gloss a number as it is read in the translated sentence

Scope: project

A number's meaning in the word card follows how it is read in the translation: a date in French such as "22 décembre" keeps "vingt-deux" as its French reading, and its Swedish meaning is the ordinal "tjugoandra". Today the meaning comes out as the cardinal "tjugotvå". The change is one instruction in the translation prompt, `app/src/lib/translate.ts`, and applies to translations made from then on. Checked by the typecheck, the tests and, where a model can be reached, a sample translation of the sentence.
