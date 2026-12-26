// The Big Link rules, with no screen code. Every function takes a state and returns a new one,
// so the rules are easy to test and the UI just redraws from the state.
//
// Tile states: null (hidden), 'starter', 'cascade', 'filled', 'solved', 'lost'.
// focus: 'w0' / 'w1' / 'w2' (the three words, top to bottom) or 'link' (the Big Link).
//
// All three words are open from the start. Until one of them is complete the Big Link is locked, right letters
// are free, and every letter guessed fills in on all three words. Completing any word unlocks the Big Link;
// the other two are then further clues, where every new letter costs a guess.

import { MAX_GUESSES } from './config.js';

export function newRound(p) {
  const tiles = p.words.map(w => w.split('').map(() => null));
  p.starters.forEach((idx, wi) => idx.forEach(i => { tiles[wi][i] = 'starter'; }));
  // The top word's starter letters cascade straight away.
  p.starters[0].forEach(i => cascade(p, tiles, p.words[0][i], {}, { n: 0 }));
  return {
    tiles,
    tried: [[], [], []],    // letters already tried in each word
    shared: [],             // letters guessed before the unlock: filled in on every word
    focus: 'w0',
    guesses: 0,
    linkInput: '',
    attempts: [],           // wrong Big Link words
    last: null,             // the last letter that cost a guess, { wi, L }, or null if it was a Big Link word
    status: 'playing'       // 'playing' | 'won' | 'lost'
  };
}

function cascade(p, tiles, letter, fresh, counter) {
  p.words.forEach((w, wj) => w.split('').forEach((c, k) => {
    if (c === letter && !tiles[wj][k]) { tiles[wj][k] = 'cascade'; fresh[wj + '-' + k] = counter.n++; }
  }));
}

export const wordDone = (s, wi) => s.tiles[wi].every(Boolean);
export const linkUnlocked = (s) => s.tiles.some(row => row.every(Boolean)); // any one complete word opens the lock

export function canFocus(s, target) {
  if (s.status !== 'playing') return false;
  if (target === 'link') return linkUnlocked(s);
  return !wordDone(s, Number(target.slice(1))); // nothing left to guess on a complete word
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
  if (usedUp(s, p, wi, L)) return none;   // greyed out: does nothing, costs nothing

  const tiles = s.tiles.map(r => r.slice());
  const tried = s.tried.map(r => r.slice());
  tried[wi].push(L);
  const hit = word.includes(L);
  const wasUnlocked = linkUnlocked(s);
  const shared = wasUnlocked ? s.shared : s.shared.concat([L]);
  const fresh = {}; const counter = { n: 0 };
  let guesses = s.guesses;

  const reveal = () => word.split('').forEach((c, k) => {
    if (c === L && !tiles[wi][k]) { tiles[wi][k] = 'filled'; fresh[wi + '-' + k] = counter.n++; }
  });

  if (!wasUnlocked) {
    if (hit) reveal(); else guesses++;      // right letters are free
    cascade(p, tiles, L, fresh, counter);   // right or wrong, the letter fills in on the other two words
  } else {
    guesses++;                                                                  // a new letter on a further clue always costs
    if (hit) reveal();
  }

  let next = { ...s, tiles, tried, shared, guesses, last: guesses > s.guesses ? { wi, L } : s.last };
  if (wordDone(next, wi) || (!wasUnlocked && linkUnlocked(next))) next.focus = 'link';
  if (guesses >= MAX_GUESSES) next = finish(next, false);
  return { state: next, fresh, missed: !hit };
}

// True when every copy of L in this word is already on show (e.g. it cascaded from another word).
export function alreadyShowing(s, word, wi, L) {
  return word.includes(L) && word.split('').every((c, k) => c !== L || s.tiles[wi][k]);
}

// True when a word has nothing left to gain from L: it was guessed before the unlock, or is already on show.
// These are the greyed-out keys. After the unlock, the two further clues keep separate keyboards.
export function usedUp(s, p, wi, L) {
  return s.shared.includes(L) || alreadyShowing(s, p.words[wi], wi, L);
}

// A game saved under the old rules (top word first, Big Link always open): letters guessed on the top word become the
// shared ones, and a player who was on the Big Link without a complete word goes back to the words.
export function catchUp(s, p) {
  if (s.status !== 'playing' || s.shared) return s;
  const tiles = s.tiles.map(r => r.slice());
  const shared = s.tried[0].slice();
  shared.forEach(L => cascade(p, tiles, L, {}, { n: 0 }));
  const next = { ...s, tiles, shared };
  if (canFocus(next, next.focus)) return next;
  return { ...next, focus: linkUnlocked(next) ? 'link' : 'w0', linkInput: '' };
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
  let next = { ...s, attempts: s.attempts.concat([g]), guesses: s.guesses + 1, last: null };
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
