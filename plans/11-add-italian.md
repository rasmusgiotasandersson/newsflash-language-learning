# Add Italian as a language to learn

Scope: project

## What it is about

Rasmus, 2026-12-21: add Italian, so he can try the app as a total beginner in a language he does not know.

## What is known

A source has to allow a browser to fetch it from another site (the cross-origin rules in [PROJECT.md](../PROJECT.md) "Platform"). Checked on 2026-12-21: Corriere della Sera's feed and article pages allow it, but its feed was stale (items from 2024) and its articles are partly behind a paywall. La Stampa's feed allows it; the feed address redirected and could not be fetched in the check. ANSA, Rai News, La Repubblica, AGI and Open do not send the permission header; Il Post, Fanpage and Today refused the request. Euronews Italian refused too. Italian Wikinews allows it but is a small volunteer service, not a paper of record.

## What needs deciding

Rasmus: which source. Options: La Stampa or Corriere after a closer check; Italian Wikinews (free, open, always allowed, but few stories); a small proxy of the project's own that adds the permission header for a chosen publisher (works with any paper, but it is a server of ours, which the design so far avoids). A recommendation after a closer look at La Stampa and Corriere.
