# Contract

What a tool that reads or drives a Hemvist project (the desktop app, another agent, a script) may rely on from Hemvist core, so core and such a tool can change and be released separately. A change that breaks anything below raises the contract number in [contract](contract) (one integer, `1` today), and `scripts/test_contract.py` fails until the text here and the scripts agree again. A tool declares the numbers it supports and says so on a project whose core is outside them; an addition that breaks no reader (a new command, a new JSON field) keeps the number.

Terms: *JSON answer* is one line of JSON on standard output, with `{"error": "..."}` and a non-zero exit when a command fails. *Item line* is one plan item as written in `PLAN.md`, inline markdown included.

## Files a tool may read

| File | What a tool may rely on |
|---|---|
| `PLAN.md` | Sections `## Now`, `## Next`, `## Waiting on`, `## Later`. One item per line, starting with `#<number>` once numbered, ending with the holder in parentheses, an arrow and links; a linked plan reads `[plan](plans/<number>-<name>.md)`. Tools read and change it only through `plan.py`. |
| `plans/<number>-<name>.md` | One page per item. A `Scope:` line (`project`, `module` or `core`) near the top; an `## Outcome` section once the item is finished. |
| `DONE.md` | Newest first, `- **<date>** · Done|Dropped · <item line>`. |
| `DECISIONS.md` | Newest first; read only, never parsed. |
| `deliverables.toml` | Format in [deliverables.md](deliverables.md). |
| `AGENTS.md` (root) | A `## Working together` section with lines `` - `Visibility:` ``, `` - `Decides:` `` (`open`, `maintainer: NAME` or `maintainers: NAME, NAME`), `` - `Approval:` `` (`none`, `someone other than the author` or `named: NAME`) and `` - `Also read before it goes out:` ``, each followed by its value. Absent, or a line still showing its options separated by `|`, means open and no approval. Read it from the main branch; written by agents from the first conversation, and by the person. |
| `.hemvist/upstream` | git-config format: `[upstream]` with `url` and `commit`. Absent in a project that is itself an upstream. |
| `transcripts/conversations/` | One markdown file per conversation, written only by `transcripts.py`. `transcripts/` is never committed to the project's repository; when it holds a `.git` of its own, it is the project's private side repository, which `transcripts.py` commits to and pushes. |

## Commands a tool may run

Always `uv run .hemvist/scripts/<script> ...` from anywhere with `--root <project>` where the script takes it (default: the current folder). Arguments are `--name=value`.

**`plan.py`** (JSON answers; every changing command commits only its own files unless `--no-commit` comes before the command)

| Command | Arguments | Answer |
|---|---|---|
| `show` | | `{exists, sections: [{name, items: [item line]}], user}` |
| `parse` | the plan text on standard input | `[{name, items}]` |
| `finished` | `--limit` | `[{text, how: done or dropped, sha, when, subject}]`, newest first |
| `add` | `--section`, `--what`, `--who`, `--file` (the page, written first: the item is added already claimed and linked, in one commit) | `{committed, message}` |
| `move` | `--item`, `--to`, `--index` | `{committed, message}` |
| `edit` | `--item`, `--what`, `--who` | `{committed, message}` |
| `claim` | `--item`, `--file` | `{committed, message}` |
| `finish` | `--item`, `--how done or dropped` | `{committed, message, mentions: [file]}` |
| `link` | `--item`, `--file` | `{linked}` (writes the file, commits nothing) |
| `page` | `--file`, `--item`, `--edited` | `{committed, message}`; when the item already links another existing page, `{committed: false, reason, page}` and nothing is written |
| `number` | | what it numbered |

`committed` is false with a `reason` when there was nothing to change. `--item` is the item line as `show` gave it, or its number.

**`brief.py`** `plan-item`, `first-look` or `interview`, with `--item`, `--file`, `--name`, `--exists`, `--plan-mode` → `{text}`.

**`transcripts.py`** `name --title --created --taken` → `{transcript}`; `write --transcript --person --agent` with the conversation (`id`, `title`, `created`, `updated`, `items`) as JSON on standard input → `{written}`; `commit --file --title [--detached]` → `{failed}` (null on success; commits to the side repository, and does nothing without one); `backup [--url] [--create]` → `{url, created, pushed}`; `backup-status` → `{repo, url, pending, suggested, github}`; `keep-earlier-local` → `{kept}`; `import --quiet-ms` with `{seen, home?}` on standard input → `{ids, seen}`.

**`task.py`** `start NAME`, `finish [--merge] [--test CMD]`, `drop NAME [--force]`, `list`: answers in plain text and the exit code (`0` done, `2` rebase conflict, `3` a test failed, `4` `--merge` refused because the project's `Working together` section needs someone else's yes; the branch is then pushed to `origin` when there is one); a working copy is `.worktrees/NAME` on branch `task/NAME`.

**`update.py`** (run from `.hemvist/`) `--status` and `--auto [--busy=REASON] [--quiet=SECONDS]` → one JSON object with `state` (`current`, `behind`, `held`, `updated`, `unknown`); `behind` carries `url, commit, next, commits, diff, truncated, held`; `--finish OLD NEW` completes an update the previous version began; `update.py [version]` takes one.

**`module.py`** (modules are repositories of their own, one at the repository's root or several each in a folder named after its module, installed at `modules/<name>/` with the pin in `modules.toml` at the project root, both the project's own files) `list` → `{modules: [{name, url, commit, installed, revoked}]}`; `status` → `{modules: [{name, url, commit, latest, state: current, behind or unknown, revoked}]}`; `add NAME URL [--ref]` and `update NAME [--ref]` → `{state: review, name, url, commit, folder, description, capabilities, requires_contract, files, problems}` (an update adds `from`, `commits`, `diff`, `truncated`; `state: current` when nothing is newer) and change nothing; the same with `--apply COMMIT` installs or takes exactly the reviewed commit and answers `{state: installed or updated, name, commit}`, refusing when `problems` is not empty or the module has moved on; `remove NAME` → `{state: removed, name}`. `.hemvist/modules-revoked.toml` lists revoked modules.

## Module hook points (specified here; not built yet)

Not part of contract number 1: the commands above are what exists now. A module's folder (its repository's root, or a folder named after it in a repository that holds several) holds a `module.toml` that names what it contributes (today `name`, `description`, `requires_contract` and `capabilities`, which `module.py` checks), and the core will find each module by that file instead of by name:

- `requires_contract`: the lowest contract number it works with.
- `rules`: a markdown file whose text joins the agent's instructions (in the generated block of the root `AGENTS.md`).
- `commands`: slash-command files, exposed to agents like `commands/`.
- `briefs`: opening briefs `brief.py` can print.
- `scripts`: scripts run with `uv run`; standard library only unless the module declares its own dependencies.
- `checks`: scripts the pre-commit hook runs, given the staged file names, exit status non-zero to refuse the commit. Formula tables (`eval_tables.py`, its rule and its hook check) are the first thing to move behind this.

What a module may *not* declare is anything outside these: no changes to the hook itself, no network access at hook time.
