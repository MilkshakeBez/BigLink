// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPABASE } from '../js/config.js';
import { LeaderboardService, toRows, toRank, MIN_COUNTRIES } from '../js/leaderboard.js';

// A tiny stand-in for the browser's localStorage and for Supabase.
const store = {};
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
let calls = [];
function fakeSupabase(answer) {
  calls = [];
  globalThis.fetch = async (url, opts) => { calls.push({ url, body: JSON.parse(opts.body), headers: opts.headers }); return answer(url); };
}
const reply = (status, json) => ({ ok: status < 300, status, json: async () => json });

// The tests below swap in their own Supabase address and put the real one back at the end.
const REAL = { ...SUPABASE };
const restore = () => Object.assign(SUPABASE, REAL);

test('with no Supabase set up, nothing is sent and the league stays hidden', async () => {
  SUPABASE.url = ''; SUPABASE.key = '';
  try {
    fakeSupabase(() => { throw new Error('should not be called'); });
    assert.deepEqual(await LeaderboardService.get('TODAY', 43), []);
    assert.equal((await LeaderboardService.submit({ puzzleNo: 43, country: 'UK', guesses: 4, won: true })).ok, false);
    assert.equal(calls.length, 0);
  } finally { restore(); }
});

test('the live settings hold a publishable key, never a secret one', () => {
  assert.match(REAL.url, /^https:\/\/[a-z0-9]+\.supabase\.co$/);
  assert.match(REAL.key, /^sb_publishable_/);
});

test('rows come back best first, ranked, lowest average guesses on top', () => {
  const rows = toRows([{ code: 'UK', avg: '6.2', players: 40 }, { code: 'JP', avg: 4.5, players: 3 }, { code: 'CA', avg: 6.2, players: 90 }]);
  assert.deepEqual(rows.map(r => [r.code, r.rank]), [['JP', 1], ['CA', 2], ['UK', 3]]);
  assert.equal(rows[2].avg, 6.2);
  assert.ok(MIN_COUNTRIES >= 2);
});

test('submit sends one row per puzzle, and a duplicate (409) counts as sent', async () => {
  SUPABASE.url = 'https://example.supabase.co/'; SUPABASE.key = 'sb_publishable_test';
  try {
    fakeSupabase(() => reply(409));
    assert.equal((await LeaderboardService.submit({ puzzleNo: 43, country: 'JP', guesses: 8, won: false })).ok, true);
    assert.equal(calls[0].url, 'https://example.supabase.co/rest/v1/results');
    assert.equal(calls[0].headers.apikey, 'sb_publishable_test');
    const { device, ...rest } = calls[0].body;
    assert.match(device, /^[0-9a-f-]{36}$/);
    assert.deepEqual(rest, { puzzle_no: 43, country: 'JP', guesses: 8, won: false });
    // Same puzzle again: not re-sent. Next puzzle: same device id.
    await LeaderboardService.submit({ puzzleNo: 43, country: 'JP', guesses: 8, won: false });
    assert.equal(calls.length, 1);
    fakeSupabase(() => reply(201));
    await LeaderboardService.submit({ puzzleNo: 44, country: 'JP', guesses: 3, won: true });
    assert.equal(calls[0].body.device, device);
  } finally { restore(); }
});

test('get asks the league for the tab and puzzle, and fails quietly', async () => {
  SUPABASE.url = 'https://example.supabase.co'; SUPABASE.key = 'k';
  try {
    fakeSupabase(() => reply(200, [{ code: 'UK', avg: 5, players: 2 }, { code: 'USA', avg: 4, players: 1 }]));
    const rows = await LeaderboardService.get('MONTH', 43);
    assert.equal(calls[0].url, 'https://example.supabase.co/rest/v1/rpc/league');
    assert.deepEqual(calls[0].body, { p_tab: 'MONTH', p_no: 43 });
    assert.deepEqual(rows.map(r => r.code), ['USA', 'UK']);
    fakeSupabase(() => reply(500));
    assert.deepEqual(await LeaderboardService.get('TODAY', 43), []);
    fakeSupabase(() => { throw new Error('offline'); });
    assert.deepEqual(await LeaderboardService.get('TODAY', 43), []);
    assert.equal((await LeaderboardService.submit({ puzzleNo: 45, country: 'UK', guesses: 2, won: true })).ok, false);
  } finally { restore(); }
});

test('world rank asks about this result, and is left out when it cannot be trusted', async () => {
  SUPABASE.url = 'https://example.supabase.co'; SUPABASE.key = 'k';
  try {
    fakeSupabase(() => reply(200, [{ place: 3, tied: 2, players: 14 }]));
    assert.deepEqual(await LeaderboardService.worldRank({ puzzleNo: 43, guesses: 4, won: true }), { place: 3, tied: 2, players: 14 });
    assert.equal(calls[0].url, 'https://example.supabase.co/rest/v1/rpc/world_rank');
    assert.deepEqual(calls[0].body, { p_no: 43, p_guesses: 4, p_won: true });
    fakeSupabase(() => reply(404, { message: 'not set up yet' }));
    assert.equal(await LeaderboardService.worldRank({ puzzleNo: 43, guesses: 4, won: true }), null);
    fakeSupabase(() => { throw new Error('offline'); });
    assert.equal(await LeaderboardService.worldRank({ puzzleNo: 43, guesses: 4, won: true }), null);
  } finally { restore(); }
  assert.equal(toRank([]), null);
  assert.equal(toRank([{ place: 1, tied: 0, players: 0 }]), null);       // the player's own result never arrived
});
