# Language learning

Learn a language by reading the news in it. Each day the app fetches a top news story in the language you're learning and shows it side by side with a translation into a language you know. Hover over a word or phrase, or tap it on a phone, and the matching part of the translation lights up. Every word and expression you look up goes into a glossary, and flashcards with spaced repetition help them stick.

German (from Tagesschau) and French (from franceinfo) are available so far.

## Using it

The app runs entirely in your browser. Nothing is installed from an app store, and there is no account.

1. Open the app's web page.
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

## License

[MIT](LICENSE)
