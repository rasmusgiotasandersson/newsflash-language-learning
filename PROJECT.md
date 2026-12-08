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

### How the first version works

The app is in [app/](app/), built with React and TypeScript; [README.md](README.md) explains how to use and develop it. The logic lives in `app/src/lib/`, one file per concern.

- **Sources** (`sources.ts`). German comes from Tagesschau's homepage feed: the first story with at least four paragraphs, skipping live blogs and breaking-news notices. French comes from franceinfo's headlines feed, and the article text from the page's own body. "Next story" steps down the same list. Each paragraph is marked as headline, lead (the standfirst under the headline), subheading, byline or body text, and each is set differently; bylines are not translated.
- **Translation and matching** (`translate.ts`, `markup.ts`). The app numbers every word of the article itself and sends paragraphs as "Der{1} Landtag{2} ...", in chunks of about 160 words (the first one smaller, so the opening shows quickly), four at a time. The model writes only the translation, with each part pointing to the source word numbers it renders, and a glossary line per unit of the source: its word numbers, lemma, part of speech, meaning in context, and an estimate of how common the lemma is. A unit can be several words, even apart in the sentence, such as a German separable verb. The model never copies the original, so the text shown is always the publisher's: an earlier format had the model reproduce each paragraph, and Haiku reordered words while doing so. Answers stream in and show as they arrive. The default model is Claude Haiku 5.5: on real Tagesschau and franceinfo articles it split separable verbs, compound tenses and reflexive verbs correctly and recognised fixed expressions.
- **Speed.** Extended thinking is turned off for translation. With it on, Haiku spent about 100 seconds thinking before translating a 42-word passage; with it off, the first words arrive within a second and a whole article takes 20–40 seconds through Claude Code.
- **How common a word is** comes from the model's own estimate on the Zipf scale, a logarithmic measure of word frequency from 1 (very rare) to 7 (the most common words, like "und"). That needs no word-frequency list, and so no list's license, for each language.
- **Glossary** (`glossary.ts`). Each lemma is one item, with its meaning per known language and up to five sentences it appeared in. Names and numbers are kept but skipped in practice.
- **Scheduling** (`scheduler.ts`). Reviews follow FSRS (Free Spaced Repetition Scheduler, the open standard Anki uses), aiming at 90% recall. Due reviews come first. Then new items, up to a daily limit the reader sets (15 by default), ordered by a score: the Zipf estimate, plus up to 1 for having been met in the last week or so, plus a little for being met in several articles or tapped while reading. "Got it" on a card's first showing counts as already known and schedules it days out.
- **Level placement** (`placement.ts`). The model writes six words for each half-step of the Zipf scale from 7 to 2. The test starts at 5.5. A known word moves it 0.25 towards rarer words, an unknown one 1.0 towards commoner words, so it settles where the reader knows about 80% of words. After 24 words, the average level over the second half becomes the threshold: words at least that common start out as known. Each first answer on a new card nudges the threshold afterwards.
- **Storage** (`db.ts`) and **model calls** (`model.ts`) are the single places the hosted version would plug into (see above). Until syncing exists, Settings can export the reader's data to a file and import it on another device.
- **Claude Code while developing** (`app/claude-code.ts`). When the app runs locally with `npm run dev`, it can send its model calls to Claude Code on the same computer instead of OpenRouter, so testing runs on a Claude subscription rather than paid OpenRouter credit. The dev server answers `/api/claude` by running `claude -p` with all of Claude Code's tools turned off, because article text is untrusted and must not be able to make the model act. It answers only the app's own pages. The published app has neither the endpoint nor the option.

### Open questions

- **Syncing between devices.** With no server, the reader's data has to travel some other way. Candidates: through a file in the reader's own cloud storage (such as Google Drive or Dropbox, which a web app can reach with the reader's permission), or directly between the reader's devices after pairing them (for example by scanning a code). Export and import exist meanwhile.
- **News sources' terms of use.** Tagesschau's and franceinfo's terms for automated fetching still need checking. Deutsche Welle can be fetched directly too and could be a second German source. Other languages need their own sources.
- **Translation quality across models.** Haiku 5.5 did well on one German test article. Whole articles, French, and cheaper models (GPT-6 Luna, DeepSeek V4.1 Flash) are untested.
- **Frequency estimates.** The model's Zipf estimates are rough. An openly licensed frequency list could replace them if they turn out to misorder practice, and frequency in news text may suit the app better than frequency in general text.
