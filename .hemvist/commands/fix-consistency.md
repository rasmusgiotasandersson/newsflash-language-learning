---
description: Work through consistency findings one at a time, fixing what the user approves
---

Work through inconsistency findings with the user, one at a time. They decide what changes; you propose, and apply what they accept.

This file is free of project specifics so that it stays portable. Keep it that way.

## Where findings come from

Start from `scratch/consistency-open.md` if it has anything in it. Otherwise run the consistency check first to produce findings.

Read `scratch/consistency-resolved.md` before presenting anything. A finding already recorded there as deliberate does not get raised again, unless the situation behind it has actually changed — in which case say what changed.

## The loop

Order by consequence, worst first. For each finding:

1. State it in a sentence or two — what contradicts what, and where.
2. Show a diff that fixes it, in the response body.
3. Ask for the verdict as a structured choice, so it takes a click rather than a sentence. In Claude Code that is the AskUserQuestion tool; use whatever equivalent the environment offers, and fall back to asking in prose if there is none. Offer exactly two options — **Accept** and **Reject** — and keep the labels to a line. A menu costs screen space on every finding, so it carries only the two verdicts that are worth a click. Redirecting and stopping are said in chat, which is where the reasoning has to be typed anyway.

Then act on the verdict:

- **Accept** — apply, commit as its own change, and go straight on to the next finding. No need to be told to advance.
- **Reject** — record it in the resolved log with the reason they gave, and go straight on to the next finding.
- **Redirect** — revise using their instructions and show the diff again. Stay on this finding until it is accepted, rejected, or stopped.
- **Stop** — end the process here.

Accept and reject both advance on their own. Only redirect holds position, and only stop ends it.

## On stopping

Write anything still unaddressed back to `scratch/consistency-open.md`, and move everything accepted or rejected into `scratch/consistency-resolved.md` with a one-line note on how it went. The log is the reason the next run doesn't re-investigate what has already been judged, so a rejection is worth recording more carefully than a fix — a fix leaves a commit behind, a rejection leaves nothing.

## Don't

Batch several findings into one diff. Fix anything not approved. Argue a rejection more than once — say the concern, record the decision, move on.
