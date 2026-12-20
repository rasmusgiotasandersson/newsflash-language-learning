# Sync the glossary and practice history between devices: first look

A first look, not a plan to carry out.

## What this is

The app helps someone learn a language by reading the news in it. It keeps their glossary (the words and phrases met) and practice history (flashcard answers) in the browser on the device they use. Each device therefore has its own separate copy. This item is about keeping those copies the same, so that a word read on a laptop can be practised on a phone.

The difficulty is that the project runs no server, so the data has to travel some other way.

## What we know

| Fact | Where it comes from |
|---|---|
| How syncing should work is an open question. Two candidates are named: a file in the reader's own cloud storage (such as Google Drive or Dropbox), or direct transfer between devices after pairing them, for example by scanning a code. | [PROJECT.md](../PROJECT.md) "Open questions" |
| What syncs is the reader's own data: glossary, practice history and links to articles read. Article text and translation stay on the device that fetched them; another device fetches the article again from the publisher. | [PROJECT.md](../PROJECT.md) "Open source and copyright" |
| The app is code only, served as a web page. No server of the project's handles article text. | [PROJECT.md](../PROJECT.md) "Platform" |
| A possible hosted version later would have a sync service behind one storage layer. | [PROJECT.md](../PROJECT.md) "Possible later" |
| Until then, Settings can export the data to a file and import it on another device. | [README.md](../README.md), `app/src/lib/db.ts` |
| The file holds the glossary, the answers and the settings, without the API key (the reader's secret key for the paid translation service). It has no list of articles, only the addresses kept with each word's example sentences (up to five). | `app/src/lib/db.ts` (`exportData`) |
| **Import replaces; it does not merge.** A word present on both devices takes the file's version, even if older. The settings, including the level estimate, take the file's too, apart from the key. | `app/src/lib/db.ts` (`importData`) |
| **Import can also overwrite practice history.** Answers are numbered 1, 2, 3… separately on each device, and an imported answer replaces the local one with the same number. I read this in the code and have not tried it. | `app/src/lib/db.ts` (`reviews: '++id, …'`, `bulkPut`) |
| Words do not record when they were last changed. The app sometimes deletes form cards (practice cards for a word's tense, plural and so on). | `app/src/lib/db.ts` (`Item`), `app/src/lib/glossary.ts` (`ensureFormCards`) |
| News sources fetch by position in today's list of stories. There is no way yet to fetch an older article from its address. | `app/src/lib/sources.ts` |
| The browser stores data separately for each web address, so copies of the app at different addresses do not share it. | [Phone publishing plan](3-put-the-app-on-an-android-phone-rasmus-decides-whe.md) (marked there as an unchecked guess; it is standard browser behaviour) |

[DECISIONS.md](../DECISIONS.md) has no entry about syncing.

## What we do not know yet

### For Rasmus to decide

- **Which route?** Cloud file, device pairing, or staying with export and import but making it merge safely.
- **Automatic or on request?** The documents do not say.
- **What else travels?** Settings, level estimate, spending total and API key are not covered by the documents.
- **What are the article links for?** Showing a reading list on the other device, or only remembering where a sentence came from. The first needs fetching by address, and an old article may no longer be available.

### To find out once it is picked up

- What signing in to Google Drive or Dropbox requires from an open-source app with no server, including registering the app with the provider and how often the reader must sign in again.
- Whether two devices can pair with no helper server at all. From general knowledge, the browser's direct connection (WebRTC) usually needs one to get started unless codes are passed both ways.
- How two copies merge when both changed: the same word practised on both, a word marked ignored on one, a deleted card.

### Where the documents are silent

How often syncing should happen, what happens offline, how many devices, whether the synced file is encrypted, and whether this comes before or after publishing the app.

### My guesses, not checked

- Merging is the main work, and the route matters less.
- A cloud file suits this better than pairing, because the two devices need not be on at the same time.
- Keeping every answer from both devices and working out each card's schedule from them would avoid most conflicts. It would not cover status changes or settings.

## What could come first once it is picked up

1. **Make import merge safely,** with tests: keep all answers, and do not let an older copy overwrite a newer one. This fixes today's manual transfer and any route needs it. It could be an item of its own, and sooner, since the [Android test plan](2-test-the-app-privately-on-an-android-phone-over-a.md) suggests using Import to bring words to the phone. Importing into an empty app is unaffected.
2. Rasmus chooses the route and whether syncing is automatic.
3. Try the chosen route's one uncertain point (sign-in or pairing) in a small throwaway test.
4. Turn this page into a full plan.

Publishing the app is worth settling first, since the web address affects where data is stored and probably how cloud sign-in is set up. CSV or SQLite export is a separate item under Later in [PLAN.md](../PLAN.md).
