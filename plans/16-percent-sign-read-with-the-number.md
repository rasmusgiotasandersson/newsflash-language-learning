# #16 Read the percent sign with its number

Scope: project

A number with a percent sign, such as "55%" or "55 %", is one word: it lights up as a whole, and its reading, pronunciation and meaning include "percent" in each language ("cinquante-cinq pour cent", "femtiofem procent"). Today the sign counts as punctuation and only the number is read. The word splitting in `app/src/lib/markup.ts` and the translation prompt change; translations already stored stay as they are. Checked by tests and a sample translation.

## Outcome

Done 2026-12-22. A percent or per mille sign, with or without a space before it, is now part of its number's word, and the translation prompt says that the reading, pronunciations and meaning include it. A sample through Claude Code (Sonnet) gave "cinquante-cinq pour cent" / "femtiofem procent" for "55%" and "soixante-douze pour cent" / "sjuttiotvå procent" for "72 %". Translations already stored keep the old word splitting, as the translation format number was left unchanged. Tests pass (37) and the build works. Other unit signs, such as € and °, are not covered.
