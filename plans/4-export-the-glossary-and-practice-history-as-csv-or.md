# Export the glossary and practice history as CSV or SQLite

A first look, not a plan to carry out.

## What this is

The app keeps a reader's glossary (the words and phrases met in articles) and practice history (flashcard answers) in the browser's own storage on their device. This item would let the reader save that data as CSV (plain-text tables that spreadsheets open) or SQLite (a database held in a single file), leaving the article texts out.

The project's documents do not say what the export is for. The item is one line under Later in [PLAN.md](../PLAN.md), with no linked document.

## What we know

| Fact | Where it comes from |
|---|---|
| Settings already has Export and Import. Export saves one JSON file (a structured text format) with the settings (API key blanked), all glossary items and all reviews. | `app/src/lib/db.ts` (`exportData`, `importData`), `app/src/components/SettingsView.tsx`, [README.md](../README.md) |
| That file already leaves out the table of stored articles. It does keep up to five sentences per glossary item, with how the word was translated there, and the article's web address. | `app/src/lib/db.ts`, `app/src/lib/glossary.ts` |
| Export and import are how data moves between devices until syncing exists. | [PROJECT.md](../PROJECT.md) "Storage" and "Open questions" |
| An article's text and translation stay on the device that fetched them. The sentence kept with a glossary entry counts as a short excerpt for the reader's own study. This is said about syncing, not about export. | [PROJECT.md](../PROJECT.md) "Open source and copyright" |
| A glossary item holds the base form, part of speech, how common it is, pronunciation, meanings per known language, forms, sentences, status and scheduling state. Each form also has its own practice item. | `app/src/lib/db.ts`, `glossary.ts` |
| A review record holds only the word, language, answer and time. | `app/src/lib/db.ts` (`Review`) |
| The app is a static web app with no server, so a new export would be built in the browser. | [PROJECT.md](../PROJECT.md) "Platform" |
| The item is separate from putting the app on a phone, and from syncing. | [The phone plan](3-put-the-app-on-an-android-phone-rasmus-decides-whe.md), [PLAN.md](../PLAN.md) |

I found no entry about this item in [DECISIONS.md](../DECISIONS.md). The commit that added the line (435e080) gives no reason for it.

## What we do not know yet

For Rasmus to decide:

- **What is the export for?** Reading in a spreadsheet, loading into another tool such as Anki (a flashcard app), your own analysis, or a backup. This settles most of what follows. *My guess: looking at or reusing the data outside the app.*
- **CSV, SQLite or both?** *My guess: CSV first. It needs no database library in the app, while SQLite would probably add one to every build and more to keep up.*
- **Do the example sentences go in?** They are excerpts of article text. "Without article texts" could mean without whole articles, or without any publisher wording.
- **Export only, or import too?** *My guess: export only, with JSON staying the format that can be imported.*

To find out once it is picked up:

- **Which tables and columns.** Words, forms, sentences and reviews do not fit one flat table, so CSV would mean several files or some repeated or packed columns.
- **What "practice history" covers.** The list of answers, each card's current schedule, or both.
- **Phones.** Whether saving files works well in the installed app on Android. I have found nothing showing the current export has been tried there.

## What could come first

1. Rasmus says what the export is for and whether sentences belong in it.
2. Write down the tables and columns, and check them against a sample from real data.
3. If CSV: one function beside `exportData` that turns the data into tables, with tests for commas, quotes, line breaks and non-English letters, and that the API key never appears.
4. A button in Settings, with its text in English and Swedish.
5. Try the file in the intended tool, on the laptop and the phone.
