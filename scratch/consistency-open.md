# Open consistency findings

Findings from `/consistency` that haven't been resolved yet. Working notes — not a source of truth about anything, and not meant for anyone skimming the project. `/fix-consistency` works through this list.

Empty is the normal state. Anything sitting here long enough to feel permanent probably belongs in the resolved log as a deliberate choice instead.

Run of 2026-12-21, at commit 746f35e. Worst first.

## 1. README describes a publishing setup that does not exist

- `README.md:31` says pushing to `main` publishes to GitHub Pages through `.github/workflows/pages.yml`. That file is not in the repo and never has been in this history: `git log --all -- .github/workflows/pages.yml` is empty, and commit 30e7a81 ("Add a README and GitHub Pages deployment") added only `README.md`.
- `README.md:11` tells readers to "Open the app's web page", but the app is not published anywhere yet ([#3](../plans/3-put-the-app-on-an-android-phone-rasmus-decides-whe.md) is still waiting on where to publish).
- `plans/3-put-the-app-on-an-android-phone-rasmus-decides-whe.md:16` repeats that the workflow "is written", citing commit `69593cd`, which does not exist in this repo.
- The README is the outward-facing document, and the repo has a GitHub remote (`origin` → `rasmusgiotasandersson/language-learning`), so a visitor may read it.
- **Proposed fix:** either add the workflow back (as part of #3) or, until then, say in the README that the app is not published yet and how to run it locally; correct the #3 page's row.

## 2. Plan #3's "What we know" is out of date

`plans/3-put-the-app-on-an-android-phone-rasmus-decides-whe.md`:
- `:17` says the copy has no GitHub remote and its only branch is `master`. Now the branch is `main`, with `origin` on GitHub and `origin/main`.
- `:11` says the transcript of Rasmus's message is "not yet committed"; it is committed (`transcripts/conversations/2026-12-18-this-would-actually-be-way-more-useful-for-me-to-h.md`).
- `:16` workflow row, see finding 1. `:13` cites commit `435e080`, which does not exist (see finding 3).
- The publishing options table (`:29–33`) rests on the repo having no remote; with a GitHub remote, whether that repository is public or private changes the options (if public, the transcripts and history are already published).
- **Proposed fix:** recheck the remote's visibility and the `workflow` permission, and rewrite the affected rows and the options table.

## 3. Commit hashes cited in the documents no longer resolve

The history was rewritten (see the "Repoint the upstream pin" commits), and every hash cited in `DECISIONS.md` is gone: 25fe1a7, 8eebac8, e8f40c7, 93106b9, a270a6a, 94ff212, 8ee73a5, 2f3d63c, c612363, f9836ed (`DECISIONS.md:6–21`). The plan pages cite `435e080` (`plans/3-…:13`, `plans/4-…:24`) and `69593cd` (`plans/3-…:16`), also gone.
- The same commits exist under new hashes; for example 25fe1a7 ("English or Swedish") is now 642b487 "Offer English and Swedish as known languages until features are settled".
- **Proposed fix:** map each old hash to its rewritten commit by subject and date, and replace them.

## 4. Plan #2 promises a DECISIONS entry that was never made

`plans/2-test-the-app-privately-on-an-android-phone-over-a.md:35` says DECISIONS.md records Rasmus's call of 2026-12-18 to test privately and publish nothing for now. `DECISIONS.md` has no such entry (its newest are 2026-12-20 and 2026-12-11). The call is also stated in `plans/android-phone.md:9`.
- **Proposed fix:** add the 2026-12-18 entry (Rasmus; why: try the app on the phone before choosing where to publish), linking [#2](../plans/2-test-the-app-privately-on-an-android-phone-over-a.md).

## 5. Plan files and plan lines do not follow the plan rules

- `PLAN.md:5` and `PLAN.md:11` each carry two `[plan]` links: the unnumbered `plans/android-phone.md` and the numbered page. The rules give each item one plan file named after its number; `plans/android-phone.md` is the earlier shared page for #2 and #3, now superseded by their own pages (which link to it as background).
- `DONE.md:5`, `DECISIONS.md:5` link #1's plan as `plans/glossary-holds-only-the-words-the-reader-looks-up.md`, not named `1-…`. Commit 746f35e ("Number the plan's items…") numbered the items but did not rename this file.
- Plan pages for #2, #3, #4 and #5 and `plans/android-phone.md` have no `Scope:` line (only #1's has one).
- **Proposed fix:** rename #1's plan with `links.py` to `plans/1-…`; drop the `android-phone.md` link from the two PLAN.md lines (or fold that page into #2's as background and remove it); add `Scope: project` to the four pages for Rasmus to confirm.

## 6. "The owner" instead of a name

The core rules say to refer to people by name, never as "the owner"; the project's own rule keeps the owner's personal context out of documents written for any reader of the app.
- `DECISIONS.md:3` ("Who is the owner; the owner, on the agent's proposal…") and every entry's "Owner" label.
- `PROJECT.md` "Open questions", translation quality: "The owner's blind spot-check…".
- `translation-benchmark.md:68`, `:95`, `:107` ("the owner").
- Root `AGENTS.md` project rules ("the owner's own languages", "languages the owner can check", "the owner's call").
- **Proposed fix:** "Rasmus" in DECISIONS.md and AGENTS.md; in PROJECT.md and the benchmark, which are for any reader, either name him or say "a native-speaker spot-check… is still to do".

## 7. DECISIONS.md entries before 2026-12-20 lack the why

The core rules ask each entry for the reason that tipped it. Only the 2026-12-20 entry has one; the 2026-12-08 to 2026-12-11 entries say what was decided but not why. `DECISIONS.md:23` also leaves open since 2026-12-10 that calls before the benchmark (platform, licence, copyright approach) have not been reviewed for who made them.
- **Proposed fix:** add a one-sentence why to each from PROJECT.md or the commit messages; settle the review of pre-benchmark calls with Rasmus or move it onto the plan.

## 8. Benchmark page has stale statements about the default

- `translation-benchmark.md:23` calls Haiku 5.5 "the current default"; the default is DeepSeek V4.1 Flash (`PROJECT.md` "Translation and matching", `app/src/lib/db.ts:133`).
- `translation-benchmark.md:8` cites PROJECT.md for "Haiku is good into English and poor into Swedish"; PROJECT.md no longer says that (the benchmark's own Swedish table now holds the evidence).
- **Proposed fix:** "Haiku 5.5, the default when this was run"; point line 8 at the results tables instead of PROJECT.md.

## 9. Descriptions of the glossary written before #1

#1 ([plan](../plans/glossary-holds-only-the-words-the-reader-looks-up.md)) made the glossary hold only looked-up words, but some texts still describe the old behaviour:
- `plans/4-export-the-glossary-and-practice-history-as-csv-or.md:7` and `plans/5-sync-the-glossary-and-practice-history-between-dev.md:7`: "the words and phrases met in articles" / "met".
- `app/src/lib/placement.ts:1–5` header comment: "Words at or above the estimate start out as known", which the level check no longer does (`PROJECT.md` "Level check": it changes nothing in the glossary).
- **Proposed fix:** "the words and phrases the reader looks up" in both pages; drop the last sentence of the comment (a code change, so it goes through the plan).

## 10. Test count restated in prose (low)

`plans/3-…:21` and `plans/android-phone.md:13` say 31 tests passed on 2026-12-18; there are now 36 (#1's Outcome). Both are dated, so not wrong, but #3's next step says to rerun them anyway.
- **Proposed fix:** leave as dated, or drop the number when #3 is turned into a full plan.
