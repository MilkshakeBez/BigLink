// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newRound, pressLetter, submitLink, setFocus, canFocus, backspace, usedUp, catchUp, linkUnlocked } from '../js/game.js';
import { MAX_GUESSES } from '../js/config.js';
import { validatePuzzle, puzzleFor, puzzleNumberFor, msUntilNextPuzzle, dateForPuzzle } from '../js/puzzles.js';
import { recordResult } from '../js/storage.js';
import { shareText } from '../js/share.js';

const puzzles = JSON.parse(readFileSync(new URL('../data/puzzles.json', import.meta.url)));
const STAR = puzzles[0];
const type = (s, p, letters) => letters.split('').reduce((st, L) => pressLetter(st, p, L).state, s);

test('every puzzle in data/puzzles.json is valid', () => {
  puzzles.forEach(p => assert.deepEqual(validatePuzzle(p), [], p.link));
});

test('puzzle #42 is STAR and the list rotates daily', () => {
  assert.equal(puzzleFor(puzzles, 42).link, 'STAR');
  assert.equal(puzzleFor(puzzles, 43).link, 'FIRE');
  assert.equal(puzzleFor(puzzles, 41).link, puzzles[puzzles.length - 1].link);
  assert.equal(puzzleNumberFor(new Date('2026-12-20T12:00:00Z')), 42);
});

test('starter letters show, and the top word\'s starters cascade', () => {
  const s = newRound(STAR);
  assert.equal(s.tiles[0][0], 'starter');        // S in SPACE
  assert.equal(s.tiles[1][0], 'cascade');        // S cascaded into SPARKLE
  assert.equal(s.tiles[1][3], 'starter');        // R starter in SPARKLE
  assert.equal(s.focus, 'w0');
});

test('before the unlock, right letters are free and cascade; wrong ones cost', () => {
  let s = newRound(STAR);
  s = pressLetter(s, STAR, 'E').state;
  assert.equal(s.guesses, 0);
  assert.equal(s.tiles[0][4], 'filled');
  assert.equal(s.tiles[2][0], 'cascade');        // E into ENERGY
  s = pressLetter(s, STAR, 'Z').state;
  assert.equal(s.guesses, 1);
  s = pressLetter(s, STAR, 'Z').state;           // same wrong letter again: no charge
  assert.equal(s.guesses, 1);
});

test('before the unlock, a wrong letter still fills in on the other two, for one guess', () => {
  let s = pressLetter(newRound(STAR), STAR, 'R').state;  // not in SPACE, but in SPARKLE and ENERGY
  assert.equal(s.guesses, 1);
  STAR.words.slice(1).forEach((w, i) => w.split('').forEach((c, k) => { if (c === 'R') assert.ok(s.tiles[i + 1][k]); }));
  s = type(s, STAR, 'ZPACE');
  assert.equal(s.guesses, 2);
  s = setFocus(s, 'w2');
  s = type(s, STAR, 'RZ');                               // both already guessed before the unlock: no charge
  assert.equal(s.guesses, 2);
});

test('completing a word unlocks the Big Link and moves focus to it', () => {
  const s = type(newRound(STAR), STAR, 'PACE');
  assert.equal(s.focus, 'link');
  assert.equal(s.guesses, 0);
});

test('all three words are open from the start; the Big Link waits for a complete word', () => {
  let s = newRound(STAR);
  ['w0', 'w1', 'w2'].forEach(t => assert.equal(canFocus(s, t), true, t));
  assert.equal(canFocus(s, 'link'), false);
  assert.equal(setFocus(s, 'link').focus, 'w0');
});

test('any one of the three words unlocks the Big Link, and its right letters are free', () => {
  STAR.words.forEach((w, wi) => {
    let s = type(setFocus(newRound(STAR), 'w' + wi), STAR, w);
    assert.equal(linkUnlocked(s), true, w);
    assert.equal(s.focus, 'link');
    assert.equal(s.guesses, 0);
    assert.equal(canFocus(s, 'w' + wi), false);          // a complete word has nothing left to guess
    s = type(s, STAR, 'STAR');
    assert.equal(submitLink(s, STAR).state.status, 'won');
  });
});

test('letters guessed on one word carry over when switching before the unlock', () => {
  const p = { link: 'SNOW', words: ['ICE', 'FLAKE', 'FROST'], starters: [[0], [1], [2]] };
  let s = pressLetter(setFocus(newRound(p), 'w1'), p, 'F').state;
  assert.equal(s.guesses, 0);
  assert.equal(s.tiles[2][0], 'cascade');
  s = pressLetter(s, p, 'C').state;                      // not in FLAKE, but it is in ICE
  assert.equal(s.guesses, 1);
  assert.equal(s.tiles[0][1], 'cascade');
  s = setFocus(s, 'w2');
  assert.equal(usedUp(s, p, 2, 'C'), true);
  assert.equal(pressLetter(s, p, 'C').state.guesses, 1);
});

test('a word filled in by letters guessed on another word also unlocks the Big Link', () => {
  const p = { link: 'SNOW', words: ['ICE', 'FLAKE', 'FROST'], starters: [[0], [1], [2]] };
  const s = type(setFocus(newRound(p), 'w1'), p, 'EC');
  assert.equal(linkUnlocked(s), true);
  assert.equal(s.focus, 'link');
});

test('completing further clues costs a guess per letter, right or wrong', () => {
  let s = type(newRound(STAR), STAR, 'PACE');
  s = setFocus(s, 'w1');
  s = pressLetter(s, STAR, 'K').state;
  assert.equal(s.guesses, 1);
  assert.equal(s.tiles[1][4], 'filled');
  s = pressLetter(s, STAR, 'Q').state;
  assert.equal(s.guesses, 2);
});

test('wrong Big Link words cost a guess, repeats are free, backspace works', () => {
  let s = type(newRound(STAR), STAR, 'PACE');
  s = type(s, STAR, 'MOOX');
  s = backspace(s);
  s = type(s, STAR, 'N');
  let r = submitLink(s, STAR);
  assert.equal(r.result, 'wrong');
  assert.equal(r.state.guesses, 1);
  assert.deepEqual(r.state.attempts, ['MOON']);
  r = submitLink({ ...r.state, linkInput: 'MOON' }, STAR);
  assert.equal(r.result, 'repeat');
  assert.equal(r.state.guesses, 1);
});

test('there are 8 guesses', () => {
  assert.equal(MAX_GUESSES, 8);
});

test('using all 8 guesses ends the round as a loss and reveals the board', () => {
  let s = type(newRound(STAR), STAR, 'BDFGHIJ');
  assert.equal(s.guesses, 7);
  assert.equal(s.status, 'playing');
  s = type(s, STAR, 'M');
  assert.equal(s.guesses, 8);
  assert.equal(s.status, 'lost');
  assert.ok(s.tiles.every(row => row.every(Boolean)));
});

test('greyed-out letters are always finished with: pressing one is free, and they survive a trip to the Big Link', () => {
  let s = type(newRound(STAR), STAR, 'ZPACE');          // solve SPACE (Z is a miss)
  s = setFocus(setFocus(s, 'link'), 'w1');               // up to the Big Link, then back down to SPARKLE
  'ZPACES'.split('').forEach(L => assert.ok(usedUp(s, STAR, 1, L), L));
  assert.equal(type(s, STAR, 'ZPACES').guesses, s.guesses);
});

test('after the unlock, the two further clues keep separate keyboards', () => {
  const p = { link: 'SNOW', words: ['ICE', 'FLAKE', 'FROST'], starters: [[0], [1], [2]] };
  let s = setFocus(type(newRound(p), p, 'CE'), 'w1');
  s = pressLetter(s, p, 'F').state;
  assert.equal(s.guesses, 1);
  assert.equal(s.tiles[2][0], null);                     // F isn't given away on the third word
  s = setFocus(s, 'w2');
  assert.equal(usedUp(s, p, 2, 'F'), false);             // and its key isn't greyed out there
  s = pressLetter(s, p, 'F').state;
  assert.equal(s.guesses, 2);
  assert.equal(s.tiles[2][0], 'filled');
});

test('no greyed-out letter is ever still hidden, in any sample puzzle', () => {
  puzzles.forEach(p => {
    let s = newRound(p);
    s = type(s, p, 'ES' + p.words[0]);
    [1, 2].forEach(wi => p.words[wi].split('').forEach((c, k) => { if (usedUp(s, p, wi, c)) assert.ok(s.tiles[wi][k], p.link + c); }));
  });
});

test('a game saved under the old rules carries on: top-word letters are shared, and an unearned Big Link locks again', () => {
  const s = type(newRound(STAR), STAR, 'RPACE');
  const old = { ...s, tiles: s.tiles.map((r, wi) => r.map((x, k) => (wi && STAR.words[wi][k] === 'R' && x === 'cascade' ? null : x))) };
  assert.ok(old.tiles[2].filter(Boolean).length < s.tiles[2].filter(Boolean).length);
  delete old.shared;
  assert.deepEqual(catchUp(old, STAR).tiles, s.tiles);
  assert.deepEqual(catchUp(old, STAR).shared, s.shared);
  const early = { ...newRound(STAR), focus: 'link', linkInput: 'MO' };
  delete early.shared;
  assert.equal(catchUp(early, STAR).focus, 'w0');
  assert.equal(catchUp(early, STAR).linkInput, '');
});

test('the guess that ended the round is remembered, so the board can point at it', () => {
  assert.deepEqual(type(newRound(STAR), STAR, 'BDFGHIJM').last, { wi: 0, L: 'M' });
  let s = type(newRound(STAR), STAR, 'BDFGHIJPACE');      // 7 used, SPACE complete
  assert.deepEqual(pressLetter(setFocus(s, 'w1'), STAR, 'K').state.last, { wi: 1, L: 'K' });
  s = submitLink(type(s, STAR, 'MOON'), STAR).state;
  assert.equal(s.status, 'lost');
  assert.equal(s.last, null);                            // lost on a Big Link word: that's in attempts
});

test('winning reveals the rest as solved', () => {
  let s = setFocus(type(newRound(STAR), STAR, 'PACE'), 'link');
  s = submitLink(type(s, STAR, 'STAR'), STAR).state;
  assert.equal(s.status, 'won');
  assert.ok(s.tiles[2].includes('solved'));
});

test('stats: streaks, average guesses (a loss counts as the full allowance), no double counting', () => {
  let st = { played: 0, wins: 0, streak: 0, best: 0, totalGuesses: 0, lastNo: null, lastWinNo: null };
  st = recordResult(st, { no: 1, won: true, guesses: 4, maxGuesses: 7 });
  st = recordResult(st, { no: 2, won: true, guesses: 6, maxGuesses: 7 });
  st = recordResult(st, { no: 2, won: true, guesses: 6, maxGuesses: 7 });
  assert.equal(st.played, 2);
  assert.equal(st.streak, 2);
  st = recordResult(st, { no: 3, won: false, guesses: 7, maxGuesses: 7 });
  assert.equal(st.streak, 0);
  assert.equal(st.best, 2);
  assert.equal(st.totalGuesses, 17);
});

test('puzzle days follow UK time, wherever the player is', () => {
  assert.equal(puzzleNumberFor(new Date('2026-12-20T23:30:00Z')), 42);        // 23:30 in London
  assert.equal(puzzleNumberFor(new Date('2026-12-21T00:30:00Z')), 43);        // just after UK midnight
  assert.equal(puzzleNumberFor(new Date('2026-12-21T01:00:00-05:00')), 43);   // 8pm 20 Dec in New York is already 21 Dec in the UK
  assert.equal(dateForPuzzle(42), '2026-12-20');
  assert.equal(puzzleNumberFor(new Date('2027-06-30T23:30:00Z')) - puzzleNumberFor(new Date('2027-06-30T22:30:00Z')), 1); // summer time: midnight is 23:00 UTC
});

test('countdown runs to midnight UK time, clock changes included', () => {
  assert.equal(msUntilNextPuzzle(Date.parse('2026-12-20T22:00:00Z')), 2 * 3600000);
  assert.equal(msUntilNextPuzzle(Date.parse('2027-07-01T21:30:00Z')), 1.5 * 3600000);   // BST: midnight = 23:00 UTC
  assert.equal(msUntilNextPuzzle(Date.parse('2027-03-27T23:00:00Z')), 1 * 3600000);     // the night the clocks go forward
});

test('a puzzle with a date is used on that UK day; others keep rotating', () => {
  const list = [...puzzles, { link: 'SNOW', words: ['SLEDGE', 'FLAKES', 'WINTER'], starters: [[0], [1], [2]], date: '2026-12-21' }];
  assert.equal(puzzleFor(list, 43).link, 'SNOW');
  assert.equal(puzzleFor(list, 42).link, 'STAR');
  assert.equal(puzzleFor(list, 44).link, puzzleFor(puzzles, 44).link);
});

test('share text: name, date, guesses, streak, invitation and link, with no emojis', () => {
  globalThis.location = { origin: 'https://milkshakebez.github.io', pathname: '/biglink/' };
  const win = shareText({ no: 48, guesses: 4, won: true, streak: 3 });
  assert.equal(win, 'BIG LINK\n26 December 2026\nSolved in 4/8 guesses\nStreak: 3 days\n\nThree words, one hidden link. Find it.\nhttps://milkshakebez.github.io/biglink/');
  const loss = shareText({ no: 48, guesses: 8, won: false, streak: 0 });
  assert.match(loss, /Out of guesses, 8\/8 used/);
  assert.doesNotMatch(loss, /Streak/);
  assert.doesNotMatch(win + loss, /\p{Extended_Pictographic}|\p{Regional_Indicator}/u);
});
