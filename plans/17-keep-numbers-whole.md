# #17 Keep a number whole

Scope: project

A number written with spaces between its thousands, such as "1 000", is one word, and a number with a decimal comma, such as "3,1", is checked as a whole. Today "1 000" is two words, and the app reads only the "1" of a copied "3,1", so it moves that number's description to another "1" in the paragraph: the card on "1 000" showed "trois virgule un". The change is in `app/src/lib/markup.ts`; translations already stored stay as they are. Checked by a test of that sentence and a sample translation.
