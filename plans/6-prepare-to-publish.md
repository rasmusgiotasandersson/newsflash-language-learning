# #6 Prepare this project to be made public

Scope: project

## What this is about

Rasmus asked on 2026-12-21 for this project to be made ready to publish, without publishing it: making it public stays his switch. He also decided that conversations leave every project's repository and stay on the computer, backed up to a private repository of their own (Hemvist core's [#53](https://github.com/rasmusgiotasandersson/hemvist-core/blob/main/plans/53-conversations-stay-local.md)).

## What will change

- The conversations leave the history: `transcripts/` is removed from every commit, after a backup bundle and a copy of the folder, and the private GitHub repository is force-pushed. The folder stays on this computer, ignored, and goes to its own private side repository.
- A licence where there is none (MIT, as Rasmus's other public repositories), and a `## Working together` section in the root `AGENTS.md`, Rasmus as maintainer.
- What this project needs besides (below, under Outcome).
- A read-through of the tracked files for anything personal, listed for Rasmus to decide on.
- Rasmus's decision in `DECISIONS.md`.

## How it is checked

No commit holds `transcripts/`; the working folder's files are unchanged; the project's own tests pass.

## What needs deciding

What the read-through finds, if anything.

## Outcome

Done as planned. `transcripts/` was removed from every commit with git-filter-repo, after a copy of the folder to `~/hemvist-transcripts-2026-12-21/language-learning/` and a backup bundle, `~/hemvist-backup-2026-12-21-before-transcripts-language-learning.bundle`; the folder is back on disk unchanged (checked by checksum), ignored by `.gitignore`, and no commit holds it. Commit hashes changed, so saved links to older commits no longer resolve. The private GitHub repository was force-pushed. It already had an MIT licence and a README; a `Working together` section was added. Different from the plan: git-filter-repo also removed the untracked `.github/workflows/pages.yml`; it was restored, untracked as before, from the 20 December backup bundle, where only one commit ever touched it. The side repository for the conversations is made separately, with the core's `transcripts.py backup --create`. Rasmus's decision is in `DECISIONS.md`.

**Privacy read-through** of the tracked files (the conversations no longer among them), for Rasmus to decide on: nothing personal found: no keys, addresses or names of private projects.
