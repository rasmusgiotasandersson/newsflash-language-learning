# #8 Rename the app to Newsflash Language Learning

Scope: project

## What this is about

Rasmus proposed on 2026-12-21 replacing Foreign Desk with *Newsflash*: "Foreign desk" is a newsroom term that makes sense to journalists, who are not the audience, while "news" in the name helps anyone searching for this idea and shows what the app is to someone browsing language apps. The full name is *Newsflash Language Learning*, the short name *Newsflash*, used as [brand/brand.md](../brand/brand.md) already describes: the logo and the app's own screens say the short name; the store listing and the GitHub title say the full name.

## Screening (2026-12-21)

- GitHub: no language-learning project called Newsflash. Other projects of the name exist (a news-feed reader on Flathub, an Android news app, an R package), none in language learning.
- App stores, searched through the web: no app called Newsflash among the news-based language apps (NewsLearner, Newslang, Newsdle, Readle, Bouquino and The News In Twos turned up). Several share the "News" prefix, which the full name's "Language Learning" has to separate.
- npm: `newsflash` is taken; `newsflash-language-learning` is free. DNS: `newsflash.app` and `newsflash.io` have name servers, so they are taken; `newsflashlanguage.com` has none.
- Not a legal clearance or a trademark search; the registers have not been searched.

"Flash" suggests brief and breaking, where the app gives one full story a day; the tagline carries that. It also sits next to flashcards, which the app has.

## What will change

The name in `PROJECT.md`, the generated preload in `AGENTS.md`, `README.md`, `brand/brand.md` (a new candidate row, the recommendation, how the name is used, the wordmark), `brand/tokens.css`, the three direction boards and `brand/board.html`. `DECISIONS.md` gets an entry. The app's own code and storage names are unchanged, as before.

## How it is checked

A search shows no remaining use of the old name outside the history and the record of the change; the boards are looked at again where the logo shows; the pre-commit hook passes.
