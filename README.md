# Newsflash Language Learning

**The news, in the language you are learning.**

Every day, Newsflash fetches a top story from a paper of record in the language you are learning and sets it beside a translation into one you know. Touch any word or phrase and the matching part of the other side lights up, with how it sounds. The words you look up, and only those, become your glossary, and flashcards with spaced repetition bring them back just before you would forget them. It is a way to read a country's news and see how the world looks from there, and to pick the language up while you do.

*Newsflash* is the news in brief; here it is one full story a day in the language you are learning, and the flashcards keep what you looked up.

## Who it is for

Anyone learning a language who would rather read something real than drill a phrase book, from the very first day. A beginner understands almost nothing at first, and that is the idea: the translation, the highlighting and the word popup carry you through, and you take away a handful of words each day. Read only the opening paragraph if that is all you can take in; the next day you will know a little more of it. It suits you if you want to follow German or French news and understand it, more than if you mainly want to hold a conversation.

## What makes it different

- **You read the news, not a lesson.** One real top story a day, from a source of record, not a graded text written for learners.
- **The match lights up.** Hover over a word or phrase (tap it on a phone) and the same part of the other side lights up. Phrases and idioms count as one piece, not word by word, because the translation comes with an explicit list of which passages correspond.
- **How it sounds.** The word you touched shows how it is pronounced, in the phonetic alphabet, with a button to hear it, and its dictionary form. The whole article can be read aloud, with the sentence being read lit up.
- **Your glossary writes itself.** Only what you look up goes in, with the sentence you met it in and every form you have seen (a tense, a case, a plural). The words you needed are the words you practise.
- **Flashcards that know your pace.** Turn the card and say whether you got it, barely got it or did not. Common words come first, rare ones join as you go, and words from recent articles get a head start.
- **No streaks, no scores, no owl.** An optional level test in Settings shows how much you know, whenever you want to know.

## Yours, and nearly free

It runs entirely in your browser: nothing to install from a store, no account, no server of ours. You bring a key for a language-model service ([OpenRouter](https://openrouter.ai/keys) gives access to many with one key), and reading two articles a day costs well under a dollar a month with the default model. Your key, glossary and practice history stay in your browser, and Export and Import in Settings move them to another device. Articles are fetched by your browser straight from the publisher, for you alone, and the project never copies, stores or serves article text.

## Get it running

[Open Newsflash](https://rasmusgiotasandersson.github.io/newsflash-language-learning/) and start: nothing to install, no account. It needs a key for an AI service, and the guide on the page ([app/public/guide.html](app/public/guide.html)) walks through getting one. To run your own copy, step by step for people who have never done it: [INSTALL.md](INSTALL.md). Newsflash is free and open source. Questions or ideas: [open an issue](https://github.com/rasmusgiotasandersson/newsflash-language-learning/issues/new) or write to me on [LinkedIn](https://www.linkedin.com/in/rasmusanderssongbg/).

## Where it stands

A hobby project, built by Rasmus Andersson with an AI agent. It works, in German, French and Italian, in English and Swedish. It is not yet published at a web address; until it is, you can run it yourself (below). Syncing between devices and a spreadsheet export of the glossary are planned, not built.

## Using it

The app runs entirely in your browser. Nothing is installed from an app store, and there is no account.

1. Open the app's web page, or run it yourself (see Developing).
2. On a phone, add it to the home screen: in Safari, Share → Add to Home Screen; in Chrome, the ⋮ menu → Add to Home screen. On a laptop, Chrome and Edge offer to install it from the address bar.
3. Get a key from [OpenRouter](https://openrouter.ai/keys), a service that gives access to many AI models with one key, and add some credit. Reading two articles a day costs well under a dollar a month with the default model.
4. Paste the key into Settings, pick the language you're learning and the language to translate into. Click or tap the words you need help with while you read: those, and only those, go into your glossary and flashcards. The level test in Settings is an optional check of your progress.

Your key, glossary and practice history stay in your browser. Articles are fetched straight from the publisher and translated through OpenRouter on your own key. To move your data to another device, use Export and Import in Settings.

## Developing

The app is in [`app/`](app/): React and TypeScript, built with Vite.

```bash
cd app
npm install
npm run dev
npm test
```

Running locally, the app can translate through Claude Code on your computer instead of OpenRouter, so testing uses your Claude subscription. It is the default in development; sign the command-line Claude Code in once with `claude auth login`.

Pushing to `main` publishes it to GitHub Pages through `.github/workflows/pages.yml`, once Pages is set to deploy from GitHub Actions in the repository's settings.

What the project is and the reasoning behind its design are in [PROJECT.md](PROJECT.md).

## Built with Hemvist

Newsflash Language Learning is built by one person and an AI agent working together in [Hemvist](https://github.com/rasmusgiotasandersson/hemvist-app), a free, open-source desktop app that keeps a long-running project as plain files (markdown in git), so that you and any AI agent can pick up exactly where the last session left off. What this app is for, every decision made and the plan ahead are in this repository for anyone to read. If you would like to work on something of your own this way, Hemvist is free to download.

## License

[MIT](LICENSE)
