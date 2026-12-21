# Brand: Newsflash (working name: language-learning)

Drafted 2026-12-21 by an agent following [the design module](../modules/design/design.md), from the project's own documents and Rasmus's description, for him to react to. It was not worked out in conversation: the brief and the feel are the agent's reading, and nothing here is settled until Rasmus has said yes to it. Plan item [#7](../plans/7-design-run-and-readme-pitch.md).

## Brief

- **What it is.** A web app that fetches the day's top story from a paper of record in the language you are learning, sets it beside a translation into one you know, lights up the matching passage on the other side when you touch a word or phrase, shows how it sounds, and turns exactly the words you looked up into flashcards with spaced repetition.
- **Who it is for, in what moment.** Adults past the beginner stage who want to read a country's news and see how the world looks from there, more than to order coffee: curious, a little proud of their reading, tired of apps that talk to them like children. The moments: a coffee at the laptop in the morning, or the commute, phone in hand, with ten minutes.
- **What has to be true after ten seconds.** "This is for people who read. I'll understand a real article today."
- **The category's default look.** Bright green and cartoon (owl, mascots), streak flames, XP and levels, confetti and a cheerful voice; or, in the reading-tool corner, a browser-extension look with yellow highlights on a white page.
- **Neighbours (from App Store and Play searches, December 2026):** Duolingo and Babbel at the large end; for news and reading, Readle (formerly Langster), Duoreader, ReadLingua, Bouquino, NewsLearner, Newsdle, WireLingo, The News In Twos and Libera. The product must not be mistaken for any of them.
- **Constraints.** A static web app and progressive web app on phone and laptop, no store; the interface is in the language you know (English or Swedish today), the articles in German and French, so the type needs umlauts, ß, accents and IPA; open-source fonts only; no illustration budget; the publishers' articles are never reproduced in the repository, so samples are invented.

## Values and feel

- **What we want to elicit:** being taken seriously, curiosity, quiet pride, calm focus.
- **What we must never elicit:** childish, gamified, guilt about a streak, school, "AI demo".
- **Is / is not:** literate, not academic. Serious, not stiff. Calm, not sleepy. Warm, not cute. Confident, not loud.
- **Scales.** Tone: formal-leaning. Temperature: neutral to warm. Volume: quiet. Era: classic, made modern. Hand: precise. Reach: for everyone who reads. Pace: calm. Role: an editor at your side. It may move: a little warmer when a word comes back that you now know.
- **References from outside the category.** Not yet asked. Rasmus: three things you love and three you dislike, from anywhere, and what it is about each. The newspaper register below is the agent's reading of the product, not a reference of his.

## Directions

Three boards, rendered and checked, with an invented sample article (none of a publisher's text is used):

- [A, Broadsheet](directions/broadsheet.html): newsprint, ink, one edition red and a highlighter yellow; Newsreader and Source Sans 3.
- [B, Kiosk poster](directions/poster.html): a Swiss poster; cobalt for the language you learn and tangerine for the one you know; Bricolage Grotesque and Hanken Grotesk.
- [C, Night reader](directions/night.html): a reading lamp over a dark desk; ink-blue, paper-coloured text, one amber glow; Source Serif 4 and Source Sans 3.

**Recommendation: A, Broadsheet, with C as its night edition.** The product's whole interaction is two columns of text with a highlighter between them, which is a newspaper reading experience; only A makes that the identity and leaves the owl-and-streak category default entirely, and it treats the reader as the grown-up they are. The one strong element A owns is the highlighter: the linked pair is the only bright thing on the page. B is the freshest and best at marking which side is which, but its two saturated colours and heavy headlines say "young design-led app", and a news reader is read at length; C is the right answer for late reading, so it joins A as a dark set in the tokens (mixing parts of two directions is allowed when the parts belong together). What each makes Rasmus feel is the question that decides it.

## The chosen system (A with C's night set, pending Rasmus)

- **Type.** Newsreader for headlines and the story, Source Sans 3 for interface and IPA. Scale in [tokens.css](tokens.css): 13, 16, 18, 24, 32, 44, 56 px; the story is set at 18 px or larger with a line height of about 1.55 and a line length near 45 characters. Both SIL OFL, files (with the latin-ext subset for umlauts and accents) and licences in [fonts/](fonts/). **Open issue: IPA.** The free web subsets of both fonts drop the combining marks that IPA uses (a non-syllabic mark under a vowel, for instance), so a transcription like [ˈhaʊ̯sˌhalt] falls back to a system font for those marks and can look uneven. The fix is a font file with full IPA coverage (Charis SIL or Noto Sans, both OFL, in their complete form) for the pronunciation lines only; not done here.
- **Colour.** Newsprint `#EFEDE6`, page `#FAF9F5`, ink `#151412`, grey ink `#5D5A52`, rule `#D3CFC3`, edition red `#B8231A` (kickers, the due count, the one action), highlighter `#FFE680` (the linked pair; never text), wine `#7D1D3F` for errors so that red stays the edition's colour. The night edition is `#0B1220` with paper-coloured text and an amber lamp `#F2B544`. The browser's colour-scheme setting chooses between them.
- **Shape and space.** Small radii (3 and 4 px), hairline and double rules in the nameplate style, a narrow measure for the story; no cards with soft shadows, no gradients.
- **Imagery.** The words are the picture. No illustration, mascots or flags. The publisher's own photo is not used (the app shows the text only).
- **Motion.** The highlight fades in over 120 ms; nothing bounces. None under the reduced-motion setting.
- **Voice.** An editor's: *Haushalt, der: the budget. You've met it three times.* We say *Got it*, never *Amazing!* Never: streak, XP, level up, fire, crush, unlock, hustle, journey.
- **Logo.** The wordmark is *Newsflash* in Newsreader italic semibold between a double rule, like a nameplate. The icon is two text columns with one highlighted line across both; it holds at 16 px. See [board.html](board.html).

### Contrast, computed with `modules/design/contrast.py`

**Light**

| Pair | Colours | Ratio | Level |
|---|---|---|---|
| text on background | `#151412` on `#EFEDE6` | 15.7:1 | AAA |
| text on surface | `#151412` on `#FAF9F5` | 17.5:1 | AAA |
| muted text on background | `#5D5A52` on `#EFEDE6` | 5.9:1 | AA |
| muted text on surface | `#5D5A52` on `#FAF9F5` | 6.5:1 | AA |
| label on brand | `#FFF9F0` on `#B8231A` | 6.1:1 | AA |
| brand-coloured text on background | `#B8231A` on `#EFEDE6` | 5.4:1 | AA |
| danger text on background | `#7D1D3F` on `#EFEDE6` | 8.5:1 | AAA |
| success text on background | `#2F6B4F` on `#EFEDE6` | 5.4:1 | AA |
| warning text on background | `#8A5A00` on `#EFEDE6` | 5.1:1 | AA |
| text on the highlighter | `#151412` on `#FFE680` | 14.8:1 | AAA |
| text on the soft highlighter | `#151412` on `#FFF2BD` | 16.4:1 | AAA |
| text on the masthead | `#F2EFE6` on `#151412` | 16.0:1 | AAA |
| label on danger | `#FFF9F0` on `#7D1D3F` | 9.5:1 | AAA |

**Dark**

| Pair | Colours | Ratio | Level |
|---|---|---|---|
| text on background | `#ECE5D3` on `#0B1220` | 14.9:1 | AAA |
| text on surface | `#ECE5D3` on `#111A2B` | 13.9:1 | AAA |
| muted text on background | `#A3ABBB` on `#0B1220` | 8.1:1 | AAA |
| muted text on surface | `#A3ABBB` on `#111A2B` | 7.5:1 | AAA |
| label on brand | `#1A1203` on `#F2B544` | 10.1:1 | AAA |
| brand-coloured text on background | `#F2B544` on `#0B1220` | 10.2:1 | AAA |
| danger text on background | `#F08A7C` on `#0B1220` | 7.7:1 | AAA |
| success text on background | `#8FC48F` on `#0B1220` | 9.3:1 | AAA |
| warning text on background | `#E0B050` on `#0B1220` | 9.4:1 | AAA |
| text on the highlighted pair | `#ECE5D3` on `#5B4410` | 7.3:1 | AAA |
| text on the soft highlight | `#ECE5D3` on `#33290F` | 11.4:1 | AAA |

The highlighter is a background; the text on it is ink.

## Name

The working name is *language-learning*, a description. Brief for a name: it should say that this is about reading the world's news in another language, work for German, French and the languages after them, feel like a grown-up publication and not a school, and be easy to say in English and Swedish.

| Candidate | Kind | In favour | Against |
|---|---|---|---|
| **Newsflash** | metaphor (news bulletin) | Says "news" for anyone searching for the idea or browsing language apps; one short word, easy to say in English and Swedish; "flash" sits next to flashcards; no journalist's jargon | Generic, so it needs the descriptor to be found; "flash" suggests brief and breaking where the app gives one full story a day; several news-learning apps share the "News" prefix |
| Foreign Desk | metaphor (newspaper) | The foreign desk is where a paper handles news from abroad; the reader becomes the one at it; distinctive, and fits the identity completely | "Foreign" reads as othering to some; two words; a newsroom term that means little to the readers it is for; says nothing about language or search |
| Kiosk | metaphor (newsstand) | Short; the same word in German, French and Swedish; friendly | Generic and weak as a mark; many products named Kiosk (`kiosk` on npm, a GitHub project with 3.5k stars, GlobalExam's Kiosk feature) |
| Interlinear | descriptive (scholarly) | Names the side-by-side idea precisely | Few people know the word; four syllables; Obsidian and HypLern already use it |
| Broadsheet | metaphor (newspaper) | The paper of record's own word | Means a paper size and a style; `broadsheet` is taken on npm and as `.com`; weaker than Newsflash |

Screening, December 2026: GitHub names and npm packages looked up by script, the App Store and Play searched through the web with the product's description, domains through DNS. No language-learning app named Newsflash, Foreign Desk or Broadsheet turned up (a news-learning app called WireLingo exists; Kiosk and Interlinear do appear in the field); `foreigndesk.io` showed no name servers at the time (`.com` and `.app` are taken). Newsflash, screened on 2026-12-21 the same way: GitHub has several unrelated projects of the name (a news-feed reader on Flathub, an Android news app, an R package) and none in language learning; the App Store search found the news-learning apps NewsLearner, Newslang, Newsdle, Readle and Bouquino and none called Newsflash; `newsflash` is taken on npm and `newsflash.app` and `newsflash.io` have name servers, while `newsflashlanguage.com` has none. This is not legal clearance and not a trademark search: the registers (USPTO, EUIPO, WIPO) have not been searched and a lawyer should do that before money is spent on the name.

**Recommendation: Newsflash** (Rasmus, 2026-12-21, replacing Foreign Desk). Its audience is learners, not journalists: *news* in the name tells a newcomer what the app is and is the word someone searching for the idea would try, and it is shorter than Foreign Desk. The risks to weigh: it is generic, so the descriptor *Language Learning* does the distinguishing, and *flash* suggests brief where the app gives one full story a day, which the tagline carries. Foreign Desk, distinctive but a newsroom insider's word, is the alternative; *Kiosk* is the neutral fallback.

Not yet changed anywhere in the product: the app is still called language-learning, and its storage and manifest names are unchanged.

**How the name is used** (Rasmus, 2026-12-21): the logo and the app's own screens say only *Newsflash*; the app store listing and the GitHub title say *Newsflash Language Learning*, so a newcomer sees what it is and people who know it can still find it. The descriptor is a proposal.

## Decisions for Rasmus

1. Does the brief read true?
2. Which direction, or which parts of which? (Recommended: A with C's night set.)
3. The name: Newsflash, Foreign Desk, Kiosk, another, or keep the descriptive one for now.
4. Applying the identity to the app (tokens into `app/src/index.css`, fonts, manifest icon, name, a dark set): done in [#14](../plans/14-apply-the-broadsheet-identity-to-the-app.md).
