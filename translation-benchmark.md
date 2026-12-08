# Translation benchmark

A plan to find out whether any cheap model on OpenRouter translates and matches nearly as well as Claude Opus 5.5, so the default model rests on measurements rather than a few spot checks. Claude models stand for the top of the range, with Opus as the reference, and only cheap models are paid for. It runs only once the owner signs off on the plan and its cost, budgeted at under a dollar of OpenRouter credit.

## What it answers

- Whether a cheap model comes close enough to Opus, by the bar below, to be the default, and into which languages.
- Where Haiku 5.5 and Sonnet 5.5 stand against Opus, for comparison. Haiku is good into English and poor into Swedish (see [PROJECT.md](PROJECT.md)).
- How fast each model is: time until the first paragraph shows, and until the text is done.
- What each model costs per article.

## Close enough

A cheap model comes close enough to Opus, into a given language, when all of these hold:

- Its translation scores within 0.3 of Opus's on the 1–5 scale for accuracy and for naturalness.
- At most 5 percentage points fewer of its links are correct than of Opus's.
- Every paragraph is in the language asked for, and at least 98% come back in a form the app can read.

The bar is a starting point for the owner to adjust before the run.

## Test set

- **Texts:** the opening of 8 articles, fetched on one day and frozen for every model: 4 German from Tagesschau, 4 French from franceinfo. Each opening is the headline, the lead and the first paragraphs, about 250 words: enough for three chunks, as the app sends them. Translation errors show within a few paragraphs, so more texts tell more than longer ones for the same cost. The text is kept in a folder git ignores. Committing it would republish it (see Open source and copyright in [PROJECT.md](PROJECT.md)).
- **Languages translated into:** English, Swedish and Spanish. That covers one language each model knows best, one small language close to German, and one Romance language. 8 texts into 3 languages make 24 runs.
- **Method:** each text goes through the app's own code (`translate.ts`, `markup.ts`), with the same prompt, chunking and four calls at a time as the app, and streaming on.

## Models

Prices are OpenRouter's per million tokens, read from its model list on 2026-12-08.

- **Claude Opus 5.5** (the reference), **Sonnet 5.5** and **Haiku 5.5:** all 24 runs through Claude Code, which costs no OpenRouter credit and runs the same models. One run each of Sonnet and Haiku on OpenRouter measures their speed and cost there, since either could be the paid default.
- **GPT-6 Luna** (the same price as Haiku), **Mistral Large 4** (low-priced, from a European lab), **Qwen4 35B-A3B** (an open model, very cheap) and **DeepSeek V4.1 Flash** (the cheapest): all 24 runs on OpenRouter.

## What is measured

Measured automatically, for every run:

- **Format:** the share of paragraphs that come back in a form the app can read.
- **Right language:** the share of paragraphs written in the language asked for.
- **Linking:** the share of source words linked to the translation, and the share of word numbers the app had to correct.
- **Speed:** seconds until the first paragraph shows, and until the text is done. Only OpenRouter runs count, since Claude Code adds its own start-up time.
- **Cost:** what OpenRouter reports for each call, which also gives the real cost per article.

Judged by a reader:

- **Translation quality and matching:** Claude Opus 5.5, through Claude Code, rates each paragraph's translation for accuracy and naturalness from 1 to 5, against the source text. Opus's own translation is shown alongside as a guide to meaning, not as the answer to match, so a different wording that is just as good scores as well. Opus's own translations are rated the same way, which gives the reference score. The judge also checks 20 random links per run: does the highlighted part of the translation really mean the highlighted source words? It doesn't see which model wrote what. A judge may favour its own style, so the owner also spot-checks one text per language side by side, again without model names.

## Steps

1. **Reference:** Opus, Sonnet and Haiku translate the test set through Claude Code.
2. **Trial run:** 1 text into Swedish, every cheap model, to catch models that can't follow the format or can't turn reasoning off. If the trial shows a model costing far more than estimated, for instance because it thinks before answering, that model is dropped.
3. **Full run:** the rest of the runs.
4. **Judging:** Opus through Claude Code.
5. **Report:** a table per language of quality, link accuracy, speed and cost per article, marking which models are close enough to Opus, with a recommended default. The report replaces this plan's open parts in this document.

The run uses an OpenRouter key made for it, with a credit limit of $1 set in OpenRouter, so it cannot spend more. The owner runs the command with that key in their own terminal: the agent never handles the key.

## Cost estimate

Token counts come from one real response: the system prompt is 2,609 characters, the input is about 11 characters per source word, and the output (translation plus glossary) about 56 characters per source word. Characters per token is set low on purpose, to round the estimate up. A call is one chunk: the first chunk of a text holds about 60 words and the rest about 160 each.

| Words per run | System chars | Input chars per word | Output chars per word | Chars per token | Calls per run | Input tokens per run | Output tokens per run |
| ------------: | -----------: | -------------------: | --------------------: | --------------: | ------------: | -------------------: | --------------------: |
| 250           | 2609         | 11.1                 | 56.4                  | 3               | 3             | 3 534                | 4 700                 |

<!-- FORMULAS:
Calls per run = 1 + round((`Words per run` - 60) / 160 + 0.49)
Input tokens per run = round(`Calls per run` * `System chars` / `Chars per token` + `Words per run` * `Input chars per word` / `Chars per token`)
Output tokens per run = round(`Words per run` * `Output chars per word` / `Chars per token`)
-->

Per model, with the token counts above copied in. Runs are on OpenRouter only. The margin covers retries and models that think a little before answering even with reasoning off.

| Model               | Input $ per M | Output $ per M | OpenRouter runs | Input tokens per run | Output tokens per run | Margin | Cost $ | Per run ¢ |
| ------------------- | ------------: | -------------: | --------------: | -------------------: | --------------------: | -----: | -----: | --------: |
| Claude Haiku 5.5    | 0.10          | 0.50           | 1               | 3534                 | 4700                  | 1.3    | 0      | 0.27      |
| Claude Sonnet 5.5   | 2.00          | 10.00          | 1               | 3534                 | 4700                  | 1.3    | 0.07   | 5.41      |
| GPT-6 Luna          | 0.10          | 0.50           | 24              | 3534                 | 4700                  | 1.3    | 0.08   | 0.27      |
| Mistral Large 4     | 0.70          | 2.10           | 24              | 3534                 | 4700                  | 1.3    | 0.38   | 1.23      |
| Qwen4 35B-A3B       | 0.06          | 0.36           | 24              | 3534                 | 4700                  | 1.3    | 0.06   | 0.19      |
| DeepSeek V4.1 Flash | 0.02          | 0.20           | 24              | 3534                 | 4700                  | 1.3    | 0.03   | 0.10      |

<!-- FORMULAS:
Per run ¢ = round((`Input $ per M` * `Input tokens per run` + `Output $ per M` * `Output tokens per run`) / 10000, 2)
Cost $ = round(`Per run ¢` * `OpenRouter runs` * `Margin` / 100, 2)
-->
