# BigLink
The word game, linking three words with one.

**Big Link** is a daily word puzzle. Three clue words run down the screen and one hidden word, the Big Link, connects them. Solve the first word letter by letter; every right letter cascades into the other two. Then find the Big Link in under 8 guesses (7 shared guesses).

## Play it locally

The game is plain HTML, CSS and JavaScript — no build step, no installs.

```bash
python3 -m http.server 8000     # or: npm start
```

Then open http://localhost:8000. (Opening `index.html` by double-clicking won't work, because the browser blocks loading the puzzle file from disk.)

Preview other days' puzzles with `?day=1`, `?day=-2` and so on. Previews never touch your saved stats.

## Put it live (GitHub Pages)

Repo **Settings → Pages → Deploy from a branch → `main` / root**. It will be live at `https://milkshakebez.github.io/biglink/`.

## Project layout

| File | What it does |
| --- | --- |
| `index.html` | The page shell |
| `css/styles.css` | All styling (parchment palette from the Big Link design system) |
| `data/puzzles.json` | **The puzzle list** — edit this to add puzzles |
| `js/config.js` | Guess limit, launch date, puzzle rotation, country list |
| `js/game.js` | The rules (no screen code) |
| `js/main.js` | Draws the screen and handles taps and keys |
| `js/puzzles.js` | Loads puzzles and picks today's |
| `js/leaderboard.js` | Country leaderboard — **mock data**, ready to swap for a real backend |
| `js/storage.js` | Stats, country and today's progress, saved on the player's device |
| `js/share.js` | The share text |
| `tests/game.test.mjs` | Rule tests: `node --test tests/game.test.mjs` (or `npm test`) |

## Adding puzzles

Each entry in `data/puzzles.json`:

```json
{ "link": "STAR", "words": ["SPACE", "SPARKLE", "ENERGY"], "starters": [[0], [3], [1]] }
```

- `link` — the hidden connecting word.
- `words` — the three clues. The **first** is the one players solve; pick words that share letters with it so the cascade does some work. 5–7 letters fits the screen best.
- `starters` — which letters start revealed in each word, counted from 0 (`[3]` in SPARKLE shows the R).
- `date` (optional) — a UK date like `"2026-12-25"` to fix a puzzle to that day.

Capital letters only. The tests check every puzzle. A new puzzle unlocks at **midnight UK time** for everyone, wherever they are (the same as Daily Heist and Pin Lock Rivals). Dated puzzles play on their day; other days rotate through the undated ones, starting with the first in the list on #042 (20 Dec 2026).

## Rules as built

- 7 guesses, shared across the whole board. Using them all ends the round.
- First word: right letters are free and cascade into the other two words; wrong letters cost a guess.
- The Big Link can be guessed at any time. Whole words only; a wrong word costs a guess (trying the same wrong word again is free).
- Once the first word is solved you can tap the second or third word to "dig": every letter costs a guess, right or wrong.
- Stats: current streak, average guesses (a loss counts as 7), win rate.
