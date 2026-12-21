# BigLink
The word game, linking three words with one.

**Big Link** is a daily word puzzle. Three clue words run down the screen and one hidden word, the Big Link, connects them. Solve the first word letter by letter; every right letter cascades into the other two. Then find the Big Link before your 10 shared guesses run out.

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
| `days/` | Today's and tomorrow's puzzles, copied in each night from the private bank |
| `data/puzzles.json` | Sample puzzles, only used if a day's file is missing |
| `tools/publish_puzzles.py` | The nightly copier (run by `.github/workflows/publish.yml`) |
| `js/config.js` | Guess limit, launch date, puzzle rotation, country list |
| `js/game.js` | The rules (no screen code) |
| `js/main.js` | Draws the screen and handles taps and keys |
| `js/puzzles.js` | Loads puzzles and picks today's |
| `js/leaderboard.js` | Country leaderboard — **mock data**, ready to swap for a real backend |
| `js/storage.js` | Stats, country and today's progress, saved on the player's device |
| `js/share.js` | The share text |
| `js/othergames.js` | The "Play other games" button and the Daily Heist / Pin Lock Rivals cards on the summary (shows "Played today ✓" once you have finished one on this phone) |
| `tests/` | Rule tests: `node --test tests/game.test.mjs` (or `npm test`); publisher tests: `python3 -m unittest tests/test_publish.py` |

## Where the puzzles come from

The year's puzzles live in the **private** question bank (`MilkshakeBez/privatequestionbank`, file `biglink/puzzles.csv`), so players can't read ahead. Each evening the **Publish tomorrow's puzzle** job (`.github/workflows/publish.yml`, running `tools/publish_puzzles.py`) copies tomorrow's puzzle into `days/` before midnight UK time.

- Only today's and tomorrow's puzzles are ever copied into this public repo.
- A day that's already live is never changed. Tomorrow's is updated if its row in the bank was edited.
- Every puzzle is checked first. If a day is missing, the job fails with a clear message and the game shows one of the sample puzzles in `data/puzzles.json` instead of breaking.
- **Setup:** the job needs a secret called `BANK_TOKEN` (Settings → Secrets and variables → Actions): a read-only key for `privatequestionbank`. You can reuse the key Daily Heist uses.
- **Run it by hand:** Actions → "Publish tomorrow's puzzle" → Run workflow.

To edit a puzzle, change its row in `biglink/puzzles.csv` in the bank (the bank's README explains the columns). Edits to tomorrow's row are picked up by that evening's run.

### Puzzle format

A day file (`days/2026-12-21.json`):

```json
{ "date": "2026-12-21", "number": 43, "link": "SNOW", "words": ["SLEDGE", "FLAKES", "WINTER"], "starters": [[0], [1], [2]] }
```

- `words` — the first word is the one players solve; it's picked to share letters with the other two so the cascade does some work. 5–7 letters fits the screen.
- `starters` — which letters start revealed in each word, counted from 0 here (from 1 in the bank's sheet).

The samples in `data/puzzles.json` use the same format. A new puzzle unlocks at **midnight UK time** for everyone, wherever they are (the same as Daily Heist and Pin Lock Rivals).

## Rules as built

- 10 guesses, shared across the whole board. Using them all ends the round.
- First word: right letters are free and cascade into the other two words; wrong letters cost a guess.
- The Big Link can be guessed at any time. Whole words only; a wrong word costs a guess (trying the same wrong word again is free).
- Once the first word is solved you can tap the second or third word to complete further clues: every letter costs a guess, right or wrong. Letters already used on the clue words stay greyed out on the keyboard, even after switching to the Big Link and back, and a letter with nothing left to reveal in that word is free (it does nothing).
- First visit: players pick their country before the first puzzle.
- Country vs. Country league: hidden until a real backend returns results from at least two countries (see `js/leaderboard.js`).
- Stats: current streak, average guesses (a loss counts as 10), win rate.
