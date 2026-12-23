// The Big Link rules, with no screen code. Every function takes a state and returns a new one,
// so the rules are easy to test and the UI just redraws from the state.
//
// Tile states: null (hidden), 'starter', 'cascade', 'filled', 'solved', 'lost'.
// focus: 'w0' (first word), 'w1' / 'w2' (completing the further clues), 'link' (the Big Link).

import { MAX_GUESSES } from './config.js';

export function newRound(p) {
  const tiles = p.words.map(w => w.split('').map(() => null));
  p.starters.forEach((idx, wi) => idx.forEach(i => { tiles[wi][i] = 'starter'; }));
  // The first word's starter letters cascade straight away.
  p.starters[0].forEach(i => cascade(p, tiles, p.words[0][i], {}, { n: 0 }));
  return {
    tiles,
    tried: [[], [], []],    // letters already tried in each word
    focus: 'w0',
    guesses: 0,
    linkInput: '',
    attempts: [],           // wrong Big Link words
    status: 'playing'       // 'playing' | 'won' | 'lost'
  };
}

function cascade(p, tiles, letter, fresh, counter) {
  [1, 2].forEach(wj => p.words[wj].split('').forEach((c, k) => {
    if (c === letter && !tiles[wj][k]) { tiles[wj][k] = 'cascade'; fresh[wj + '-' + k] = counter.n++; }
  }));
}

export const firstWordDone = (s) => s.tiles[0].every(Boolean);
export const wordDone = (s, wi) => s.tiles[wi].every(Boolean);

export function canFocus(s, target) {
  if (s.status !== 'playing') return false;
  if (target === 'w1' || target === 'w2') return firstWordDone(s); // further clues open once word 1 is solved
  return true; // the first word and the Big Link are always open
}

export function setFocus(s, target) {
  if (!canFocus(s, target)) return s;
  return { ...s, focus: target, linkInput: target === 'link' ? s.linkInput : '' };
}

// A letter key. Returns { state, fresh, missed }: fresh = newly shown tiles (for the pop animation).
export function pressLetter(s, p, L) {
  const none = { state: s, fresh: {}, missed: false };
  if (s.status !== 'playing') return none;

  if (s.focus === 'link') {
    if (s.linkInput.length >= p.link.length) return none;
    return { ...none, state: { ...s, linkInput: s.linkInput + L } };
  }

  const wi = Number(s.focus.slice(1));
  const word = p.words[wi];
  if (wordDone(s, wi) || s.tried[wi].includes(L)) return none;
  if (wi > 0 && usedUp(s, p, wi, L)) return none;   // greyed out: does nothing, costs nothing

  const tiles = s.tiles.map(r => r.slice());
  const tried = s.tried.map(r => r.slice());
  tried[wi].push(L);
  const hit = word.includes(L);
  const fresh = {}; const counter = { n: 0 };
  let guesses = s.guesses;

  const reveal = () => word.split('').forEach((c, k) => {
    if (c === L && !tiles[wi][k]) { tiles[wi][k] = 'filled'; fresh[wi + '-' + k] = counter.n++; }
  });

  if (wi === 0) {
    if (hit) reveal(); else guesses++;      // right letters are free
    cascade(p, tiles, L, fresh, counter);   // right or wrong, the letter fills in on the other two words
  } else {
    guesses++;                                                                  // a new letter on a further clue always costs
    if (hit) reveal();
  }

  let next = { ...s, tiles, tried, guesses };
  if (wi === 0 && firstWordDone(next)) next.focus = 'link';
  if (guesses >= MAX_GUESSES) next = finish(next, false);
  return { state: next, fresh, missed: !hit };
}

// True when every copy of L in this word is already on show (e.g. it cascaded from the first word).
export function alreadyShowing(s, word, wi, L) {
  return word.includes(L) && word.split('').every((c, k) => c !== L || s.tiles[wi][k]);
}

// True when a further clue has nothing left to gain from L: it was guessed on the first word, or is already on show.
// These are the greyed-out keys. The second and third words keep separate keyboards.
export function usedUp(s, p, wi, L) {
  return s.tried[0].includes(L) || alreadyShowing(s, p.words[wi], wi, L);
}

// A game saved before first-word misses filled in: fill them in now, so no greyed-out letter is still hidden.
export function catchUp(s, p) {
  if (s.status !== 'playing') return s;
  const tiles = s.tiles.map(r => r.slice());
  s.tried[0].forEach(L => cascade(p, tiles, L, {}, { n: 0 }));
  return { ...s, tiles };
}

export function backspace(s) {
  if (s.status !== 'playing' || s.focus !== 'link') return s;
  return { ...s, linkInput: s.linkInput.slice(0, -1) };
}

// Enter on the Big Link. Returns { state, result }: result is 'win', 'wrong', 'repeat' or null.
export function submitLink(s, p) {
  if (s.status !== 'playing' || s.focus !== 'link' || s.linkInput.length !== p.link.length) return { state: s, result: null };
  const g = s.linkInput;
  if (g === p.link) return { state: finish(s, true), result: 'win' };
  if (s.attempts.includes(g)) return { state: s, result: 'repeat' };   // same wrong word again: no charge
  let next = { ...s, attempts: s.attempts.concat([g]), guesses: s.guesses + 1 };
  if (next.guesses >= MAX_GUESSES) next = finish(next, false);
  return { state: next, result: 'wrong' };
}

export function finish(s, won) {
  return {
    ...s,
    status: won ? 'won' : 'lost',
    tiles: s.tiles.map(r => r.map(x => x || (won ? 'solved' : 'lost')))
  };
}
