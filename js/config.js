// Game-wide settings. Change these in one place.

export const MAX_GUESSES = 10;

// Puzzle #1 went out on this date (year, month 0-11, day), UK time. Puzzle numbers count up from here.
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

// Supabase project for player results and the Country vs. Country league (tables in supabase/setup.sql).
// Paste the Project URL and the publishable key (sb_publishable_…) here. Both are safe to publish: the rules
// in supabase/setup.sql are what protect the data. Never put the secret / service_role key here.
// Left empty, the game works as before: nothing is sent and the league stays hidden.
export const SUPABASE = {
  url: 'https://qhtokhkysnnsnmrddoxp.supabase.co',   // Big Link's own project (made 21/12/2026)
  key: 'sb_publishable_70BDrqbokj44R9a6h-hwcQ_7vaqdRYI'
};

export function countryBy(code) {
  return COUNTRIES.find(c => c.code === code) || COUNTRIES[0];
}

// "Other games" cards at the bottom of the summary card, each in its own game's branding. Change a url here if a game moves.
// ?from=biglink matches how Daily Heist and Pin Lock Rivals tag their links to each other.
export const OTHER_GAMES = [
  { id: 'heist', name: 'Daily Heist', tagline: 'Five vaults, rarer answers pay more', url: 'https://milkshakebez.github.io/dailyheist/?from=biglink' },
  { id: 'pin', name: 'Pin Lock Rivals', tagline: 'Race a rival', url: 'https://milkshakebez.github.io/pinlockrivals/?from=biglink' }
];
