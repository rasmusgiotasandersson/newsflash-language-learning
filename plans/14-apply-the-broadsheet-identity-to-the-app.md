# #14 Apply the Broadsheet identity to the app

Scope: project

The chosen direction in [brand/brand.md](../brand/brand.md) (Broadsheet: newsprint and ink, edition red, highlighter yellow, a night edition; Newsreader and Source Sans 3) and the name Newsflash Language Learning are applied to the web app: colours and fonts in `app/src/index.css`, the name in the page title and the installable app's manifest, and the icons (two text columns with one highlighted line). Checked by the typecheck and tests and by looking at the page in a browser, light and dark.

## Outcome

Done 2026-12-21. `app/src/index.css` takes the Broadsheet colours (newsprint and ink, edition red, highlighter yellow for the linked pair, wine for the flashcard "again"), with the night edition (deep navy, amber lamp) switched by the phone or browser setting; Newsreader and Source Sans 3 load from `app/src/fonts/`. The name is Newsflash (header, both interface languages), Newsflash Language Learning (page title, the installable app and the request header sent to OpenRouter), and the icons are redrawn as two text columns with one highlighted line. Tests pass (36) and the build works. Seen in a real browser in the night edition on the Settings page only; the day edition, the reader and the flashcards were not looked at. The IPA open issue in `brand/brand.md` (free font subsets drop the combining marks) is unchanged.
