# Module: design

An optional module for projects that make something people will see: an app, a site, a deck, a product with a name. It has the agent work the way a senior designer at a good studio works with a founder or product manager: the designer leads the process and brings expertise and opinions, the person in the driver's seat brings the knowledge of the product and makes the decisions. It goes from the values and feel the product should carry all the way to a finished visual identity, and optionally a name, that fits this product and nothing else.

A project adopts it with a line among the project-specific rules in its root `AGENTS.md`, such as: `Design work follows the design module, [.hemvist/modules/design/design.md](.hemvist/modules/design/design.md).` The agent reads this file when design work starts; it is not preloaded into every session.

## Terms

- **Brand**: what people think and feel about the product, built from everything they meet: its name, look, words and behaviour. The **identity** is the visible part: name, logo, type, colour, shapes, imagery, motion and voice.
- **Brief**: the agreed description of the problem the design has to solve, written before any design starts.
- **Direction** (or territory): one coherent proposal for how the brand could look and sound, shown on a **board**, one page that shows type, colour, a sample screen and sample copy together.
- **Design tokens**: the identity's decisions as named values (colours, fonts, sizes, spacing, corner radius) in one file that the product's code reads, so a change happens in one place.
- **Serif / sans-serif**: typefaces with or without the small strokes at the ends of letters. Families within them are described where they are used below.
- **Contrast ratio**: how far apart two colours are in lightness, from 1:1 (identical) to 21:1 (black on white). **WCAG**, the Web Content Accessibility Guidelines, asks for at least 4.5:1 for body text and 3:1 for large text and interface shapes (its "AA" level). `contrast.py` in this folder computes it; never estimate it by eye.
- **OKLCH**: a way of writing colours as lightness, chroma (how colourful) and hue, built so that equal steps look equal to the eye. Palettes made in it have even steps; palettes made by nudging hex codes rarely do.

## How the collaboration works

- **The designer leads, the person decides.** Run the process, propose with reasons, and say plainly when a request would hurt the work ("a gradient here would make it look like every other AI product, for this reason"). Then accept the decision and record it. Never ask the person to design: ask what they know (the product, the people it is for, what it must and must not feel like) and turn that into design.
- **Separate taste from fit.** "I like it" and "it works for the people this is for" are different statements; both are worth hearing, and the second wins. When the person's own taste and the audience pull apart, name it.
- **Brain-dump first, then targeted questions.** Ask the person to talk freely about the product and how it should feel; organise what they say, then ask only what is missing. Never send a long questionnaire.
- **Show, don't describe.** Every proposal is a rendered board, not a paragraph about one. Open the rendered page at its real size, look at it, and refine what is actually visible before showing it.
- **Everything lands in the project.** Decisions and their reasons go in the brand document as they are made, so a later session, another agent or a hired designer can carry on from the repo alone.

## Where things live

Start with one folder, `brand/`, and grow it only when something needs more:

- `brand/brand.md`: the brief, the values and feel, every decision with its reason, and the rules for using the identity. One document that grows.
- `brand/directions/<name>.html`: the boards for each direction, kept after a choice is made so the reasoning stays visible.
- `brand/tokens.css`: the final design tokens as CSS custom properties (named values a page's styles refer to), plus a copy in whatever format the product's code needs.
- `brand/board.html`: the chosen identity on one page. Add it, and each direction board, to `deliverables.toml` so they open from the project's overview.
- Fonts the product uses are stored in `brand/fonts/` with their licence files, so the product works offline and the licence travels with them.

## 1. Discovery: the brief

Before any colour or font, agree on the problem. Get the person talking about these, in their own order:

- **What it is and what it does**, in one sentence a stranger would understand.
- **Who it is for**, as specific people in a specific moment: who opens it, where they are, what they were doing just before, what state they are in (rushed, curious, anxious, bored, proud).
- **The job of the brand**: what has to be true in someone's head after ten seconds with it. Usually one thing: "this is trustworthy with my money", "this is for people like me", "this is fun enough to come back to".
- **The category and its default look.** Every category has one: fintech is navy and blue with a geometric sans, health is teal and white with soft rounded shapes, AI products are purple-to-blue gradients with sparkles. Name the default so the work can decide where to follow it (for recognition) and where to leave it (to be remembered).
- **Competitors and neighbours**: three to five, with what each looks like and feels like. These set what the product must not be mistaken for.
- **Constraints**: existing assets that must stay, where it will be seen (phone, print, a slide, a street sign), languages and scripts, accessibility needs, budget for paid fonts or illustration.

Write the brief at the top of `brand/brand.md`, read it back, and get a yes before moving on. A brief the person does not recognise is the most expensive mistake in the whole process.

## 2. Values and feel

Turn the brief into the feeling the brand has to create. Three tools, used together:

**What we want to elicit, and what we must never elicit.** Two short lists of feelings, each item a word or a phrase. The second list matters as much as the first and is usually more useful: "never cheap, never salesy, never childish, never corporate, never like an AI demo". Ask about the worst thing someone could think on first sight; that is usually the first item.

**Is / is not.** Pairs that set the edges: "confident, not loud", "warm, not cute", "precise, not cold", "playful, not silly", "premium, not exclusive". Each pair rules out the bad version of a good quality, which is where most brands go wrong.

**Where it sits on the scales.** Place the brand on each scale, with a reason for each placement:

| Scale | One end | Other end |
|---|---|---|
| Tone | Formal | Lighthearted |
| Temperature | Cool | Warm |
| Volume | Quiet | Loud |
| Era | Classic | Contemporary |
| Hand | Precise, engineered | Organic, made by hand |
| Reach | Exclusive | For everyone |
| Pace | Calm | Energetic |
| Role | Expert who guides | Friend who joins in |

Not every scale needs a position, and the same brand can move a little by context: an error message can be gentler than a pricing page, a celebration can be louder than a settings screen. Write down where it may move and how far.

**References from outside the category.** Ask the person for three things they love and three they dislike, from anywhere: a book cover, a shop, a magazine, a train station's signs, a label, a building. For each, ask what it is about it. References from outside the category are where distinctive ideas come from; references from inside it pull the work back to the default.

Record all of it in `brand/brand.md`. From here on, every design choice is justified by pointing at something in this section.

## 3. From feel to choices

How the feel turns into concrete decisions. These are starting points from practice, not laws; the board is where they are tested.

**Type.** Typeface choice carries more of the feeling than any other single decision. Pick a primary family for headings and one for running text (they may be the same), and a monospace only if the product shows code or numbers that must line up.

- *Old-style and humanist serifs* (from book printing, with gentle contrast between thick and thin strokes): literary, trustworthy, warm, considered. Good for products about thinking, reading, money handled with care. Open examples: Source Serif 4, Newsreader, Literata, EB Garamond.
- *High-contrast serifs* (very thin hairlines against thick strokes): elegant, fashionable, editorial, sometimes expensive and distant. Best at large sizes. Examples: Fraunces (which also has softer, quirkier settings), Instrument Serif, Playfair Display.
- *Slab serifs* (thick, blocky ends): sturdy, friendly, confident, a little workmanlike. Examples: Roboto Slab, Zilla Slab, Bitter.
- *Grotesque and neo-grotesque sans* (the plain sans-serifs of Swiss design): neutral, matter-of-fact, modern, can feel anonymous if nothing else carries character. Examples: Inter, Hanken Grotesk, Schibsted Grotesk, Public Sans.
- *Geometric sans* (built from circles and straight lines): clean, modern, optimistic, cold at small sizes or rounded and playful. Examples: Outfit, Manrope, Jost.
- *Humanist sans* (shapes from handwriting): approachable, warm, very readable. Examples: Source Sans 3, Fira Sans, Atkinson Hyperlegible (designed for low vision).
- *Characterful sans* (with quirks that are noticed): contemporary, confident, a little opinionated. Examples: Bricolage Grotesque, Space Grotesk, Syne.
- *Monospace* (every letter the same width): technical, honest, precise. Examples: JetBrains Mono, IBM Plex Mono.
- *Display and script faces*: for a logo or one headline, never for running text.

Prefer fonts under the SIL Open Font License (OFL), free to use, embed and ship; record each font's licence in `brand/brand.md`. A paid font is fine when the person agrees to the cost. Check that a font covers every language and script the product needs, and that its figures (digits) suit the product: tabular figures line up in tables, old-style figures sit nicely in text.

Type is also size, weight and spacing: a calm, formal brand uses fewer sizes with more space between them; an energetic one uses big jumps in size and tighter headlines. Set a type scale (the fixed list of sizes the product uses) and keep to it.

**Colour.** Start from meaning and context, not a favourite hue.

- Decide the role first: one dominant brand colour, a set of neutrals (greys) and at most one accent. Most of every screen is neutrals and the brand colour is used with intent.
- Tint the neutrals toward the brand's temperature: warm greys for a warm brand, cool greys for a cool one. Pure greys are the single biggest source of the anonymous look.
- Saturation and lightness carry energy and formality: muted, deep colours read as serious and premium; bright, saturated ones as energetic and young; pastels as gentle and sometimes childish.
- Check meanings for the product's markets: red is danger in one place and luck in another, green is money in one and health in another.
- Build the palette in OKLCH so steps are even, then compute the contrast of every text and background pair the product will use with `contrast.py`. A palette that fails contrast is not finished, however good it looks.
- Choose between light and dark as a brand decision, not a fashion: dark reads as night, focus, media, technical; light reads as paper, daylight, openness. Make the other mode only if the product needs it.

**Shape and space.** Corner radius, line weight and density say a lot: sharp corners and thin rules read as precise and formal; large radius and soft shadows read as friendly and casual, and also as generic when every card has them. Generous space reads as calm and premium; density reads as powerful and expert.

**Imagery and illustration.** Decide what pictures are: photographs (of what, lit how), illustration (in which hand), diagrams, or none. One consistent hand beats a mix. Generic stock illustrations of people with blob shapes say "template".

**Motion.** How things move: quick and precise, soft and easing, bouncy. Little motion reads as serious, playful motion as lighthearted. Respect the system setting for reduced motion.

**Voice.** How the product talks is part of the identity. Write three to five rules with an example each ("we say *you'll get a receipt*, not *a confirmation will be issued*"), and a list of words the brand never uses. Words that announce AI blandness: unlock, seamless, effortless, supercharge, elevate, revolutionise, harness, in today's fast-paced world.

## 4. Directions

Propose two or three directions, never one (nothing to compare) and never more than three (too many to judge). Make them genuinely different, each a defensible reading of the same brief, not variations in colour.

For each direction, render a board in `brand/directions/<name>.html` with:

- a name and one sentence on the idea behind it, tied to the values and feel;
- the type pairing set in real sizes, with a real headline and a real paragraph from this product (never lorem ipsum);
- the palette with each colour's role and its contrast results;
- one realistic screen or page of the actual product, and one small thing (a button, a notification, a card) at true size;
- sample copy in the direction's voice;
- what it risks: where it could tip into the bad side of an is / is not pair.

Look at each rendered board yourself before showing it, at the size people will see it, and fix what looks off.

Present them the way a studio does: remind the person of the brief and the feel first, then each direction with its reasoning, then your recommendation and why. Ask what each one makes them feel, before asking which they like. Mixing parts of two directions is allowed when the parts belong together; say so when they don't.

## 5. Refine into a system

Develop the chosen direction into something the product can use:

- **Tokens** in `brand/tokens.css`: colours by role (background, surface, text, muted text, border, brand, accent, success, warning, danger), the type families and scale, spacing steps, radius, shadow, motion durations.
- **Contrast**: every text and background pair in the tokens checked with `contrast.py`, results recorded.
- **Logo or wordmark**, if the product needs one: usually a wordmark (the name set with care, often with one custom detail) before a symbol. It works in one colour, at 16 pixels as a browser tab icon, and on both light and dark backgrounds.
- **Components**: buttons, inputs, cards, navigation, empty states and error states, rendered on `brand/board.html`.
- **Do and don't**: a short list with pictures of the identity used right and wrong.
- **Apply it**: change the product to use the tokens, then look at the real product, not the board, and refine. The work is done when the product looks like the board.

## 6. Naming (when the product needs a name)

Treat naming as its own small project with its own brief: what the name must suggest, what it must avoid, how it will be said and typed, which markets and languages it has to survive in.

- **Generate widely**, across kinds: descriptive (says what it does), evocative (suggests a feeling or image), metaphor (borrows a world, such as nature or craft), invented (a made word), compound (two words joined), borrowed from another language. Dozens before choosing.
- **Screen the shortlist** for each candidate: easy to say after hearing it once, easy to spell after hearing it once, no unfortunate meanings in the product's languages, no clash with anything notable in the same field, and availability of the domain, the social handles and any package names the product needs. Search the web, and the trademark registers (USPTO in the US, EUIPO in the EU, WIPO internationally) for names in the same class of goods. Say plainly that this screening is not legal clearance; a lawyer does that before money is spent on the name.
- **Show names in use**, not in a list: set in the chosen type, in a sentence, on a sample screen, said aloud in an introduction. A name that looks weak in a list often comes alive in context, and the reverse.
- Record the candidates, the screening results and the reasons for the choice in `brand/brand.md`, so ruled-out names are not checked twice.

## Signs of the anonymous AI look

Check every board and the finished product against this list. Each item is a default someone falls into when no decision was made; the fix is always a specific choice traceable to the brief.

- A system font, or Inter, everywhere, with nothing else carrying character.
- A purple, indigo or violet brand colour, a purple-to-blue gradient, or a glowing dark background with neon accents, in a product that has nothing to do with them.
- Pure greys, pure black text on pure white.
- Every container a card with the same large radius and soft shadow; glass effects for their own sake.
- A centred hero section with a two-line headline, a subheading, two buttons and a screenshot, followed by a grid of three features with an icon each.
- Emoji or sparkle icons standing in for an icon set; icons from three different sets.
- Stock illustrations of faceless people and blobs.
- Copy built from the words listed under voice above, or that could describe any product.
- Everything evenly weighted: no element is clearly the most important, nothing is surprising.

Distinctiveness usually comes from one strong, deliberate element the brand owns (a typeface used boldly, an unexpected colour, a signature shape, a way of writing) and restraint everywhere else. Find that element and protect it.

## Respect what belongs to others

Draw on references, never copy them. Don't reproduce another brand's logo, distinctive colours, typeface pairing or trade dress (the overall look that identifies a product), and don't design to be mistaken for an existing product. Use fonts, photographs and illustrations only under licences that allow it, and record those licences.
