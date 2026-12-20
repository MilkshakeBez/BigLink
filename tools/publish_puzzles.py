"""Copies today's and tomorrow's Big Link puzzles from the private bank into days/.

Run every evening by .github/workflows/publish.yml, before midnight UK time.

- The bank is MilkshakeBez/privatequestionbank, file biglink/puzzles.csv (one row per day).
- Only today's (if it was missed) and tomorrow's puzzle are ever copied, so the public repo never
  holds more than one day ahead.
- Today's file is never changed once it exists (people may be mid-game). Tomorrow's file is
  rewritten if the bank's row for it has been edited since.
- Every puzzle is checked before it's saved. A bad or missing row stops the run with a clear error,
  and the game shows a sample puzzle for that day instead of breaking.

Local use (no key needed):  python3 tools/publish_puzzles.py --csv path/to/puzzles.csv [--today 2026-12-21]
"""
import argparse
import csv
import datetime as dt
import io
import json
import os
import sys
import urllib.error
import urllib.request
from zoneinfo import ZoneInfo

BANK_URL = 'https://api.github.com/repos/MilkshakeBez/privatequestionbank/contents/biglink/puzzles.csv'
VOWELS = set('AEIOU')


def fail(msg):
    print(f'::error::{msg}')
    sys.exit(1)


def fetch_bank():
    token = os.environ.get('BANK_TOKEN')
    if not token:
        fail('The BANK_TOKEN secret is missing. Add it in Settings > Secrets and variables > Actions.')
    req = urllib.request.Request(BANK_URL, headers={
        'Authorization': f'Bearer {token}',
        'Accept': 'application/vnd.github.raw+json',
        'X-GitHub-Api-Version': '2022-11-28',
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read().decode('utf-8')
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            fail(f'The bank refused the key (HTTP {e.code}). BANK_TOKEN may be wrong or expired: '
                 'make a new read-only key for privatequestionbank and update the secret.')
        if e.code == 404:
            fail('Could not find biglink/puzzles.csv in the bank (HTTP 404). Check the key can read privatequestionbank.')
        fail(f'Could not read the bank (HTTP {e.code}).')


def pick_starter(word, avoid):
    """The same rule the bank's puzzles were made with: a consonant near the middle, not given away elsewhere."""
    mid = (len(word) - 1) / 2
    return min(range(len(word)), key=lambda i: (word[i] in avoid, word[i] in VOWELS, word.count(word[i]) > 1, abs(i - mid)))


def to_puzzle(row):
    """Turns one CSV row into the game's puzzle format, checking it as it goes."""
    date = row['date'].strip()
    link = row['big_link'].strip().upper()
    words = [row[f'word_{i}'].strip().upper() for i in (1, 2, 3)]
    problems = []
    if not link.isalpha() or not 3 <= len(link) <= 5:
        problems.append(f'the Big Link "{link}" must be 3-5 letters')
    for w in words:
        if not w.isalpha() or not 5 <= len(w) <= 7:
            problems.append(f'"{w}" must be 5-7 letters')
    if problems:
        fail(f'{date}: ' + '; '.join(problems))
    first = words[0]
    starters = []
    for i, w in enumerate(words):
        cell = row.get(f'start_{i + 1}', '').strip()
        if cell:
            pos = int(cell) - 1
            if not 0 <= pos < len(w):
                fail(f'{date}: start_{i + 1} is {cell}, but {w} has {len(w)} letters')
            starters.append([pos])
        elif i == 0:
            starters.append([pick_starter(w, set(words[1]) | set(words[2]))])
        else:
            cascade = sum(1 for c in w if c in set(first))
            starters.append([pick_starter(w, set(first))] if cascade / len(w) < 0.5 else [])
    return {'date': date, 'number': int(row['number']), 'link': link, 'words': words, 'starters': starters}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--csv', help='read puzzles from this file instead of the bank')
    ap.add_argument('--today', help='pretend today is this UK date (YYYY-MM-DD), for testing')
    ap.add_argument('--out', default='days')
    args = ap.parse_args()

    text = open(args.csv, encoding='utf-8').read() if args.csv else fetch_bank()
    rows = {r['date'].strip(): r for r in csv.DictReader(io.StringIO(text)) if r.get('date')}
    today = dt.date.fromisoformat(args.today) if args.today else dt.datetime.now(ZoneInfo('Europe/London')).date()
    os.makedirs(args.out, exist_ok=True)

    missing, changed = [], []
    for day in (today, today + dt.timedelta(1)):
        d = day.isoformat()
        path = os.path.join(args.out, f'{d}.json')
        if d not in rows:
            if day == today and os.path.exists(path):
                continue
            print(f'::warning::No Big Link puzzle in the bank for {d}')
            if day != today:  # a missing today only matters if it's tomorrow's turn; today is already decided
                missing.append(d)
            continue
        new = json.dumps(to_puzzle(rows[d]), indent=2) + '\n'
        if os.path.exists(path):
            if day == today:
                print(f'{path} is already live, leaving it alone')
                continue
            if open(path, encoding='utf-8').read() == new:
                print(f'{path} is up to date')
                continue
        with open(path, 'w', encoding='utf-8') as f:
            f.write(new)
        changed.append(d)
        print(f'saved {path}')

    out = os.environ.get('GITHUB_OUTPUT')
    if out:
        with open(out, 'a') as f:
            f.write(f"changed={' '.join(changed)}\nmissing={' '.join(missing)}\n")
    if missing:
        fail(f"No puzzle in the bank for {', '.join(missing)}. The game will show a sample puzzle until one is added.")


if __name__ == '__main__':
    main()
