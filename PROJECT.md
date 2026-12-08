# PROJECT.md

## What this repo is

An open-source app for learning a language by reading the news in it. Each time it is opened, it fetches the day's top story from a free news source of record in the language being learned and shows it side by side with a translation into a language the reader already knows. Hovering over a word or phrase lights it up together with the matching part of the translation, so an article the reader barely understands becomes readable, and they learn the language as they read.

The purpose is learning languages, with the news as the way in. So the app suits people who want to read a country's news and follow how world events are seen there, more than people who mainly want to hold a conversation.

The working name is `language-learning`. It can be renamed.

### What it does

- **Daily article.** The top story of the day from a news source of record without a paywall, one source per language being learned.
- **Side-by-side translation** into a known language the reader picks and can switch.
- **Linked highlighting.** Hovering over a word or phrase in either text (tapping it on a phone) lights up the part of the other text that means the same. Phrases and idioms count as units, not only single words.
- **Glossary.** Every word and phrase in each article read goes into the glossary, together with the sentence it appeared in. Each language being learned has its own glossary.
- **Flashcards with spaced repetition.** Spaced repetition means reviewing an item at growing intervals, each one set by how well it was remembered last time. Nothing is typed: the reader turns the card and rates themselves as didn't get it, barely got it, or got it, and that rating decides when the card comes back. Which card comes next follows best practice from memory research and teaching: the aim is to learn the most common words and phrases as fast as possible, until they truly stick. Spaced repetition also keeps a full glossary from overwhelming the reader: cards enter practice most common first, and rarer, more advanced words and phrases join as the reader practices more. Words and phrases from recently read articles get some priority, so practice stays tied to what the reader has just read. Each language being learned has its own practice.
- **Several languages.** A reader can have several languages they are learning and several they know, and switch between them.
- **Laptop and phone.** It renders well on both.

### Open source and copyright

The app is open source and meant for anyone to use. It stays clear of copyright trouble by being only software: each reader's own app fetches articles straight from the publisher, for that reader alone, the way a browser's reader view or page translation works. No server run by the project fetches, stores, translates or serves article text, because that would be republishing it.

Syncing across devices follows from that. What syncs is the reader's own data: the glossary, practice history and links to the articles read. An article's text and translation stay on the device that fetched them, and another device fetches the article again from the publisher. The sentence kept with each glossary entry is a short excerpt for the reader's own study.

### Open questions

- **How the app reaches news sites.** A web page running in a browser cannot fetch another site's pages unless that site allows it (the browser's cross-origin rules, known as CORS). A go-between server run by the project would be the republishing ruled out above. The options are an installed app for phone and desktop (which can still be built with web technology), a browser extension, or sources whose feeds allow direct fetching. This decides the platform.
- **Who pays for translation.** With no project server, each reader probably uses their own key for a language-model service.
- **News sources per language.** Free candidates to check, none verified yet: for German, Tagesschau (from the public broadcaster ARD, which has a public data feed) and Deutsche Welle; for French, franceinfo (from the public broadcaster), RFI and France 24. Le Monde and Der Spiegel are partly behind paywalls. Each source's terms of use for automated fetching need checking too.
- **Translation and matching engine.** A language model (such as Claude) can produce the translation and the word-to-word matching in one pass. It costs a little per article.
- **Scheduling method.** FSRS (Free Spaced Repetition Scheduler, the current open standard, used in Anki) is the obvious starting point. Ordering by how common a word is needs an openly licensed word-frequency list for each language; frequency in news text may suit the app better than frequency in general text.
- **Words the reader already knows.** Since every word goes in, a reader who already knows some of the language starts with many cards they know. Rating a card "got it" pushes it far out, but a way to mark many words as known at once may be needed.
