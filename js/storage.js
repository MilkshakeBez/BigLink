// Everything saved on the player's device (localStorage). No accounts, no server.

const KEYS = {
  stats: 'biglink-stats',
  country: 'biglink-country',
  seenHelp: 'biglink-seen-help-2',   // -2: the rules changed (any word unlocks the Big Link), so everyone sees them once more
  today: 'biglink-today'
};

const DEFAULT_STATS = { played: 0, wins: 0, streak: 0, best: 0, totalGuesses: 0, lastNo: null, lastWinNo: null };

function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode etc. */ }
}

export const Storage = {
  getStats: () => ({ ...DEFAULT_STATS, ...read(KEYS.stats, {}) }),
  setStats: (s) => write(KEYS.stats, s),
  getCountry: () => read(KEYS.country, 'UK'),
  hasCountry: () => read(KEYS.country, null) !== null,
  setCountry: (c) => write(KEYS.country, c),
  hasSeenHelp: () => read(KEYS.seenHelp, false),
  setSeenHelp: () => write(KEYS.seenHelp, true),
  // Today's board, so a refresh (or coming back later) keeps your progress.
  getToday: (no) => { const t = read(KEYS.today, null); return t && t.no === no ? t.state : null; },
  setToday: (no, state) => write(KEYS.today, { no, state })
};

// Adds a finished round to the stats. A loss counts as the full allowance of guesses in the average.
export function recordResult(stats, { no, won, guesses, maxGuesses }) {
  if (stats.lastNo === no) return stats; // already counted today
  const s = { ...stats };
  s.played += 1;
  s.totalGuesses += won ? guesses : maxGuesses;
  if (won) {
    s.wins += 1;
    s.streak = s.lastWinNo === no - 1 ? s.streak + 1 : 1;
    s.best = Math.max(s.best, s.streak);
    s.lastWinNo = no;
  } else {
    s.streak = 0;
  }
  s.lastNo = no;
  return s;
}
