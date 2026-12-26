// Country vs. Country leaderboard, backed by Supabase (tables and rules in supabase/setup.sql).
// When a player finishes today's puzzle we send one row: puzzle number, country, guesses used and whether
// they solved it, plus a random id made on this device so each device counts once a day. No names, no accounts.
// Nobody can read anyone else's result: the game only asks the database for each country's totals.
//
// With SUPABASE left empty in js/config.js, nothing is sent, get() returns no rows and the league stays hidden.
// The league appears by itself once get() returns rows for at least MIN_COUNTRIES countries.

import { SUPABASE } from './config.js';

export const TABS = ['TODAY', 'MONTH', 'ALL-TIME'];

// The league only means something once more than one country is playing.
export const MIN_COUNTRIES = 2;

const DEVICE_KEY = 'biglink-device';  // the random id for this device
const SENT_KEY = 'biglink-sent';      // the last puzzle number this device's result was sent for
const TIMEOUT_MS = 5000;              // give up quietly if Supabase is slow or unreachable

function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* private mode etc. */ } }

// A random id, made once and kept on this device. It says nothing about who the player is.
export function deviceId() {
  let id = load(DEVICE_KEY);
  if (typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id)) return id;
  id = globalThis.crypto?.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  save(DEVICE_KEY, id);
  return id;
}

export const isOnline = () => !!(SUPABASE && SUPABASE.url && SUPABASE.key);

async function call(path, body, prefer) {
  const headers = { apikey: SUPABASE.key, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl && setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(SUPABASE.url.replace(/\/$/, '') + path, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl?.signal });
  } finally { if (timer) clearTimeout(timer); }
}

// Turns the database's rows into what the summary card draws: [{ code, avg, players, rank }], best first.
export function toRows(data) {
  if (!Array.isArray(data)) return [];
  return data
    .map(r => ({ code: String(r.code), avg: Number(r.avg), players: Number(r.players) || 0 }))
    .filter(r => r.code && Number.isFinite(r.avg) && r.players > 0)
    .sort((a, b) => a.avg - b.avg || b.players - a.players)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

// The database's answer as { place, tied, players }, or null if it makes no sense (or nobody has finished yet).
export function toRank(data) {
  const r = Array.isArray(data) ? data[0] : data;
  const place = Number(r?.place), tied = Number(r?.tied), players = Number(r?.players);
  return place >= 1 && tied >= 1 && players >= place ? { place, tied, players } : null;
}

export const LeaderboardService = {
  // Where a finished puzzle places among everyone in the world who has finished it so far.
  // Never throws: offline, or before world_rank() is set up in Supabase, gives null and the summary leaves it out.
  async worldRank({ puzzleNo, guesses, won }) {
    if (!isOnline() || !puzzleNo) return null;
    try {
      const res = await call('/rest/v1/rpc/world_rank', { p_no: puzzleNo, p_guesses: guesses, p_won: !!won });
      return res.ok ? toRank(await res.json()) : null;
    } catch (e) {
      return null;
    }
  },

  // Rows for a tab, as of puzzle number puzzleNo. Never throws: offline gives no rows, so the league hides.
  async get(tab, puzzleNo) {
    if (!isOnline() || !puzzleNo) return [];
    try {
      const res = await call('/rest/v1/rpc/league', { p_tab: tab, p_no: puzzleNo });
      if (!res.ok) return [];
      return toRows(await res.json());
    } catch (e) {
      return [];
    }
  },

  // Called once when a player finishes today's puzzle. Never throws.
  // A "duplicate" answer (409) means this device already sent today's result, which is fine.
  async submit({ puzzleNo, country, guesses, won }) {
    if (!isOnline()) return { ok: false, reason: 'offline' };
    if (load(SENT_KEY) === puzzleNo) return { ok: true, already: true };
    try {
      const res = await call('/rest/v1/results', { puzzle_no: puzzleNo, device: deviceId(), country, guesses, won: !!won }, 'return=minimal');
      if (res.ok || res.status === 409) { save(SENT_KEY, puzzleNo); return { ok: true }; }
      return { ok: false, reason: 'status ' + res.status };
    } catch (e) {
      return { ok: false, reason: 'network' };
    }
  }
};
