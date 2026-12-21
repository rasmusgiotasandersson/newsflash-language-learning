# Publish as a web page, with a guide on the page

Scope: project

## What it is about

Rasmus, 2026-12-21: people should not have to build the app to use it. Newsflash is a static web app that keeps its data in the browser and already has Export and Import, so it can be published as a public web page. A first-time reader needs a guide on the page itself, including how to get an OpenRouter key.

## What will change

- The existing Pages workflow is committed (it builds, tests and publishes the app; it runs once the repository is public and Pages is set to GitHub Actions).
- `app/public/guide.html`: how to use the app and, step by step, how to get an OpenRouter key, with the plain statement that the project has no connection to OpenRouter. Linked from Settings next to the key field, in English and Swedish.
- The README's "Get it running" points to the published page once there is an address, and to INSTALL.md for running a copy.

## How it is checked

Typecheck, tests, a production build containing `guide.html` at a relative path.

## Outcome

Done 2026-12-21, except publishing itself. The Pages workflow is committed; `app/public/guide.html` carries the usage guide and the OpenRouter walkthrough (with the no-affiliation statement) and is linked from Settings in English and Swedish; the service worker no longer answers `guide.html` with the app; the README's "Get it running" points to the page and INSTALL.md. Typecheck, tests and a production build pass; not seen in a running browser. Waiting on Rasmus: the repository must be public with Pages set to GitHub Actions. The README says "once the page is published" until there is an address.
