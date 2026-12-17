# The app on an Android phone

## What it is about

Using the app mainly on an Android phone. It is already a progressive web app (a web page that installs to the home screen and opens like an app) with a phone layout, so the same code serves both. What is missing is a web address the phone can open.

## What will change

Publish the built app on GitHub Pages (GitHub's free web page hosting), then install it from Chrome on the phone. A native Android app is not needed for this.

## How it will be checked

Tests and build pass (both did on 2026-12-18: 31 tests). On the phone: install, fetch an article in German and French, tap a phrase, hear it spoken, review a card, export the data.

## To decide

Where to publish. Free GitHub Pages needs a public repository.

- **A public repository holding only the built app** (recommended). Conversation transcripts, history and commit email addresses stay private. Each new version is published by an agent running one step. The source is not open yet.
- **This whole repository made public.** Publishes on every push to `main` through the existing workflow, and makes the project open source now. It also publishes the transcripts and the commit history with its email addresses, which cannot reliably be taken back. Needs `main` as the branch name and GitHub permission to push workflow files.
