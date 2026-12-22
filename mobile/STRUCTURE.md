# How the app is organised

The app has two parts that change separately.

**Content** (chapters, voice, case studies, glossary) lives in the root of this repository and is served by the website. The app reads it live, so pushing content never needs an app update.

**The app itself** lives in `mobile/www`. Changes there are packed and sent to phones by `Publish app update`.

## Adding a chapter
1. Add `lessons/<id>.json`, its recordings in `audio/`, and its entry in `lessons.js` with a new `v` (version).
2. Update `search.json` and `refs.json`, and their versions in `lessons.js`.
3. Push. `Check chapters work in the app` confirms that every activity, slide and recording is one the app can use.

Phones compare versions and download only what changed. A chapter that has been opened once also works offline.

## Files in `mobile/www/js` (loaded in this order)
| File | What it does |
|---|---|
| `core.js` | Constants, saved state, small helpers, reading settings |
| `motion.js` | All movement: screen changes, cards, pop-ups, loading outlines, pull-down sheets |
| `content.js` | Gets chapters, glossary and search from the website or the phone |
| `review.js` | Review cards and their schedule |
| `explain.js` | Splits chapters into pages; sentence and glossary pop-ups |
| `slides.js` | Draws the tutor's slides |
| `tutor.js` | Plays the voice and keeps the text and slides in step |
| `account.js` | Sign-in, guest access, progress sync |
| `shell.js` | Header, tabs and badges |
| `screens.js` | Home, Books, Review, reader and Profile screens |
| `blocks.js` | One section for each activity type in a chapter |
| `casestudy.js` | Case studies, marking and the AI opinion |
| `navigation.js` | Opening chapters, search, button actions, `render()` |
| `drag.js` | Finger dragging |
| `controls.js` | Player, settings sheet, sign-in form |
| `update.js` | Automatic app updates |
| `android.js` | Back button and email sign-in links |
| `boot.js` | Starts everything. Keep it last |

## Adding a new activity type
Add an `if (b.type === '…')` section to `blockHTML` in `blocks.js`, its button actions to `navigation.js`, and a sample to `mobile/scripts/make-test-chapter.js`. Older installs show a short "update needed" note in its place.

## Who can open what
`canOpen(id)` in `account.js` is the only rule: guests get the first chapter, everyone signed in gets everything.

## Trying changes before they go live
Every branch pushed to GitHub gets its own Cloudflare link: `https://<branch-name>.exxplainer360.pages.dev` for the website and `/mobile/www/` after it for the app. The live site changes only when the branch is merged into `main`.
