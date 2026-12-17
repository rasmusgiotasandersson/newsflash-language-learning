# The app on an Android phone

## What it is about

Using the app mainly on an Android phone. It is already a progressive web app (a web page that installs to the home screen and opens like an app) with a phone layout, so the same code serves both. What is missing is a web address the phone can open.

## What will change

For now the app is tested privately, by one person, and nothing is published (Rasmus, 2026-12-18). The computer serves the built app to itself (`npm run build`, then `npx vite preview --host 127.0.0.1 --port 4173 --strictPort` in `app/`), and `adb reverse tcp:4173 tcp:4173` (adb is Android's tool for talking to a phone over a USB cable) lets the phone open it as `http://localhost:4173`. The app saves its own files on the phone, so it should keep opening with the cable unplugged; taking a new version needs the cable again. A native Android app is not needed for this.

## How it will be checked

Tests and build pass (both did on 2026-12-18: 31 tests). On the phone: install, unplug and reopen, fetch an article in German and French, tap a phrase, hear it spoken, review a card, export the data.

## Later

Publishing to a web address. Free GitHub Pages needs a public repository: either one holding only the built app, which keeps transcripts, history and email addresses private, or this whole repository, which publishes them. The phone's data is tied to the address, so moving to a new one takes an export and import.
