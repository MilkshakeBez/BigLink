// Game-wide settings. Change these in one place.

export const MAX_GUESSES = 7;

// Puzzle #1 went out on this date (year, month 0-11, day). Puzzle numbers count up from here.
export const LAUNCH_DATE = [2026, 10, 9]; // 9 Nov 2026

// Which puzzle number shows the first entry in data/puzzles.json.
// With 42 here, puzzle #042 is STAR and the list rotates from there.
export const ROTATION_ANCHOR = 42;

export const COUNTRIES = [
  { code: 'UK', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'USA', name: 'United States', flag: '🇺🇸' },
  { code: 'IN', name: 'India', flag: '🇮🇳' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' }
];

export function countryBy(code) {
  return COUNTRIES.find(c => c.code === code) || COUNTRIES[0];
}

// "Other Games" buttons on the summary card. Change a url here if a game moves.
export const OTHER_GAMES = [
  { id: 'heist', name: 'Daily Heist', tagline: 'Rarer answers, bigger payout', url: 'https://milkshakebez.github.io/dailyheist/' },
  { id: 'pin', name: 'Daily Lock Pin', tagline: 'Pick the lock with your crew', url: 'https://milkshakebez.github.io/dailypin/' }
];
