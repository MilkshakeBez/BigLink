// Loads the puzzle list and picks today's puzzle.
// The list lives in data/puzzles.json so puzzles can be added without touching code.

import { LAUNCH_DATE, ROTATION_ANCHOR } from './config.js';

const DAY_MS = 86400000;
const UK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' });

// Today's date in the UK as a day count, so everyone everywhere gets the same puzzle
// and it changes at midnight UK time (like Daily Heist and Pin Lock Rivals).
function ukDayNumber(date) {
  const parts = Object.fromEntries(UK.formatToParts(date).map(x => [x.type, x.value]));
  return Math.round(Date.UTC(+parts.year, +parts.month - 1, +parts.day) / DAY_MS);
}
const LAUNCH_DAY = Math.round(Date.UTC(LAUNCH_DATE[0], LAUNCH_DATE[1], LAUNCH_DATE[2]) / DAY_MS);

// Puzzle number for a moment in time (#1 on the launch date, UK time).
export function puzzleNumberFor(date) {
  return ukDayNumber(date) - LAUNCH_DAY + 1;
}

// The UK date of a puzzle number, as YYYY-MM-DD.
export function dateForPuzzle(no) {
  return new Date((LAUNCH_DAY + no - 1) * DAY_MS).toISOString().slice(0, 10);
}

// A puzzle with a "date" (UK, YYYY-MM-DD) is used on exactly that day.
// Days without one fall back to the rotation of undated puzzles.
export function puzzleFor(puzzles, no) {
  const date = dateForPuzzle(no);
  const dated = puzzles.find(p => p.date === date);
  if (dated) return dated;
  const pool = puzzles.filter(p => !p.date);
  const list = pool.length ? pool : puzzles;
  const n = list.length;
  return list[(((no - ROTATION_ANCHOR) % n) + n) % n];
}

// Milliseconds until the next puzzle unlocks (midnight UK time).
export function msUntilNextPuzzle(now = Date.now()) {
  const today = ukDayNumber(new Date(now));
  // Jump close to the next midnight, then walk forward a minute at a time, which also
  // gets the two clock-change days a year right.
  let t = now - (now % 60000) + 60000;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  t += Math.max(0, (23 - +parts.hour) * 60 + (58 - +parts.minute)) * 60000;
  while (ukDayNumber(new Date(t)) === today) t += 60000;
  return Math.max(0, t - (t % 60000) - now);
}

export function validatePuzzle(p) {
  const problems = [];
  if (!p || !p.link || !Array.isArray(p.words) || p.words.length !== 3) problems.push('needs a link and exactly 3 words');
  else {
    p.words.forEach((w, i) => {
      if (!/^[A-Z]+$/.test(w)) problems.push(`word ${i + 1} must be capital letters only`);
      (p.starters?.[i] || []).forEach(k => { if (k < 0 || k >= w.length) problems.push(`starter ${k} is outside word ${i + 1}`); });
    });
    if (!/^[A-Z]+$/.test(p.link)) problems.push('link must be capital letters only');
    if (!Array.isArray(p.starters) || p.starters.length !== 3 || !p.starters.every(Array.isArray)) problems.push('needs starters for all 3 words');
    if (p.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) problems.push('date must look like 2026-12-25');
  }
  return problems;
}

// Today's puzzle file, days/YYYY-MM-DD.json. Returns null if it isn't there (or isn't a valid puzzle),
// so the game can fall back to the sample list.
export async function loadDay(no) {
  try {
    const res = await fetch(`days/${dateForPuzzle(no)}.json`, { cache: 'no-cache' });
    if (!res.ok) return null;
    const p = await res.json();
    const problems = validatePuzzle(p);
    if (problems.length) { console.warn('Day file has problems:', problems.join('; ')); return null; }
    return p;
  } catch (e) {
    return null;
  }
}

// The sample puzzles in data/puzzles.json: only used on a day whose file is missing.
export async function loadPuzzles(url = 'data/puzzles.json') {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load puzzles (${res.status})`);
  const list = await res.json();
  list.forEach((p, i) => {
    const problems = validatePuzzle(p);
    if (problems.length) console.warn(`Puzzle ${i + 1} (${p.link}):`, problems.join('; '));
  });
  return list;
}
