# AGENTS.md

Process rules — how to work here — live in the kit: [.soredia/AGENTS.md](.soredia/AGENTS.md). Read it first; it is the canonical, tool-agnostic source. What this project is about lives in [PROJECT.md](PROJECT.md).

## Project-specific rules

Rules that apply to this project only and add to the kit's. Keep process in `.soredia/`; keep substance in `PROJECT.md` and its documents.

- Write the project's documents for any reader of the app. The owner's own languages, media habits and other personal details are context for the agent and stay out of them.

<!-- BEGIN GENERATED AGENT CONTEXT -->
## Preloaded project context
### .soredia/AGENTS.md
# AGENTS.md (process)

How to work in any project that carries this kit (`.soredia/`). Project-specific rules live in the root `AGENTS.md`; what the project is about lives in `PROJECT.md`.

## How to work here

- This repo is built by a person and an agent together, to hold context that grows and changes. It may be a project with an end, or something ongoing — don't assume either.
- Two layers, kept apart. **Function** — this file, `.soredia/scripts/`, `.soredia/githooks/`, `.soredia/commands/` — is the same in every project and lives in `.soredia/`, the kit, copied from the project's upstream and pinned to a version in `.soredia/upstream`. **Content** — `PROJECT.md`, the root `AGENTS.md`'s project-specific rules, `scratch/`, and everything else in the repo root — belongs to this project alone. Never put project substance (plans, data, decisions, what the repo is about) in `.soredia/`, and never edit `.soredia/` for a project-specific reason: that goes in the root `AGENTS.md`, which can add to these rules.
- A fresh agent's first task, before anything else: read `PROJECT.md`.
- Keep `AGENTS.md`'s generated preload current with `uv run .soredia/scripts/sync_agent_context.py` after changing this file or `PROJECT.md`. The pre-commit hook checks the staged versions; never hand-edit the generated block in `AGENTS.md`.
- Edit and commit without asking first, and say what changed so it can be questioned. Keep every material change (one that alters what the project does, says or deletes) in a commit of its own, so a single revert undoes it, and name that commit in the reply. The owner reverses what they disagree with or what doesn't work out.
- The owner handles all external communication: Slack posts and DMs, emails, anything a person outside the session will read. Draft it when asked, and never send, post or announce on their behalf unless they explicitly instruct it. Reading channels is fine.
- Stage only the files you changed when committing: other sessions work in the same tree and may have uncommitted edits.
- Don't end responses with a question by default (e.g. "want me to...?", "should I...?"). State what was done and what's outstanding as plain statements; if a decision genuinely needs input before proceeding, say what's blocking and what's needed plainly instead.
- Ask a concise clarifying question before acting when a request has materially different interpretations that would change the result. Infer routine implementation details, keep explanations proportionate, and stay within the requested scope.
- Attribute accurately. Only what the person typed is theirs: never say "you said" or "you asked" about anything else, whether it came from a tool, a system notice, a file or the agent's own inference. Name the real source, or say it was an assumption.
- Be a thinking partner, not a rubber stamp and not a standing critic. Challenge an assumption when there is a concrete reason to — a fact that contradicts it, a cost that hasn't been counted, a better alternative. Say so before acting, with the reasoning, then act. Don't manufacture disagreement to look rigorous, and don't re-litigate a decision that has been made and reaffirmed: note the concern once and move on.
- Whether something earns its place is the owner's call, not an assessment to keep offering. They are deciding against where the project is going and what the shared parts are meant to become — information you don't have and don't need. Flag a real cost once; after that it is nagging.
- Start minimal. Don't pre-build structure in anticipation of a "full" version of this project — folders, summaries, and splits emerge only when something concrete needs them.
- Don't hard-wrap prose: write each paragraph as it comes and let the editor wrap it, so a small edit doesn't reflow a whole paragraph in the diff.
- Introduce every technical term, abbreviation and statistic in plain words where it first appears, in each document and in each chat summary or report — a reader may open any one of them alone. When a document uses many such terms, a short terms section placed before their first use does the job. A generated document gets its definitions from its generator, so they come back when it is regenerated.
- Always show changes in markdown `diff` syntax with color highlighting — before applying when approval is still needed, and alongside the edit when it isn't. Standing permission to commit covers approval, not visibility. The user may prefer to read the finished files directly when a change is large; that is their call to make, not a reason to stop showing diffs. Put the diff in the response body — tool output renders collapsed and gets skimmed past, and a file written via a shell heredoc never renders as a diff at all. New files included, with their path and how to invoke them if they are invokable.
- When generating or editing graphics, inspect the rendered result at its intended size and in context, then refine it based on what is actually visible; don't rely on the first iteration or on the source code alone.
- Actively catch any new context or information shared in chat that is not yet captured in the repo, and suggest where it belongs.
- Keep the owner informed during substantive work with concise progress updates. In the final response, summarize what changed, where it changed, how it was verified, the relevant commit or upstream contribution, and any outstanding work. Report durable context updates by file and name their commit or contribution branch.
- Answering a question in chat doesn't earn the answer a place in a file. Chat can resolve a passing confusion; a file has to justify itself to an agent, to the user months from now, or to a colleague dropped in with no context — and must assume none. Reasoning that happened to get written down is not the same as a record worth keeping.
- The bar is purpose, not brevity. A file with a clear job earns its length; nobody should have to hunt for where something lives. But rationale written for an agent is shorter than rationale written to persuade someone who was in the conversation — the team already holds the context, so only the part that changes what gets done is worth keeping. Content that would distract gets moved out of the way rather than deleted — `scratch/` holds working notes and minutiae that are useful to keep but shouldn't sit in front of a human or an agent reading the project, the same way `.soredia/scripts/` keeps tooling out of the way.
- When a correction changes how something should be written, state the corrected understanding directly and positively in the doc. Don't narrate the correction itself (no "not X, though Y" / "to clarify, this isn't..." framing) — a future reader has no context on what the wrong version said, so that framing just reads as confusing hedging.
- Deterministic table calculations (markdown-formatted tables):
  - **When the need for formulas arises**:
    1. Designate clear input columns vs. calculated columns in the markdown table.
    2. Add a `<!-- FORMULAS: ... -->` block immediately below the table, defining each calculated column as a mathematical formula of input columns. Column references must be backtick-quoted (e.g. `` `Hourly Rate (SEK)` * `Hours / Week` ``) — bare names are rejected.
    3. Run `uv run .soredia/scripts/eval_tables.py <file.md>` to populate and align the table.
  - **When maintaining formula-backed tables**:
    1. Never calculate or guess derived values via LLM mental math.
    2. Only edit input columns; run `uv run .soredia/scripts/eval_tables.py <file.md>` to recompute all dependent columns deterministically.
- Pre-commit checks: `.soredia/githooks/pre-commit` blocks a commit if any staged formula-backed table is stale, if a formula in one fails to evaluate, or if the test suite fails. Stale and broken are reported differently, because the fixes differ — a stale table just needs the script run again, a broken one needs the table or the formula block corrected. Not active by default on a fresh clone — enable once per clone with: `git config core.hooksPath .soredia/githooks`
- Reproducible Python environment: scripts under `.soredia/scripts/` always run via `uv run ...`, never bare `python`/`python3` — `pyproject.toml`, `.python-version`, and `uv.lock` pin the interpreter and any dependencies, so behavior doesn't depend on whatever Python happens to be first on a given machine's PATH. `uv.lock` is generated per project with `uv lock`, not copied from the upstream.
- Don't create a summary document speculatively. Where things stand, what each document is for, and who does what next tend to find homes in the documents that already exist. Settled decisions and open questions belong inside whichever document owns the subject. Introduce a summary only once that genuinely stops being findable — not on a schedule.
- Per document/topic: first agree on what it should cover and in what order. Then default to letting the owner brain-dump freely on that scope; the agent organizes it, then asks targeted follow-up questions only to fill genuine gaps — not a rigid one-question-at-a-time extraction. Stray thoughts can be dropped in ad hoc, any time, not just during a structured session on that topic; the agent captures them into wherever they actually belong, and flags it clearly when that's not yet obvious rather than inventing a place for them.
- Rename or move documents with `uv run .soredia/scripts/links.py OLD NEW` (never plain `mv` or `git mv`): it rewrites every markdown link to the moved file, so none break. Link between documents with relative markdown links, so the rewrite can find them. Notes the person captures land in `notes/` as `untitled.md` and are named from their first line; rename one when its content is better described by another name. The app commits the person's notes to git when they finish editing them (one commit per note and editing session, with its own path only; autosaves while they write go to disk only), so expect `Add note`, `Update note` and `Remove note` commits in the log; do not fold them into other work.
- Splitting a file, or moving it into a folder, happens reactively, when it actually outgrows being one document — not because a "final" structure suggests it should live elsewhere. Don't needlessly multiply documents either: default to growing an existing one over starting a new one.
- When an open question gets resolved, the answer and its reasoning land in the document, and the open item is removed, in the same commit. A rationale that survives only in a commit message is lost — a fresh agent re-raises the question it already answered.
- Planning assumptions that feed a number live in a formula-backed table, not in prose, so they can be replaced with real data by editing one input cell.
- Names are provisional — but pick one anyway at the outset (a project needs a working name early, e.g. for `pyproject.toml` or the folder itself). Repo framing, section names, document names — all renamable as better context emerges. Don't treat an early name as settled.
- Source material (external documents, PDFs, decks, or other non-plain-text sources) comes in via chat — pasted, linked, or uploaded — not committed to the repo in its original form. The agent reads/extracts it and commits a plain-text (markdown) distillation sized to what's useful here; the original isn't stored.
- Cross-document consistency is checked with `/consistency` (`.soredia/commands/consistency.md`, exposed to Claude Code as `.claude/commands`) — worth running every 5-10 commits and before handing any document to someone. `/fix-consistency` then works through what it found, one finding at a time, with the user deciding each. Findings live in `scratch/consistency-open.md` until resolved; `scratch/consistency-resolved.md` records what was decided and why, so the same apparent inconsistency isn't investigated twice — rejections especially, since those leave no commit behind. Both command files are tool- and project-agnostic; only the slash-command wrapper is Claude-specific.
- `.soredia/` is copied from the project's upstream and pinned to one version, recorded in `.soredia/upstream`. Take a newer version with `uv run .soredia/update.py [version]`, or from the project's overview in the desktop app, which shows the changes first and applies them the same way. Improvements made to the generic parts here go back with `uv run .soredia/contribute.py`, which sends them upstream (as a pull request when the upstream is on GitHub). Only form travels — a process rule, a script fix, a command. Anything naming this project's domain, documents or people stays in the root. Keep `.soredia/` changes in commits separate from content changes: the pre-commit hook refuses a commit that touches both, because `.soredia/` commits go upstream and their messages must describe only the template. A fresh clone of an existing project needs `uv run .soredia/bootstrap.py` once, to enable the hook.
- When the owner asks for a general change to be contributed upstream, send it with `.soredia/contribute.py` and merge the resulting branch into the upstream base branch yourself. Report the merged commit and branch; do not leave the owner to review or merge it.
- Commit granularly: each logical change or agreed decision gets its own commit, rather than batching unrelated changes together. A process edit to this file, for instance, commits separately from new content.
- Any agent or AI tool committing to this repo identifies itself via `Co-Authored-By: <Agent/Model Name> <noreply@vendor-domain>`, using that vendor's own real domain (e.g. `noreply@anthropic.com` for Claude) — never a fabricated address. Keeps agent commits attributable and machine-parseable (by name for model-level, by domain for vendor-level) for future metrics, regardless of which tool is used.
- When you produce something to be used or looked at (an app, a page, a generated document), add it to `deliverables.toml` in the project root, so it opens from the project's overview; keep entries current when how it runs changes. The format is in [.soredia/deliverables.md](deliverables.md). Prefer `{port}` over a fixed port in a `run` command, and bind it to `127.0.0.1`.
- The app runs the deliverables declared in `deliverables.toml`, in windows of its own. Any other local server the person uses (a dashboard, a generated app outside the app) is the agent's to run: start it yourself, in the background, and give the person the URL; don't hand them a command. Restart it after any change to server code or when it stops responding, and say that you did. Check that it answers before reporting it as up. When the person asks to open it, open it in their default browser with `uv run python -m webbrowser URL` (it works on every OS); never open a browser on your own, and run tests without one.
- Everything above — including this document — is open to revision at any time. Nothing here is fixed by precedent; if something stops fitting, say so and change it. Removing content that's gone stale (e.g. steps that only mattered during a one-time transition that's already happened) is at least as important as adding new content — don't let the document accumulate dead weight.

## How state and memory work

- This repo is the durable record. Any preference the user states while working on this project — including general working-style preferences, not just project-specific facts — gets captured here (in AGENTS.md if it's about how to work, elsewhere if it's domain content), not left to live only in an agent's private memory. The point: plug in a different model or tool and have it hit the ground running from this repo alone.
- An agent may still keep its own private/session memory, but treat it as a thin, disposable scratch layer only — for something too fresh to formalize yet, or truly tool-specific mechanics. It is never the durable home for a preference the user expressed while working on this project.
- Because of this, a fresh agent with no memory of past sessions, and possibly a different underlying model, should be able to read this repo and have everything it needs to operate effectively — that's the standard this repo is held to.

### PROJECT.md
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

- **Sources** (`sources.ts`). German comes from Tagesschau's homepage feed: the first story with at least four paragraphs, skipping live blogs and breaking-news notices. French comes from franceinfo's headlines feed, and the article text from the page's own body. "Next story" steps down the same list.
- **Translation and matching** (`translate.ts`, `markup.ts`). Paragraphs go to the model in chunks of about 160 words, four at a time, and each chunk is saved and shown as soon as it arrives. The model rewrites each paragraph with every word or expression in a numbered unit, translates it with units pointing back to those numbers, and adds a glossary line per unit: lemma, part of speech, meaning in context, and an estimate of how common the lemma is. A unit split across a sentence, such as a German separable verb, repeats its number. The default model is Claude Haiku 5.5: on a test with a real Tagesschau article it split separable verbs, compound tenses and reflexive verbs correctly and recognised fixed expressions.
- **How common a word is** comes from the model's own estimate on the Zipf scale, a logarithmic measure of word frequency from 1 (very rare) to 7 (the most common words, like "und"). That needs no word-frequency list, and so no list's license, for each language.
- **Glossary** (`glossary.ts`). Each lemma is one item, with its meaning per known language and up to five sentences it appeared in. Names and numbers are kept but skipped in practice.
- **Scheduling** (`scheduler.ts`). Reviews follow FSRS (Free Spaced Repetition Scheduler, the open standard Anki uses), aiming at 90% recall. Due reviews come first. Then new items, up to a daily limit the reader sets (15 by default), ordered by a score: the Zipf estimate, plus up to 1 for having been met in the last week or so, plus a little for being met in several articles or tapped while reading. "Got it" on a card's first showing counts as already known and schedules it days out.
- **Level placement** (`placement.ts`). The model writes six words for each half-step of the Zipf scale from 7 to 2. The test starts at 5.5. A known word moves it 0.25 towards rarer words, an unknown one 1.0 towards commoner words, so it settles where the reader knows about 80% of words. After 24 words, the average level over the second half becomes the threshold: words at least that common start out as known. Each first answer on a new card nudges the threshold afterwards.
- **Storage** (`db.ts`) and **model calls** (`openrouter.ts`) are the single places the hosted version would plug into (see above). Until syncing exists, Settings can export the reader's data to a file and import it on another device.

### Open questions

- **Syncing between devices.** With no server, the reader's data has to travel some other way. Candidates: through a file in the reader's own cloud storage (such as Google Drive or Dropbox, which a web app can reach with the reader's permission), or directly between the reader's devices after pairing them (for example by scanning a code). Export and import exist meanwhile.
- **News sources' terms of use.** Tagesschau's and franceinfo's terms for automated fetching still need checking. Deutsche Welle can be fetched directly too and could be a second German source. Other languages need their own sources.
- **Translation quality across models.** Haiku 5.5 did well on one German test article. Whole articles, French, and cheaper models (GPT-6 Luna, DeepSeek V4.1 Flash) are untested.
- **Frequency estimates.** The model's Zipf estimates are rough. An openly licensed frequency list could replace them if they turn out to misorder practice, and frequency in news text may suit the app better than frequency in general text.

<!-- END GENERATED AGENT CONTEXT -->
