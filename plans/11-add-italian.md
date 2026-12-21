# Add Italian as a language to learn

Scope: project

## What it is about

Rasmus, 2026-12-21: add Italian, so he can try the app as a total beginner in a language he does not know.

## What is known

A source has to allow a browser to fetch it from another site (the cross-origin rules in [PROJECT.md](../PROJECT.md) "Platform"). Checked on 2026-12-21: Corriere della Sera's feed and article pages allow it, but its feed was stale (items from 2024) and its articles are partly behind a paywall. La Stampa's feed allows it; the feed address redirected and could not be fetched in the check. ANSA, Rai News, La Repubblica, AGI and Open do not send the permission header; Il Post, Fanpage and Today refused the request. Euronews Italian refused too. Italian Wikinews allows it but is a small volunteer service, not a paper of record.

## Second check, 2026-12-21 (feeds and pages fetched from a browser page of another origin)

| Source | Feed | Cross-origin | Article text | Verdict |
|---|---|---|---|---|
| La Stampa | `copertina.xml`, 51 items, current | feed and pages allowed (`*`) | in the page for free stories (300-700 words; of the first 20 stories, about half arrive whole); the rest are a paywall frame instead of text | works, by taking the first story that arrives whole |
| Corriere della Sera | frozen: homepage feed ends May 2024, politics Aug 2024, no news sitemap | feed and pages allowed, homepage not | not reached, since nothing current points to a story | no |
| Il Sole 24 Ore | current | allowed | no paragraphs in the static page (paywalled or drawn by script) | no |
| Italian Wikinews | API | allowed | free, but the newest story is from May 2026 and the stories are short volunteer reports, not a paper of record | fallback only |
| ANSA, Rai News, La Repubblica, AGI, Open, Sky TG24, TGcom24, Adnkronos, Il Messaggero, Vatican News, Internazionale | current | no permission header | not reached | no |
| Il Post, Euronews Italian, Il Fatto Quotidiano, RSI, Swissinfo Italian, Avvenire | | refused or no usable feed | | no |

## What needs deciding

Rasmus said on 2026-12-21 to make something happen: La Stampa is built as the Italian source (a worktree on this item), the one option that passes every check. What it costs: the top story is often a paid one, so "the top story" becomes "the first story of the day's cover feed that arrives in full", the way German already skips live blogs; a story gifted for the day by the paper may arrive whole for one reader and paywalled for another; the paper's terms for automated reading are not checked. If those matter more than a paper of record, the alternatives are Italian Wikinews (always open, few and short stories), or a small proxy of the project's own that adds the permission header for ANSA or Rai News (any paper, but a server of ours, which the design so far avoids).

## Outcome

Built on 2026-12-21 at Rasmus's word to make something happen, with La Stampa as the source (`app/src/lib/sources.ts`, `languages.ts`): the cover feed, then the first story that arrives whole with at least four paragraphs; stories behind the paywall come with a subscription frame instead of text and are skipped. Checked by running the same selection against the live feed from a browser page of another origin (three stories in a row, 330-515 words, correct paragraph and lead split) and by the type checker and the 36 existing tests; the whole app was not run with a translation, because another dev server held the project's lock. Chosen by the agent and ratified by Rasmus the same day ("Keep La Stampa"; logged in `DECISIONS.md`); the alternatives and what each costs are in the table above. Not done: the paper's terms of use, and a trademark-style look at whether a paper may be fetched by a reader's own browser for translation, are unchecked.
