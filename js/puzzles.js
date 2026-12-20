// Loads the puzzle list and picks today's puzzle.
// The list lives in data/puzzles.json so puzzles can be added without touching code.

import { LAUNCH_DATE, ROTATION_ANCHOR } from './config.js';

const DAY_MS = 86400000;

export function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Puzzle number for a date, in the player's local time (#1 on the launch date).
export function puzzleNumberFor(date) {
  const launch = new Date(LAUNCH_DATE[0], LAUNCH_DATE[1], LAUNCH_DATE[2]);
  return Math.round((startOfDay(date) - launch) / DAY_MS) + 1;
}

export function puzzleFor(puzzles, no) {
  const n = puzzles.length;
  return puzzles[(((no - ROTATION_ANCHOR) % n) + n) % n];
}

// Milliseconds until local midnight, when the next puzzle unlocks.
export function msUntilNextPuzzle(now = Date.now()) {
  return Math.max(0, startOfDay(new Date(now)).getTime() + DAY_MS - now);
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
  }
  return problems;
}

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
