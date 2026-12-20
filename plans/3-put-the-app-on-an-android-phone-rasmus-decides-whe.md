# Put the app on an Android phone: first look

## What this is

The app is for learning a language by reading the news in it. The goal of this item is to use it on an Android phone. It is already built as a progressive web app (a web page that can be added to the home screen and opens like an app), so what is missing is a web address the phone can open. Rasmus decides where it is published. Nothing here has been started.

## What we know

| Fact | Where it comes from |
|---|---|
| Rasmus wants it mainly on the phone and expects to use it much more there: "Basically the same app as now, but built for android". | [Rasmus's message, 2026-12-18](../transcripts/conversations/2026-12-18-this-would-actually-be-way-more-useful-for-me-to-h.md) (not yet committed) |
| The planned route is a web app on GitHub Pages (GitHub's free web page hosting), added to the home screen, with no app store. | [PROJECT.md](../PROJECT.md) "Platform" and "Open source and copyright" |
| No separate native Android app is needed. This was an agent's assessment. | [Existing plan](android-phone.md), commit `435e080` |
| The install setup is in place: name, icons, standalone window and a service worker (a script that lets the installed app keep its own files on the device). The build uses relative paths, so it works at any address. | `app/vite.config.ts` |
| Tapping a phrase on a phone does what hovering does on a laptop, and there is a phone layout. | [PROJECT.md](../PROJECT.md) "What it does" |
| A workflow (an automatic GitHub job) to test, build and publish on every push to the `main` branch is written. | `.github/workflows/pages.yml`, commit `69593cd` |
| It has never run from here: this copy has no GitHub remote for the project, and its only branch is `master`, not `main`. | `git remote -v`, `git branch -a`, 2026-12-18 |
| The GitHub login on this computer lacks the `workflow` permission, which pushing that workflow file needs. | `gh auth status`, 2026-12-18 |
| On the phone, translation needs the reader's own OpenRouter key (OpenRouter is a paid service giving access to AI models), about 40 cents a month at two articles a day. The free-to-test Claude Code route works only on the computer. | [PROJECT.md](../PROJECT.md) "How the first version works" |
| The glossary and practice history can move between devices by export and import. There is no syncing. | [PROJECT.md](../PROJECT.md) "Storage" and "Open questions" |
| 31 tests and the build passed on 2026-12-18. Not rerun for this page. | [Existing plan](android-phone.md) |

## What we do not know yet

### For Rasmus to decide: where to publish

Free GitHub Pages needs a public repository (a project folder with its history, on GitHub).

| Option | Gives | Costs |
|---|---|---|
| A public repository with only the built app (the earlier agent's recommendation) | Transcripts, history and email addresses stay private | The source is not open yet, though [PROJECT.md](../PROJECT.md) says the app is open source. Each new version needs a publishing step, which is not written. |
| This whole repository made public | Open source now, and publishing on each push | Publishes the conversation transcripts and the email addresses in the history. This cannot reliably be taken back. Needs a `main` branch and the `workflow` permission. |
| A public repository with the current source, without transcripts or history (my suggestion, in neither document) | Open source now, with transcripts and history private | Keeping two repositories in step, and checking what goes into each update |

My recommendation is the first if the aim is to get it on the phone soon. It departs for now from the open-source aim, so that is part of the decision. [DECISIONS.md](../DECISIONS.md) records no call on where to publish.

### To find out by trying

- Whether it works on a real Android phone. It has not been tried on one.
- Whether article fetching works from the published address. [PROJECT.md](../PROJECT.md) records that the sources allowed it on 2026-12-08, but not a test from a published copy.
- Whether the phone has German and French voices for speech. [PROJECT.md](../PROJECT.md) says this depends on the device.

### Where the documents are silent

- The repository's name and the web address. An earlier chat proposed `language-learning-app` on the account `rasmusgiotasandersson`; no answer to that is in the transcript.
- Which phone and browser it has to work on.
- How updates are published if only the built app is public.
- Whether the news sources' terms allow this use. [PROJECT.md](../PROJECT.md) lists that check as still open. It does not say whether it must happen before publishing.

### My guesses, not checked

- The address is worth choosing with care: the browser stores the key, glossary and history per web address, so moving later would mean exporting and importing.
- Other GitHub Pages sites on the same account would share that browser storage, including the key. This matters only if the account publishes other sites.

## What could come first once it is picked up

1. Rasmus chooses where to publish and the name.
2. An agent turns this page into a full plan, claims the item, and reruns the tests and build.
3. Publish, then check that the address answers.
4. On the phone: install from Chrome, enter the key, fetch a German and a French article, tap a phrase, hear it spoken, review a card, export the data.

Syncing and CSV or SQLite export are separate items under Later in [PLAN.md](../PLAN.md).
