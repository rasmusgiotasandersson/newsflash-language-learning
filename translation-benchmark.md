# Translation benchmark

Whether any cheap model on OpenRouter translates and matches nearly as well as Claude Opus 5.5, so the default model rests on measurements rather than a few spot checks. Claude models stand for the top of the range, with Opus as the reference, and only cheap models were paid for. Run on 2026-12-08 for $0.46 of OpenRouter credit, against an estimate of $0.62.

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


## Results

No cheap model is close enough to Opus by the bar above. DeepSeek V4.1 Flash comes nearest, and beats Haiku 5.5, the current default, on accuracy and links in every language at a lower price.

Accuracy and naturalness are the judge's mean scores from 1 to 5. Links correct is the share of 160 sampled links (20 per text) the judge found right. Paragraphs returned is the share of paragraphs that came back in a form the app could read. Not in the language asked counts paragraphs, out of about 55 per model and language. Cost and seconds are per run of about 250 words, the cost as OpenRouter reported it and the seconds as the median. Claude models ran through Claude Code (CC), whose speed is not comparable and which costs no credit.

English:

| Model | Accuracy | Naturalness | Links correct | Paragraphs returned | Not in the language asked | Cost per run (¢) | Seconds per run |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Opus (CC) | 4.88 | 4.73 | 96% | 98% | 0 | – | – |
| Sonnet (CC) | 4.63 | 4.12 | 78% | 97% | 0 | – | – |
| Haiku (CC) | 4.42 | 3.10 | 76% | 100% | 0 | – | – |
| DeepSeek V4.1 Flash | 4.63 | 3.47 | 92% | 100% | 0 | 0.33 | 21 |
| GPT-6 Luna | 4.41 | 4.02 | 49% | 100% | 0 | 0.47 | 28 |
| Qwen4 35B-A3B | 4.00 | 2.78 | 49% | 100% | 3 | 0.28 | 18 |

Swedish:

| Model | Accuracy | Naturalness | Links correct | Paragraphs returned | Not in the language asked | Cost per run (¢) | Seconds per run |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Opus (CC) | 4.97 | 4.95 | 90% | 100% | 0 | – | – |
| Sonnet (CC) | 4.03 | 3.49 | 71% | 88% | 0 | – | – |
| Haiku (CC) | 3.31 | 2.20 | 61% | 100% | 2 | – | – |
| DeepSeek V4.1 Flash | 4.31 | 3.54 | 88% | 100% | 0 | 0.29 | 25 |
| GPT-6 Luna | 4.03 | 3.64 | 54% | 100% | 2 | 0.43 | 19 |
| Qwen4 35B-A3B | 2.36 | 1.61 | 69% | 98% | 5 | 0.37 | 27 |

Spanish:

| Model | Accuracy | Naturalness | Links correct | Paragraphs returned | Not in the language asked | Cost per run (¢) | Seconds per run |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Opus (CC) | 4.98 | 4.93 | 97% | 100% | 0 | – | – |
| Sonnet (CC) | 4.69 | 4.12 | 72% | 98% | 1 | – | – |
| Haiku (CC) | 3.98 | 2.88 | 74% | 100% | 2 | – | – |
| DeepSeek V4.1 Flash | 4.63 | 3.73 | 96% | 100% | 0 | 0.39 | 21 |
| GPT-6 Luna | 4.20 | 3.71 | 69% | 100% | 0 | 0.41 | 25 |
| Qwen4 35B-A3B | 3.51 | 2.53 | 57% | 100% | 4 | 0.31 | 28 |

What the numbers say:

- **DeepSeek V4.1 Flash** is within the bar on links in every language and on accuracy into English, but its translations read clearly less naturally than Opus's (3.5–3.7 against 4.7–5.0). It never wrote in the wrong language and returned every paragraph. A 450-word article costs it about 0.6 cents, so two a day come to about 40 cents a month.
- **GPT-6 Luna** writes more natural translations than DeepSeek, but only half to two thirds of its links are right, which breaks the highlighting the app is built on. OpenAI's filter also refused two German news runs on the first try (*"flagged as potentially violating our usage policy"*); both went through on the retry.
- **Qwen4 35B-A3B** is not usable: weak translations, poor links, and paragraphs in the wrong language.
- **Haiku 5.5** is worse than DeepSeek on accuracy and links everywhere, and poor into Swedish and Spanish.
- **Sonnet 5.5** links worse than Opus and DeepSeek (71–78%). Through Claude Code it sometimes rewrites a paragraph over and over ("Wait — I must fix this output") and never reaches the rest of its chunk, so 12% of Swedish paragraphs went missing. On OpenRouter it cannot turn reasoning off, and one 250-word run cost 9.9 cents, about 30 times DeepSeek.
- **Mistral Large 4** was dropped after the trial: with reasoning it would not turn off, it spent 9 cents thinking and returned no text.
- **Opus 5.5** is the best by a wide margin, but the judge is Opus too and shows its own translation as the guide, so its scores for itself are probably high. The owner's blind spot-check of one text per language, which the plan calls for, is still to do.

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

The runner is `app/src/bench/agent.ts`, with its bookkeeping in `app/bench-server.ts`; both exist only in the development server. Texts and results stay in `app/bench-data/`, which git ignores.

1. **Reference:** Opus, Sonnet and Haiku translate the test set through Claude Code.
2. **Trial run:** 1 text into Swedish, every cheap model, to catch models that can't follow the format or can't turn reasoning off. If the trial shows a model costing far more than estimated, for instance because it thinks before answering, that model is dropped.
3. **Full run:** the rest of the runs.
4. **Judging:** Opus through Claude Code.
5. **Report:** a table per language of quality, link accuracy, speed and cost per article, marking which models are close enough to Opus, with a recommended default.

The run uses an OpenRouter key made for it, with a credit limit of $1 set in OpenRouter, so it cannot spend more. The owner runs the command with that key in their own terminal: the agent never handles the key.

## Cost

Estimated at $0.62, spent $0.46. Sonnet's one OpenRouter run cost nearly twice its estimate, and Mistral's failed trial 9 cents. The cheap models cost between 0.3 and 0.5 cents per run, against estimates of 0.1 to 0.3, because their output ran longer than the one response the estimate was measured on.
