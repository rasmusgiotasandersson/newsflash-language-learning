# Test the app privately on an Android phone, over a cable

## Context

The app has only been used on the laptop, and Rasmus wants to switch to the phone. This item is a private test on their own phone, with nothing published (Rasmus, 2026-12-18). Where to publish is a separate item. Background is in [the earlier plan](android-phone.md).

The connection uses `adb` (Android's tool for talking to a phone from a computer), which is already on the Mac. The command `adb reverse` lets the phone open a server on the Mac as `http://localhost:4173`.

## What I recommend: two rounds at the same address

| | Round 1: live version | Round 2: installed version |
|---|---|---|
| What runs | The development server (shows code changes as they are saved) | The built app, as it would be published |
| Translation | Claude Code on the Mac, on the Claude subscription, no key needed | An OpenRouter key (a paid model service), about 40 cents a month at two articles a day |
| Cable | Stays plugged in, Mac awake | Needed to install and update, then should work without it |
| Good for | Finding and fixing phone problems quickly | Everyday use away from the Mac |

Both use `localhost:4173`, so the words and practice history on the phone should carry over. The order matters: the installed version keeps its own copy of the app on the phone, which would hide the live version afterwards.

While round 1 runs, other apps on the plugged-in phone could also reach the Mac's translation endpoint. It can only return text, as Claude's tools are turned off, but it would use the subscription.

## Steps

1. **On the phone (Rasmus):** Settings → About phone, tap **Build number** seven times. In Developer options turn on **USB debugging**. Plug in with a cable that carries data and tap **Allow**.
2. **Round 1:** stop the built-app server now running on port 4173, then in `app/` run `npx vite --host 127.0.0.1 --port 4173 --strictPort` and `adb reverse tcp:4173 tcp:4173`. Open the address in Chrome on the phone.
3. **Fix what the phone shows up.** Each fix gets its own commit, made in a separate working copy as the project's rules say. I ask first if a fix would change what the app does.
4. **Round 2,** once Rasmus is happy: `npm run build`, `npx vite preview` on the same port, then ⋮ → **Add to Home screen** and enter the OpenRouter key in Settings.

To bring the laptop's words over: Export in the laptop's Settings, send the file to the phone, Import there.

## What changes in the project

- No app code unless the test finds a problem.
- [PLAN.md](../PLAN.md): link this plan from the item's line, committed with this file as the claim.
- [DECISIONS.md](../DECISIONS.md): record Rasmus's call of 2026-12-18 to test privately and publish nothing for now.
- At the end: an Outcome section here, and the item moves to [DONE.md](../DONE.md).

## How it will be checked

- `npm test` and `npm run build` in `app/` pass.
- The address answers on the Mac before I ask Rasmus to open it.
- On the phone, in round 1: fetch a German and a French article, tap a phrase, hear a word and read an article aloud, review a card, check the layout.
- In round 2: install, unplug, close and reopen, fetch and translate an article, export the data. Check that the words from round 1 are still there.

None of this has been tried on a real phone yet.

## For you to decide

- **Order.** I recommend both rounds as above. To skip to the installed version, you need an OpenRouter key from the start.
- **Wireless instead.** An earlier reply offered wireless debugging (no cable, same Wi-Fi, Android 11 or later). This item says cable, so the plan uses one. Say if you would rather go wireless; only step 1 and the connecting command change.
