# DECISIONS.md

The calls that shape this project, newest first: when, who made the call, what was decided, and where the substance and the change live. Who is the owner; the owner, on the agent's proposal; or an agent alone, which the owner then ratifies or reverses. The rules are in `.hemvist/AGENTS.md`.

- **2026-12-21** · Rasmus · Conversations leave this repository and its history and stay on this computer, backed up to a private repository of their own on GitHub; the repository is prepared to be made public, which stays his switch. Why: everything that matters from a conversation goes into the files, and conversations are where private matters slip out. The rule is Hemvist core's (#53 there). → `.gitignore`, `transcripts/`
- **2026-12-20** · Owner · The glossary holds only the words and phrases the reader looks up (a click, a tap, or a hover that stays), instead of every word of every article read; the level test becomes an optional check of progress, and glossary entries never looked up or practised are removed. Reason: practice should centre on the words the reader needed help with and chose to highlight. Gives up: words never looked up never reach practice, and a new reader starts with an empty deck. → [#1](plans/glossary-holds-only-the-words-the-reader-looks-up.md), [PROJECT.md](PROJECT.md) "Glossary", "Flashcards", "Level check"
- **2026-12-11** · Owner, on the agent's proposal · When the publisher changes an article, the app shows the new text and keeps the translations of unchanged paragraphs, so an unfinished translation is no longer thrown away. → [PROJECT.md](PROJECT.md) "Sources" (how the first version works)
- **2026-12-10** · Owner, on the agent's proposal · A form's card names which form it is (tense, person, case), from one more field in the model's glossary lines, and waits until its word has been practised or is known. → [PROJECT.md](PROJECT.md) "Flashcards", "Glossary" (how the first version works)
- **2026-12-10** · Owner · Each form met gets a practice card of its own, and the glossary lists every form under its word. → [PROJECT.md](PROJECT.md) "Glossary", "Flashcards"
- **2026-12-10** · Owner · Keep a log of who made each call and when, as a general part of the kit. → `.hemvist/AGENTS.md`, f9836ed
- **2026-12-10** · Owner, on the agent's proposal · A reader can know English or Swedish until features are settled; the other ten languages are set aside. → [PROJECT.md](PROJECT.md) "Several languages", 25fe1a7
- **2026-12-10** · Owner · Ask before widening a request to more languages, sources or platforms, and settle features on languages the owner can check first. → [AGENTS.md](AGENTS.md), 8eebac8
- **2026-12-10** · Agent alone, reversed by the owner · Translate the interface into all twelve known languages. Reversed in 25fe1a7. → e8f40c7
- **2026-12-10** · Owner · The interface is shown in the language being translated into. → [PROJECT.md](PROJECT.md) "Interface language", e8f40c7
- **2026-12-10** · Owner · Numbers show how they are read in their sentence, written out, with their pronunciation. → [PROJECT.md](PROJECT.md) "Pronunciation", 93106b9
- **2026-12-10** · Agent alone, reversed by the owner · Forms met are kept under their base form in the glossary, not as glossary words or flashcards of their own. Reversed the same day: forms get cards of their own. → [PROJECT.md](PROJECT.md) "Pronunciation", a270a6a
- **2026-12-10** · Owner · Hovering shows the form as it stands with its pronunciation, then the base form with its own. → [PROJECT.md](PROJECT.md) "Pronunciation", a270a6a
- **2026-12-09** · Agent alone, ratified by the owner on 2026-12-10 · Speech uses the browser's own voices (the Web Speech API): free and on the device, with quality that depends on the device, instead of a paid speech service. → [PROJECT.md](PROJECT.md) "Pronunciation", 94ff212
- **2026-12-09** · Owner · Phonetic spelling of words, spoken words, and reading the whole article aloud with play, pause and speed. → [PROJECT.md](PROJECT.md) "Pronunciation", 94ff212
- **2026-12-08** · Owner · The default model is DeepSeek V4.1 Flash on OpenRouter and Opus through Claude Code. → [translation-benchmark.md](translation-benchmark.md), 8ee73a5
- **2026-12-08** · Owner · Benchmark cheap OpenRouter models against Claude Opus within a $1 budget, with Opus as the reference. → [translation-benchmark.md](translation-benchmark.md), 2f3d63c
- **2026-12-08** · Agent alone, reversed by the owner · Offer twelve languages a reader can know. Reversed in 25fe1a7. → c612363

Calls made before 2026-12-08's benchmark, including the platform, licence and copyright approach in [PROJECT.md](PROJECT.md), have not yet been reviewed for who made them.
