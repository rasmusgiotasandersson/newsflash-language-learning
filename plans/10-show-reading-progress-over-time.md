# Show reading progress over time

Scope: project

## What it is about

Rasmus, 2026-12-21: track how many words, or what share of each article, a reader gets through over time, and how long it takes, and chart it for them, beside the results of the vocabulary level tests. Reading more of each article, faster, is the visible sign of learning.

## What is known

The app already stores the words looked up, the articles read and the level-test results in the browser's database ([PROJECT.md](../PROJECT.md)). It does not record how far down an article the reader got, or the time spent. Those would be new data, recorded per article: the last paragraph reached, the words in what was read, and the active time.

## What needs deciding

What counts as "read" (the furthest paragraph scrolled to, or touched?), how time is measured without a timer that runs while the tab is idle, and which charts first (share of the article read per day; words read per day; level-test score over time).
