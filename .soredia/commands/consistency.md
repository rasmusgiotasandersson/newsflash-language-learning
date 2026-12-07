---
description: Read every document in the repo and report internal inconsistencies
---

Read every tracked file in this repo — all of it, not a sample — and report anything that doesn't hang together, the way a diligent colleague would if they sat down and read the whole thing in one go.

That is the instruction. Everything below is method, **not a scope limit**. An inconsistency of a kind nobody anticipated is the most valuable thing you can return, and it counts fully even though it appears nowhere here. Working a list and stopping is the failure mode to avoid.

Report only — `/fix-consistency` is what works through them afterwards.

Read `scratch/consistency-resolved.md` first, if the repo has one. Anything recorded there as deliberate does not get raised again unless the situation behind it has changed — that file exists so the same apparent inconsistency isn't investigated twice.

This file is deliberately free of project specifics so that it stays portable. Everything about a particular repo is derived at run time, per step 1. Keep it that way.

## 1. Learn the repo's own account of itself

Read its entry points first — README, AGENTS.md or equivalent, any index or table of contents. Work out what it says about how it is organised, which document owns which kind of claim, and any stated rules about single sources of truth, duplication, or what belongs where.

Then hold it to that account. A repo diverging from how it describes itself is a finding in both directions: the documents may have drifted, or the description may be stale.

## 2. Read for comprehension

Build your own picture of what the repo claims — what is being done, by whom, on what basis, by when. Then look for everything that doesn't fit that picture. Most of what a careful reader catches is a mismatch, not a violation of a named rule.

## 3. Sweep for the recurring kinds

Priors, not a checklist. Weight them, then keep looking.

- **Dates and deadlines.** Dates passed but still written as upcoming; open items past their date; weekday names that aren't that weekday. Compute these in the shell rather than by inference — inference is where this class of error comes from in the first place.
- **Outward-facing claims vs their source of truth.** Anything sent, published, or handed to someone outside the repo must match the document that owns the underlying facts. Highest consequence, because it reaches people who can't check it.
- **Decisions recorded only in commit messages.** Check the log for reasoning that never reached a document, and for open questions still listed open after being settled.
- **A rule changed in one place, surviving in another.** When a criterion, filter or convention changes, it usually persists somewhere it was applied.
- **The same argument or text in two places**, which drifts the way two copies of anything drift.
- **Indexes vs what they index.** Entries, owners and dates must agree in both directions; nothing listed that doesn't exist, nothing existing unlisted.
- **Links and paths** that no longer resolve.
- **Derived numbers restated in prose**, which go stale when the source they were derived from changes.

## Reporting

Group by consequence, worst first. For each: `file:line`, what contradicts what, and a proposed fix.

Report them in your response, and also write them to `scratch/consistency-open.md` in the same order, so a fix session can pick them up later without re-scanning.

Don't flag wording preferences, and don't re-raise decisions the docs or commit history show were taken deliberately.
