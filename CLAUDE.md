# Big Link — notes for Claude

Daily word-link puzzle, hosted on GitHub Pages. The owner is a game producer who doesn't code: explain changes in plain words, keep the setup simple, and don't add build tools or frameworks without asking.

## How it's built
- Plain HTML/CSS/ES modules, no build step. `index.html` → `js/main.js`.
- `js/game.js` holds the rules as pure functions (state in, new state out). Keep rules there and screen code in `main.js`.
- Puzzles live in `data/puzzles.json`; rotation settings in `js/config.js`. Days run on UK time (Europe/London), like the owner's other games. A puzzle can be fixed to a day with `"date": "YYYY-MM-DD"`.
- `js/leaderboard.js` is a mock. A real backend (likely Supabase, as in the owner's other games) should only replace `get()` and `submit()`.
- Progress and stats are stored in localStorage (`js/storage.js`). No accounts.

## Checks before committing
- `node --test tests/game.test.mjs` must pass.
- Serve with `python3 -m http.server` and check a phone-sized viewport (390×844 and 375×667): the whole game must fit with **no scrolling**.

## Design
- Look comes from the "Big Link" design system and canvas in Claude Design: warm parchment, espresso ink, gold tiles with walnut letters (#6A4120), outlined cream keyboard keys. Serif: Libre Caslon Text; sans: Work Sans.
- No emoji in the UI except country flags. No stars or sparkle icons.
- Copy: "guesses" (never "tries"), uppercase labels, the hidden word is "the Big Link".
