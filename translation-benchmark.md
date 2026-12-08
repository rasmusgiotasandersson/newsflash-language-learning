# Translation benchmark

A plan to compare models on OpenRouter for the app's translation and matching, so the default model rests on measurements rather than a few spot checks. It runs only once the owner signs off on the plan and its cost, budgeted at under a dollar of OpenRouter credit.

## What it answers

- Which model gives the best translations, and the most accurate links between source and translation, for its price.
- Whether the best default depends on the language translated into. Haiku 5.5 is good into English and poor into Swedish (see [PROJECT.md](PROJECT.md)).
- How fast each model is: time until the first paragraph shows, and until the text is done.
- What each model costs per article.

## Test set

- **Texts:** the opening of 4 articles, fetched on one day and frozen for every model: 2 German from Tagesschau, 2 French from franceinfo. Each opening is the headline, the lead and the first paragraphs, about 250 words: enough for three chunks, as the app sends them. Translation errors show within a few paragraphs, so whole articles would add cost more than information. The text is kept in a folder git ignores. Committing it would republish it (see Open source and copyright in [PROJECT.md](PROJECT.md)).
- **Languages translated into:** English, Swedish and Spanish. That covers one language each model knows best, one small language close to German, and one Romance language. 4 texts into 3 languages make 12 runs.
- **Method:** each text goes through the app's own code (`translate.ts`, `markup.ts`), with the same prompt, chunking and four calls at a time as the app, and streaming on.

## Models

The candidates span the price range. Prices are OpenRouter's per million tokens, read from its model list on 2026-12-08. The budget goes where OpenRouter is the only way to reach a model.

- **Claude Haiku 5.5** (the current default) and **Claude Sonnet 5.5** (the quality reference): all 12 runs through Claude Code, which costs no OpenRouter credit and runs the same models. One run each on OpenRouter measures their speed and cost there.
- **GPT-6 Luna** (the same price as Haiku), **Mistral Large 4** (low-priced, from a European lab), **Qwen4 35B-A3B** (an open model, very cheap) and **DeepSeek V4.1 Flash** (the cheapest): all 12 runs.
- **GPT-6.1 Terra** and **Gemini 4 Hydrogen** (mid-priced): 4 runs, one German and one French text into Swedish and Spanish. Into English every model tested so far has done well, so the languages where models differ get the runs. These two cost ten or more times as much as the cheap models, so they only earn their place by clearly beating Sonnet's quality per dollar or the cheap models' quality; 4 runs show that much.

## What is measured

Measured automatically, for every run:

- **Format:** the share of paragraphs that come back in a form the app can read.
- **Right language:** the share of paragraphs written in the language asked for.
- **Linking:** the share of source words linked to the translation, and the share of word numbers the app had to correct.
- **Speed:** seconds until the first paragraph shows, and until the text is done. Only OpenRouter runs count, since Claude Code adds its own start-up time.
- **Cost:** what OpenRouter reports for each call, which also gives the real cost per article.

Judged by a reader:

- **Translation quality and matching:** Claude Opus 5.5, run through Claude Code so it costs no OpenRouter credit, rates each paragraph's translation for accuracy and naturalness from 1 to 5. It also checks 20 random links per run: does the highlighted part of the translation really mean the highlighted source words? It doesn't see which model wrote what. A Claude judge may favour Claude models, so the owner also spot-checks one text per language side by side, again without model names.

## Steps

1. **Trial run:** 1 text into Swedish, every model, to catch models that can't follow the format or can't turn reasoning off. Its cost counts within the budget.
2. **Full run:** the rest of the runs. A model that failed the trial is dropped, and its share of the budget is not spent.
3. **Judging:** Opus through Claude Code.
4. **Report:** a table per language of quality, link accuracy, speed and cost per article, with a recommended default. The report replaces this plan's open parts in this document.

The run uses an OpenRouter key made for it, with a credit limit of $1 set in OpenRouter, so it cannot spend more. The owner runs the command with that key in their own terminal: the agent never handles the key. If the trial shows a model costing far more than estimated, for instance because it thinks before answering, that model is dropped before the full run.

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
| GPT-6 Luna          | 0.10          | 0.50           | 12              | 3534                 | 4700                  | 1.3    | 0.04   | 0.27      |
| Mistral Large 4     | 0.70          | 2.10           | 12              | 3534                 | 4700                  | 1.3    | 0.19   | 1.23      |
| Qwen4 35B-A3B       | 0.06          | 0.36           | 12              | 3534                 | 4700                  | 1.3    | 0.03   | 0.19      |
| DeepSeek V4.1 Flash | 0.02          | 0.20           | 12              | 3534                 | 4700                  | 1.3    | 0.02   | 0.10      |
| GPT-6.1 Terra       | 1.00          | 5.00           | 4               | 3534                 | 4700                  | 1.3    | 0.14   | 2.70      |
| Gemini 4 Hydrogen   | 1.50          | 7.50           | 4               | 3534                 | 4700                  | 1.3    | 0.21   | 4.06      |

<!-- FORMULAS:
Per run ¢ = round((`Input $ per M` * `Input tokens per run` + `Output $ per M` * `Output tokens per run`) / 10000, 2)
Cost $ = round(`Per run ¢` * `OpenRouter runs` * `Margin` / 100, 2)
-->
