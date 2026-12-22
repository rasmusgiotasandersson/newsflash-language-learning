# #16 Read the percent sign with its number

Scope: project

A number with a percent sign, such as "55%" or "55 %", is one word: it lights up as a whole, and its reading, pronunciation and meaning include "percent" in each language ("cinquante-cinq pour cent", "femtiofem procent"). Today the sign counts as punctuation and only the number is read. The word splitting in `app/src/lib/markup.ts` and the translation prompt change; translations already stored stay as they are. Checked by tests and a sample translation.
