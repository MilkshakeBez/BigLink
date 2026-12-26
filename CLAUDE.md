# Big Link — notes for Claude

Daily word-link puzzle, hosted on GitHub Pages. The owner is a game producer who doesn't code: explain changes in plain words, keep the setup simple, and don't add build tools or frameworks without asking.

## How it's built
- Plain HTML/CSS/ES modules, no build step. `index.html` → `js/main.js`.
- `js/game.js` holds the rules as pure functions (state in, new state out). Keep rules there and screen code in `main.js`.
- The year's puzzles live in the **private** bank (`MilkshakeBez/privatequestionbank`, `biglink/puzzles.csv`). A nightly workflow (`.github/workflows/publish.yml` → `tools/publish_puzzles.py`, secret `BANK_TOKEN`) copies today's and tomorrow's puzzle into `days/`. Never commit more than one day ahead to this public repo, and never change a day that's already live.
- `data/puzzles.json` holds sample puzzles, used only when a day file is missing. Days run on UK time (Europe/London), like the owner's other games.
- `js/leaderboard.js` talks to Supabase with plain `fetch` (no library), like Daily Heist's `js/scores.js`. Tables and rules are in `supabase/setup.sql`; the URL and publishable key go in `SUPABASE` in `js/config.js` (empty = nothing sent, league hidden). The league shows once there are all-time rows for 2+ countries; until then the summary shows only the player's own country and its real average. Don't put made-up numbers back. If the country list or `MAX_GUESSES` changes, update `supabase/setup.sql` too.
- Progress and stats are stored in localStorage (`js/storage.js`). No accounts.

## Checks before committing
- `node --test tests/game.test.mjs tests/leaderboard.test.mjs` and `python3 -m unittest tests/test_publish.py` must pass.
- Serve with `python3 -m http.server` and check a phone-sized viewport (390×844 and 375×667): the whole game must fit with **no scrolling**.
- Wide view: screens at least 700×600 (iPad, desktop) get a bigger layout, and landscape ones at least 1000 wide put the whole board (Big Link, lock, three words) left and the keyboard right (end of `css/styles.css`, `WIDE_QUERY` in `js/main.js`). Also check 820×1180, 1180×820 and 1440×900. Phones keep the mobile layout.

## Design
- Look comes from the "Big Link" design system and canvas in Claude Design: warm parchment, espresso ink, gold tiles with walnut letters (#6A4120), outlined cream keyboard keys. Serif: Libre Caslon Text; sans: Work Sans.
- No emoji in the UI except country flags, and none in the shared result text. No stars or sparkle icons.
- Copy: "guesses" (never "tries"), uppercase labels, the hidden word is "the Big Link". All three words are open from the start; completing any one unlocks the Big Link (padlock on the line between them). After that the other two are "further clues" you "complete" (never "dig"). On screen they are the top, middle and bottom word.
