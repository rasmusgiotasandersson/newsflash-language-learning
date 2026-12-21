# Install Newsflash Language Learning

Newsflash runs in your browser, with no account. There is no hosted version yet, so for now you start it on your own computer. It takes about fifteen minutes the first time and nothing after that. (If you would rather not do it yourself, open an AI agent such as Claude Code or Codex in the downloaded folder and ask it to follow this guide for you.)

## 1. Install Node.js

Node.js is a free program that runs the app. Go to [nodejs.org](https://nodejs.org), download the version marked **LTS** and run the installer, accepting the defaults.

## 2. Download the app

Open [github.com/rasmusgiotasandersson/newsflash-language-learning](https://github.com/rasmusgiotasandersson/newsflash-language-learning), choose the green **Code** button, then **Download ZIP**. Unzip it; you get a folder called `newsflash-language-learning-main`. Put it somewhere you will find it, such as Documents.

## 3. Start it

1. Open a terminal. On a Mac: press Cmd+Space, type *Terminal*, press Enter. On Windows: press the Windows key, type *PowerShell*, press Enter.
2. Type `cd ` (with a space after it), drag the `newsflash-language-learning-main` folder into the terminal window, and press Enter.
3. Run these commands one at a time, pressing Enter after each. `npm install` and `npm run build` take a minute or two:

```bash
cd app
npm install
npm run build
npm run preview
```

4. The terminal prints an address like `http://localhost:4173`. Open it in Chrome, Edge or Safari. To use the app again later, repeat step 3 from the `cd` lines (you can skip `npm install` and `npm run build`).

## 4. Add your key and start reading

Get an OpenRouter key (below), open **Settings** in the app, paste the key, choose the language you are learning and the language to translate into, and open today's story. Click or tap the words you need help with: those, and only those, go into your glossary and flashcards.

## Getting an OpenRouter key

The app uses AI models (to translate the article and explain the words you touch). It does not include one: you bring your own access, so you pay only for what you use and nobody sits between you and the model.

**What OpenRouter is.** [OpenRouter](https://openrouter.ai) is a service that gives access to many AI models, from Google, Anthropic, OpenAI and others, through one account and one key. Many apps that let you choose your own model use it. We have no connection to it: this project is not affiliated with, sponsored by or paid by OpenRouter. We suggest it because it is a standard tool for this and, as far as we know, usually the cheapest way to pay for exactly the AI you use, with no subscription. Check its current prices yourself at [openrouter.ai](https://openrouter.ai).

1. Go to [openrouter.ai](https://openrouter.ai) and choose **Sign in**. Create an account with your email, or with Google or GitHub.
2. Add credit: open your account menu, choose **Credits**, and add a small amount, such as $5. That lasts a long time (reading two articles a day costs well under a dollar a month with the default model). It is prepaid, so you cannot be charged more than you add.
3. Create the key: go to [openrouter.ai/keys](https://openrouter.ai/keys), choose **Create key**, give it a name such as "Newsflash", and if you like set a credit limit on it. Copy the key when it is shown; it is shown only once. (Menu names may differ a little as the site changes.)
4. Paste it into the app: open **Settings** in Newsflash and paste it into the OpenRouter key field
5. Keep the key private, like a password. If it leaks, delete it on the same page and make a new one.

Your key, glossary and practice history stay in your browser. To move them to another device, use Export and Import in Settings.

## If something goes wrong

- *"command not found: npm"*: close the terminal, open a new one, and try again; if it still fails, run the Node.js installer again.
- The page does not load: check the terminal for an error, and that you opened the exact address it printed.
- Translations fail: check that the key is pasted without spaces, and that your OpenRouter account has credit.

If you are stuck, [open an issue](https://github.com/rasmusgiotasandersson/newsflash-language-learning/issues) and say which step.
