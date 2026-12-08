# PROJECT.md

## What this repo is

An open-source app for learning a language by reading the news in it. Each time it is opened, it fetches the day's top story from a free news source of record in the language being learned and shows it side by side with a translation into a language the reader already knows. Hovering over a word or phrase lights it up together with the matching part of the translation, so an article the reader barely understands becomes readable, and they learn the language as they read.

The purpose is learning languages, with the news as the way in. So the app suits people who want to read a country's news and follow how world events are seen there, more than people who mainly want to hold a conversation.

The working name is `language-learning`. It can be renamed.

### What it does

- **Daily article.** The top story of the day from a news source of record without a paywall, one source per language being learned.
- **Side-by-side translation** into a known language the reader picks and can switch.
- **Linked highlighting.** Hovering over a word or phrase in either text (tapping it on a phone) lights up the part of the other text that means the same. Phrases and idioms count as units, not only single words. The language model that translates the article also returns which parts of the original and the translation correspond, as an explicit list of matched passages. Attention values from inside the model (its internal weights for how much each word draws on each other word) are not used: hosted models don't expose them, they follow meaning poorly, and they say nothing about phrases.
- **Glossary.** Every word and phrase in each article read goes into the glossary, together with the sentence it appeared in. Each language being learned has its own glossary.
- **Flashcards with spaced repetition.** Spaced repetition means reviewing an item at growing intervals, each one set by how well it was remembered last time. Nothing is typed: the reader turns the card and rates themselves as didn't get it, barely got it, or got it, and that rating decides when the card comes back. Which card comes next follows best practice from memory research and teaching: the aim is to learn the most common words and phrases as fast as possible, until they truly stick. Spaced repetition also keeps a full glossary from overwhelming the reader: cards enter practice most common first, and rarer, more advanced words and phrases join as the reader practices more. Words and phrases from recently read articles get some priority, so practice stays tied to what the reader has just read. Each language being learned has its own practice.
- **Level placement.** A short adaptive test when a reader starts a language estimates how much of it they already know, so someone with years of study doesn't practise the most basic words. Adaptive means each question is picked from the answers so far, as in computerized adaptive testing: words are sampled from bands of how common they are, and the test narrows in on where the reader's knowledge runs out. Words below that level start out as known, with long review intervals, and the estimate keeps adjusting from the reader's flashcard ratings.
- **Several languages.** A reader can have several languages they are learning and several they know, and switch between them.
- **Laptop and phone.** It renders well on both.

### Open source and copyright

The app is open source and meant for anyone to use. It is published on GitHub with clear install instructions and stays off the app stores, whose requirements are a heavy burden on an unfunded open-source project. Each reader brings their own key for a language-model service (bring your own key), such as OpenRouter, a service that gives access to many providers' models with one key. Getting a key is the one technical step. It is under the MIT license ([LICENSE](LICENSE)), which allows anyone, including someone hosting it for other people, to use, change and redistribute it. It stays clear of copyright trouble by being only software: each reader's own app fetches articles straight from the publisher, for that reader alone, the way a browser's reader view or page translation works. No server run by the project fetches, stores, translates or serves article text, because that would be republishing it. Sending an article to a model service under the reader's own key, to translate it for that reader, is like a browser's page translation and is fine. What crosses the line is a server that keeps article text and serves it to other people, such as one translation cached and shown to every reader of the same story. Anyone hosting the app for others has to keep each reader's articles to that reader.

Syncing across devices follows from that (how it works is an open question below). What syncs is the reader's own data: the glossary, practice history and links to the articles read. An article's text and translation stay on the device that fetched them, and another device fetches the article again from the publisher. The sentence kept with each glossary entry is a short excerpt for the reader's own study.

### Platform

The app is a static web app: code only, served from GitHub Pages (GitHub's free hosting for a project's web pages), which a reader opens in a browser and adds to their phone's or laptop's home screen as a progressive web app. Every phone and computer allows that without an app store. Everything runs in the reader's browser: it fetches articles straight from the publisher, calls the model service with the reader's key, and keeps the reader's data in the browser's own storage. Nobody has to run a server, the reader included, and the project serves only code, never article text.

This works because some publishers let any web page fetch their content. Browsers block a page from reading another site's content unless that site allows it (the cross-origin rules, known as CORS), and these sites do. Checked on 2026-12-08:

- **Allowed:** Tagesschau's data feed (full article text, as structured data), Deutsche Welle's feeds and article pages, franceinfo's feed and article pages, and OpenRouter.
- **Not allowed:** RFI, France 24 and Le Monde.

The app uses only sources that allow it, and a source that later stops allowing it drops out.

### Possible later: a hosted version

A freemium hosted version may come later: the same app run by the project, with the project's own OpenRouter key paying for translation for trial and paying users, so readers need no key of their own. Building it should add to the open-source app, not fork it. Three things in the open-source app keep that possible:

- **Calls to the model go through one place**, where the key is looked up, so a key handed out by a hosted service can replace the reader's own.
- **The reader's data is read and written through one storage layer**, so a sync service can sit behind it.
- **Article text never needs a server.** OpenRouter can create keys programmatically with a spending limit on each (to verify). A hosted service could then give each user a limited key of their own, and the browser would keep calling OpenRouter directly. The project's server would handle accounts, payment and sync, and article text would still never pass through it.

A hosted version also brings new work: accounts, payments, rate limits, privacy rules for personal data, and a fresh look at copyright and the sources' terms, which may treat commercial use differently from private use. Translation cost grows with every user and article, because one translation must not be shared between users (see Open source and copyright).


### Open questions

- **Syncing between devices.** With no server, the reader's data has to travel some other way. Candidates: through a file in the reader's own cloud storage (such as Google Drive or Dropbox, which a web app can reach with the reader's permission), directly between the reader's devices after pairing them (for example by scanning a code), or plain export and import.
- **News sources per language.** Tagesschau (from the German public broadcaster ARD) and franceinfo (from the French public broadcaster) are the leading candidates, with Deutsche Welle as a second German source, since all three can be fetched directly (see Platform). How to pick "the top story" from each, and each source's terms of use for automated fetching, still need checking. Other languages need their own sources.
- **Scheduling method.** FSRS (Free Spaced Repetition Scheduler, the current open standard, used in Anki) is the obvious starting point. Ordering by how common a word is needs an openly licensed word-frequency list for each language; frequency in news text may suit the app better than frequency in general text.
