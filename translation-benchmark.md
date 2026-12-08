# Translation benchmark

A plan to compare models on OpenRouter for the app's translation and matching, so the default model rests on measurements rather than a few spot checks. It runs only once the owner signs off on the plan and its cost.

## What it answers

- Which model gives the best translations, and the most accurate links between source and translation, for its price.
- Whether the best default depends on the language translated into. Haiku 5.5 is good into English and poor into Swedish (see [PROJECT.md](PROJECT.md)).
- How fast each model is: time until the first paragraph shows, and until the article is done.
- What each model costs per article, and so per reader per month.

## Test set

- **Articles:** 6, fetched on one day and frozen for every model: 3 German from Tagesschau, 3 French from franceinfo. Their text is kept in a folder git ignores. Committing it would republish it (see Open source and copyright in [PROJECT.md](PROJECT.md)).
- **Languages translated into:** English, Swedish and Spanish. That covers one language each model knows best, one small language close to German, and one Romance language.
- **Method:** each article goes through the app's own code (`translate.ts`, `markup.ts`), with the same prompt, chunking and four calls at a time as the app, and streaming on.

## Models

The candidates span the price range. Prices are OpenRouter's per million tokens, read from its model list on 2026-12-08.

- **Claude Haiku 5.5:** the current default.
- **Claude Sonnet 5.5:** the quality reference, and the default through Claude Code.
- **GPT-6 Luna:** the same price as Haiku.
- **GPT-6.1 Terra:** mid-priced.
- **Gemini 4 Hydrogen:** mid-priced.
- **Mistral Large 4:** low-priced, from a European lab.
- **Qwen4 35B-A3B:** an open model, very cheap.
- **DeepSeek V4.1 Flash:** the cheapest.

## What is measured

Measured automatically, for every article, language and model:

- **Format:** the share of paragraphs that come back in a form the app can read.
- **Right language:** the share of paragraphs written in the language asked for.
- **Linking:** the share of source words linked to the translation, and the share of word numbers the app had to correct.
- **Speed:** seconds until the first paragraph shows, and until the whole article is done.
- **Cost:** what OpenRouter reports for each call.

Judged by a reader:

- **Translation quality and matching:** Claude Opus 5.5, run through Claude Code so it costs no OpenRouter credit, rates each paragraph's translation for accuracy and naturalness from 1 to 5. It also checks 20 random links per article: does the highlighted part of the translation really mean the highlighted source words? It doesn't see which model wrote what. A Claude judge may favour Claude models, so the owner also spot-checks one article per language side by side, again without model names.

## Steps

1. **Trial run:** 1 article into 1 language, every model, to catch models that can't follow the format or can't turn reasoning off. It costs about a twentieth of the full run.
2. **Full run:** the whole test set. A model that failed the trial is dropped.
3. **Judging:** Opus through Claude Code.
4. **Report:** a table per language of quality, link accuracy, speed and cost per article, with a recommended default. The report replaces this plan's open parts in this document.

The run uses an OpenRouter key made for it, with a credit limit set in OpenRouter, so it cannot spend more than signed off. The owner runs the command with that key in their own terminal: the agent never handles the key.

## Cost estimate

Token counts come from one real response: the system prompt is 2,609 characters, the input is about 11 characters per source word, and the output (translation plus glossary) about 56 characters per source word. Characters per token is set low on purpose, to round the estimate up. A call is one chunk: the first chunk of an article holds about 60 words and the rest about 160 each.

| Articles | Words per article | Target languages | System chars | Input chars per word | Output chars per word | Chars per token | Source words | Calls | Input tokens | Output tokens |
| -------: | ----------------: | ---------------: | -----------: | -------------------: | --------------------: | --------------: | -----------: | ----: | -----------: | ------------: |
| 6        | 450               | 3                | 2609         | 11.1                 | 56.4                  | 3               | 8 100        | 72    | 92 586       | 152 280       |

<!-- FORMULAS:
Source words = `Articles` * `Words per article` * `Target languages`
Calls = `Articles` * `Target languages` * (1 + round((`Words per article` - 60) / 160 + 0.49))
Input tokens = round(`Calls` * `System chars` / `Chars per token` + `Source words` * `Input chars per word` / `Chars per token`)
Output tokens = round(`Source words` * `Output chars per word` / `Chars per token`)
-->

Per model, with the token counts above copied in, and article runs being articles times target languages. The margin covers retries and models that think a little before answering even with reasoning off. Cost per reader per month assumes two articles a day into one language.

| Model               | Input $ per M | Output $ per M | Input tokens | Output tokens | Margin | Article runs | Full run $ | Per article ¢ | Reader per month $ |
| ------------------- | ------------: | -------------: | -----------: | ------------: | -----: | -----------: | ---------: | ------------: | -----------------: |
| Claude Haiku 5.5    | 0.10          | 0.50           | 92586        | 152280        | 1.5    | 18           | 0.13       | 0.47          | 0.28               |
| Claude Sonnet 5.5   | 2.00          | 10.00          | 92586        | 152280        | 1.5    | 18           | 2.56       | 9.49          | 5.69               |
| GPT-6 Luna          | 0.10          | 0.50           | 92586        | 152280        | 1.5    | 18           | 0.13       | 0.47          | 0.28               |
| GPT-6.1 Terra       | 1.00          | 5.00           | 92586        | 152280        | 1.5    | 18           | 1.28       | 4.74          | 2.84               |
| Gemini 4 Hydrogen   | 1.50          | 7.50           | 92586        | 152280        | 1.5    | 18           | 1.92       | 7.12          | 4.27               |
| Mistral Large 4     | 0.70          | 2.10           | 92586        | 152280        | 1.5    | 18           | 0.58       | 2.14          | 1.28               |
| Qwen4 35B-A3B       | 0.06          | 0.36           | 92586        | 152280        | 1.5    | 18           | 0.09       | 0.34          | 0.20               |
| DeepSeek V4.1 Flash | 0.02          | 0.20           | 92586        | 152280        | 1.5    | 18           | 0.05       | 0.18          | 0.11               |

<!-- FORMULAS:
Full run $ = round((`Input $ per M` * `Input tokens` + `Output $ per M` * `Output tokens`) * `Margin` / 1000000, 2)
Per article ¢ = round((`Input $ per M` * `Input tokens` + `Output $ per M` * `Output tokens`) / 10000 / `Article runs`, 2)
Reader per month $ = round(`Per article ¢` * 60 / 100, 2)
-->
