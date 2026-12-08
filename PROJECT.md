# PROJECT.md

## What this repo is

An app for learning a language by reading the news in it. Each time it is opened, it fetches the day's top story from a free news source of record in the language being learned and shows it side by side with a translation into a language the reader already knows. Hovering over a word or phrase lights it up together with the matching part of the translation, so an article the reader barely understands becomes readable, and they learn the language as they read.

The purpose: to follow how world events are seen in other countries, beyond the reader's own Nordic and English-language media. And learning languages is fun.

The working name is `language-learning`. It can be renamed.

### What it does

- **Daily article.** The top story of the day from a news source of record without a paywall, one source per language being learned.
- **Side-by-side translation** into a known language the reader picks and can switch, such as English or Swedish.
- **Linked highlighting.** Hovering over a word or phrase in either text lights up the part of the other text that means the same. Phrases and idioms count as units, not only single words.
- **Glossary.** Words and phrases met while reading go into a glossary. Each language being learned has its own.
- **Flashcards with spaced repetition.** Spaced repetition means reviewing an item at growing intervals, each one set by how well it was remembered last time. Nothing is typed: the reader turns the card and rates themselves as didn't get it, barely got it, or got it, and that rating decides when the card comes back. Which card comes next follows best practice from memory research and teaching: the aim is to learn the most common words and phrases as fast as possible, until they truly stick. Each language being learned has its own practice.
- **Several languages.** A reader can have several languages they are learning and several they know, and switch between them.
- **Laptop and phone.** It renders well on both.

### Constraints

- **Copyright.** The app must not infringe copyright. Showing a full article and its translation (a derivative work) is fine for one reader's private use: the article is fetched live, the way a browser's reader view shows it. Republishing it to other people is not. So who the app serves decides how it handles article text.

### Open questions

- **Who it is for:** the owner alone, or other users too. This changes the copyright position (see above), whether accounts are needed, hosting, and who pays for translation.
- **News sources per language.** Free candidates to check, none verified yet: for German, Tagesschau (from the public broadcaster ARD, which has a public data feed) and Deutsche Welle; for French, franceinfo (from the public broadcaster), RFI and France 24. Le Monde and Der Spiegel are partly behind paywalls.
- **What puts a word in the glossary.** Hovering adds every word the reader's eye passes over, and phones have no hover. A tap or click to add (and on phones, to highlight) is the likely design.
- **Translation and matching engine.** A language model (such as Claude) can produce the translation and the word-to-word matching in one pass. It needs an API key and costs a little per article.
- **Scheduling method.** FSRS (Free Spaced Repetition Scheduler, the current open standard, used in Anki) is the obvious starting point. New words would be introduced most common first, and cards would show the sentence the word came from.
