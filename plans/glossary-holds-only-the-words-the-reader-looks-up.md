# The glossary holds only the words the reader looks up

Scope: project

## What this is about

Today every word and phrase in every article read goes into the glossary, and from there into flashcards, most common first. Rasmus wants the glossary to hold only the words and phrases the reader hovers over or taps to see the translation highlighted (Rasmus, 2026-12-20). The reasons given: practice then centres on words the reader actually needed help with and chose to look at. He also suggests this may remove the case for a level test at the start, though it could still be run now and then to check progress.

## What will change

- `ingestParagraph` in `app/src/lib/glossary.ts` no longer adds an item for every unit in a translated paragraph. The model's glossary lines (meaning, pronunciation, form, grammar) are still produced and kept with the article, so a lookup can add the item at once without another model call.
- A lookup (`recordLookup`, called from `Reader.tsx`) creates the item, with the sentence it was met in, its form and the form's card, if it does not exist yet.
- The scoring in `app/src/lib/scheduler.ts` keeps its signals, now read as "looked up recently", "looked up in several articles" and "looked up often".
- Level placement (`placement.ts`) no longer sorts newly met words into known or new, because nothing is added unlooked-for. What it still gives is the starting threshold for how common new cards may be. Whether the test stays at the start, becomes optional, or becomes a periodic check is Rasmus's call (below).
- [PROJECT.md](../PROJECT.md): "Glossary", "Flashcards", "Level placement" and "How the first version works" are rewritten to match. [DECISIONS.md](../DECISIONS.md) logs the call in the same commit as the change.

## Costs, to weigh

- **A reader who taps little learns little.** Words never looked up never reach practice, including ones the reader thinks they know and don't. The old design covered the most common words whether or not the reader asked. The new one trusts the reader's own judgement of what they need.
- **Empty at the start.** A new reader has no cards until they read and tap. That is the intended behaviour, and the practice screen needs a plain message for it.
- **Accidental hovers on a laptop.** Moving the mouse across text would add words. A phone tap is deliberate; hovering is not.

## Decided (Rasmus, 2026-12-20: "Do as you suggest", on the recommendations below)

## The four points, with the recommendation taken

1. **What counts as a lookup on a laptop.** I recommend a click, or a hover that stays on a word for about half a second, so passing over a word adds nothing. A tap on a phone counts at once. Plain hover alone would fill the glossary with accidents.
2. **Words already in the glossary.** Options: keep everything as it is; keep only words looked up before (the `lookups` count) or practised, and remove the rest; or keep all but mark the never-looked-up ones as not due. I recommend keeping what has been looked up or practised and removing the rest, since the rest was never asked for. Removal is not reversible without the article being translated again.
3. **The level test.** Options: remove it; keep it at the start but optional; or move it to "check my level" in Settings. With nothing added automatically it no longer sorts words, so I recommend making it a "check my level" action in Settings that sets how common new cards may be, and dropping it from the start.
4. **A word the reader already knows.** Looking one up and then marking it known still needs to be one tap, so the reader can look at a word without committing to practise it. I recommend the current "got it on first showing counts as known" rule stays.

## How it will be checked

- `npm test` and `npm run build` in `app/` pass, with tests for: a translated article adds no items; a lookup adds exactly the looked-up word and its form card; a second lookup of the same word adds nothing new.
- In the running app: read an article, tap two words, see exactly those two in the glossary and as new cards.

## Outcome

Done on branch `task/glossary-holds-only-the-words-the-reader-looks-up`.

- **Glossary** (`app/src/lib/glossary.ts`): translating an article no longer adds items; it only brings meanings and pronunciations up to date on items that exist. `lookUp` adds the looked-up unit with its sentence, its form and the form's practice card. The model's glossary lines are still kept with the article, so a lookup needs no extra model call.
- **Lookups** (`Reader.tsx`): a click or tap counts at once; a hover counts after the pointer has stayed 600 ms. Each stretch of text counts once while an article is open.
- **Existing data** (`db.ts`, database version 3): on first opening, items never looked up and never practised are deleted, with form cards never practised. Words marked as learning stay. Deleting cannot be undone without translating the articles again.
- **Level test**: no longer sorts words into known or new, so the start-up prompt in practice is gone. It stays in Settings as "Check my level", saves the level and changes nothing else. The first-answer nudge of the level is gone too, since nothing uses it.
- **Scoring** differs from the plan: the signals stay as they were, because a word looked up in several articles still says something.
- **Checked**: `npm test` (36 tests, 7 of them new) and `npm run build` pass. Not yet tried in the running app or on the phone.
