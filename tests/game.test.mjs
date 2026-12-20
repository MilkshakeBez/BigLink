// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newRound, pressLetter, submitLink, setFocus, canFocus, backspace } from '../js/game.js';
import { validatePuzzle, puzzleFor, puzzleNumberFor } from '../js/puzzles.js';
import { recordResult } from '../js/storage.js';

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
  assert.equal(puzzleNumberFor(new Date(2026, 11, 20)), 42);
});

test('starter letters show, and the first word\'s starters cascade', () => {
  const s = newRound(STAR);
  assert.equal(s.tiles[0][0], 'starter');        // S in SPACE
  assert.equal(s.tiles[1][0], 'cascade');        // S cascaded into SPARKLE
  assert.equal(s.tiles[1][3], 'starter');        // R starter in SPARKLE
  assert.equal(s.focus, 'w0');
});

test('right letters in the first word are free and cascade; wrong ones cost', () => {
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

test('solving the first word moves focus to the Big Link', () => {
  const s = type(newRound(STAR), STAR, 'PACE');
  assert.equal(s.focus, 'link');
  assert.equal(s.guesses, 0);
});

test('the Big Link can be guessed from the start; digging waits for word 1', () => {
  let s = newRound(STAR);
  assert.equal(canFocus(s, 'link'), true);
  assert.equal(canFocus(s, 'w1'), false);
  s = setFocus(s, 'w1');
  assert.equal(s.focus, 'w0');
  s = setFocus(s, 'link');
  s = type(s, STAR, 'STAR');
  assert.equal(submitLink(s, STAR).state.status, 'won');
});

test('digging costs a guess per letter, right or wrong', () => {
  let s = type(newRound(STAR), STAR, 'PACE');
  s = setFocus(s, 'w1');
  s = pressLetter(s, STAR, 'K').state;
  assert.equal(s.guesses, 1);
  assert.equal(s.tiles[1][4], 'filled');
  s = pressLetter(s, STAR, 'Q').state;
  assert.equal(s.guesses, 2);
});

test('wrong Big Link words cost a guess, repeats are free, backspace works', () => {
  let s = setFocus(newRound(STAR), 'link');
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

test('using all 7 guesses ends the round as a loss and reveals the board', () => {
  const s = type(newRound(STAR), STAR, 'BDFGHIJ');
  assert.equal(s.guesses, 7);
  assert.equal(s.status, 'lost');
  assert.ok(s.tiles.every(row => row.every(Boolean)));
});

test('winning reveals the rest as solved', () => {
  let s = setFocus(type(newRound(STAR), STAR, 'PACE'), 'link');
  s = submitLink(type(s, STAR, 'STAR'), STAR).state;
  assert.equal(s.status, 'won');
  assert.ok(s.tiles[2].includes('solved'));
});

test('stats: streaks, average guesses (a loss counts as 7), no double counting', () => {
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
