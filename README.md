# BigLink
The word game, linking three words with one.

**Big Link** is a daily word puzzle. Three clue words sit in rows under one hidden word, the Big Link, that connects them. Start on any of the three; every letter you guess also fills in on the other two. Complete one to unlock the Big Link, then find it before your 8 shared guesses run out.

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
| `js/leaderboard.js` | Sends each finished result to Supabase and fetches the Country vs. Country league |
| `supabase/setup.sql` | The Supabase tables and rules (run once in the SQL Editor) |
| `supabase/players-per-day.sql` | Players-per-day chart query for the SQL Editor |
| `js/storage.js` | Stats, country and today's progress, saved on the player's device |
| `js/share.js` | The share text: game name, date, guesses, streak, a line inviting friends to play, and the link (no emojis) |
| `js/othergames.js` | The "Play other games" button and the Daily Heist / Pin Lock Rivals cards on the summary (shows "Played today ✓" once you have finished one on this phone) |
| `tests/` | Rule and league tests: `node --test tests/game.test.mjs tests/leaderboard.test.mjs` (or `npm test`); publisher tests: `python3 -m unittest tests/test_publish.py` |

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

- `words` — shown top to bottom. The first word's starter letters also fill in on the other two; it's picked to share letters with them so the cascade does some work. 5–7 letters fits the screen.
- `starters` — which letters start revealed in each word, counted from 0 here (from 1 in the bank's sheet).

The samples in `data/puzzles.json` use the same format. A new puzzle unlocks at **midnight UK time** for everyone, wherever they are (the same as Daily Heist and Pin Lock Rivals).

## Rules as built

- 8 guesses, shared across the whole board. Using them all ends the round.
- All three words are open from the start, and players can switch between them freely. The Big Link is locked (the padlock on the line) until any one of the three words is complete.
- Until the unlock: right letters are free; a letter that isn't in the word being guessed costs a guess. Right or wrong, every letter also fills in wherever it appears in the other two words, at no extra cost.
- Completing a word opens the lock. From then on the Big Link can be guessed at any time. Whole words only; a wrong word costs a guess (trying the same wrong word again is free).
- After the unlock, the other two words are further clues: every new letter costs a guess, right or wrong. Letters guessed before the unlock are never charged again. The two further clues keep separate keyboards: a letter guessed on one is still available on the other, and costs a guess there. A greyed-out key is always finished with: it was guessed before the unlock, or is already showing in that word. It does nothing and costs nothing.
- First visit: players pick their country before the first puzzle.
- The end of a round: a win pops the Big Link in gold for 3 seconds before the summary opens. A loss holds the last guess in red for 1.5 seconds, then shows the answer for 2.5 seconds. The SUMMARY button skips the wait. Timings are at the top of `js/main.js`.
- World rank: the summary shows the player's place among everyone who has finished today's puzzle, in any country. A win beats a loss, then fewer guesses is better; equal results share a place ("joint 3rd"). With 100 or more players it drops the "joint" and adds "Top 12%" for the top half. It's the place at that moment, so it can change as more people play. It needs `world_rank()` from `supabase/setup.sql`; without it the rank is left out.
- Country vs. Country league: opens once Supabase has results from at least two countries (see below). Until then the summary shows the player's own country with its real average. Ranked by average guesses, lowest first; a loss counts as 8.
- Stats: current streak, average guesses (a loss counts as 8), win rate.

## Player results and the Country vs. Country league (Supabase)

When a player finishes today's puzzle, the game sends one row to Supabase: the puzzle number, their country, guesses used, whether they solved it, and a random id made on their device (so each device counts once a day). No names, no sign-in, nothing they typed. Nobody can read anyone else's result: the game can only ask for each country's totals. With `SUPABASE` in `js/config.js` left empty, nothing is sent and the league stays hidden.

### Turning it on (about 10 minutes, free)

1. At [supabase.com](https://supabase.com), create a new project (e.g. `big-link`), region London. Save the database password somewhere; the game never needs it.
2. Open **SQL Editor → New query**, paste in everything from `supabase/setup.sql`, and click **Run**. You should see "Success". (Safe to run again.)
3. Open **Project Settings → API Keys** (or **Data API**) and copy the **Project URL** (`https://….supabase.co`) and the **publishable key** (`sb_publishable_…`).
4. Paste both into `SUPABASE` in `js/config.js`. Both are safe to publish. **Never** use the secret / `service_role` key.

No sign-in settings are needed (unlike Pin Lock Rivals). The league appears once results from two or more countries come in. Free projects pause after a week with no visits; a daily game keeps it awake.

### Players per day

Paste `supabase/players-per-day.sql` into **SQL Editor** and click **Run**, then switch the results to **Chart**.

