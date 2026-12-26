// Big Link — screen code. Draws the game from state and turns taps/keys into game actions.

import { MAX_GUESSES, COUNTRIES, OTHER_GAMES, countryBy } from './config.js';
import { loadPuzzles, loadDay, puzzleFor, puzzleNumberFor, msUntilNextPuzzle } from './puzzles.js';
import { newRound, pressLetter, backspace, submitLink, setFocus, canFocus, linkUnlocked, wordDone, usedUp, catchUp } from './game.js';
import { Storage, recordResult } from './storage.js';
import { LeaderboardService, TABS, MIN_COUNTRIES } from './leaderboard.js';
import { shareText, shareResult } from './share.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = (n) => String(n).padStart(2, '0');
const ordinal = (n) => n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
const titleCase = (w) => w.charAt(0) + w.slice(1).toLowerCase();
const WORD_NAMES = ['top', 'middle', 'bottom'];

// iPad and desktop get the wide view (see the end of css/styles.css; keep the two in step).
const WIDE_QUERY = '(min-width: 700px) and (min-height: 600px)';
const isWide = () => matchMedia(WIDE_QUERY).matches;

// ?day=+1 / ?day=-3 in the address previews other days' puzzles (for testing the rotation).
const dayOffset = Number(new URLSearchParams(location.search).get('day')) || 0;

// The end of a round, in milliseconds: a losing guess is held on screen, then the answer shows, then the summary opens.
const HOLD_LAST_GUESS = 1500, SHOW_ANSWER = 2500, SHOW_WIN = 3000;

const app = {
  puzzles: [], no: 0, p: null,
  game: null,
  fresh: {}, shake: null, wrongFlash: false, justUnlocked: false, lockHint: false, hold: false, finale: false, flashInput: '',
  modal: null, helpStep: 0, countryOpen: false, countryPick: null, lbTab: 'TODAY', lbRows: [], lbAll: [], rank: null,
  country: Storage.getCountry(), stats: Storage.getStats(),
  timers: {}
};

function later(name, ms, fn) { clearTimeout(app.timers[name]); app.timers[name] = setTimeout(fn, ms); }

/* ---------------- Actions ---------------- */

function save() { if (!app.preview) Storage.setToday(app.no, app.game); }

function onLetter(L) {
  if (app.modal || app.wrongFlash || app.hold) return;
  const { state, fresh, missed } = pressLetter(app.game, app.p, L);
  if (state === app.game) return;
  const wasPlaying = app.game.status === 'playing';
  const guessedIn = app.game.focus;
  if (!linkUnlocked(app.game) && linkUnlocked(state) && state.status === 'playing') {
    app.justUnlocked = true;
    later('unlocked', 1600, () => { app.justUnlocked = false; render(); });
  }
  app.game = state; app.lockHint = false;
  app.fresh = fresh;
  if (missed && guessedIn !== 'link') app.shake = guessedIn;
  later('fresh', 900, () => { app.fresh = {}; render(); });
  later('shake', 360, () => { app.shake = null; render(); });
  save();
  if (wasPlaying && state.status !== 'playing') onRoundOver();
  render();
}

function onBackspace() {
  if (app.modal || app.wrongFlash) return;
  app.game = backspace(app.game); save(); render();
}

function onEnter() {
  if (app.modal || app.wrongFlash) return;
  const typed = app.game.linkInput;
  const { state, result } = submitLink(app.game, app.p);
  if (!result) return;
  const lost = state.status === 'lost';
  if (result === 'win') { app.game = state; save(); onRoundOver(); render(); return; }
  // Wrong (or repeated) word: flash the tiles brick, shake, then clear.
  app.game = { ...state, linkInput: '' }; save();
  app.game = { ...state, linkInput: typed };
  app.wrongFlash = true; app.shake = 'link';
  if (lost) { onRoundOver(); render(); return; }
  render();
  later('shake', 360, () => { app.shake = null; render(); });
  later('wrong', reducedMotion() ? 350 : 700, () => {
    app.wrongFlash = false;
    app.game = { ...app.game, linkInput: '' };
    save(); render();
  });
}

function onFocus(target) {
  if (app.modal || app.wrongFlash) return;
  // Tapping the locked Big Link rattles the lock and says how to open it.
  if (target === 'link' && app.game.status === 'playing' && !linkUnlocked(app.game)) {
    app.lockHint = true; app.shake = 'lock'; render();
    later('shake', 360, () => { app.shake = null; render(); });
    later('hint', 2600, () => { app.lockHint = false; render(); });
    return;
  }
  app.lockHint = false;
  app.game = setFocus(app.game, target); save(); render();
}

function onRoundOver() {
  const won = app.game.status === 'won';
  if (!app.preview) {
    app.stats = recordResult(app.stats, { no: app.no, won, guesses: app.game.guesses, maxGuesses: MAX_GUESSES });
    Storage.setStats(app.stats);
    app.sending = LeaderboardService.submit({ puzzleNo: app.no, country: app.country, guesses: app.game.guesses, won });
  }
  // These redraw the board; stop them so the ending plays through once.
  ['fresh', 'shake', 'unlocked', 'hint'].forEach(t => clearTimeout(app.timers[t]));
  app.finale = true;
  const showSummary = () => { app.finale = false; app.shake = null; app.fresh = {}; if (app.modal) render(); else openModal('summary'); };
  if (won) { later('summary', SHOW_WIN, showSummary); return; }
  app.hold = true;
  later('hold', HOLD_LAST_GUESS, () => {
    app.hold = false; app.wrongFlash = false; app.shake = null; app.fresh = {};
    app.game = { ...app.game, linkInput: '' };
    render();
    later('summary', SHOW_ANSWER, showSummary);
  });
}

// Show the summary straight away, then fill in the country part when the numbers arrive.
async function loadLeague() {
  await app.sending;   // so today's numbers already include this player's result
  const tab = app.lbTab;
  const g = app.game, no = app.no;
  const [rows, all, rank] = await Promise.all([LeaderboardService.get(tab, no), LeaderboardService.get('ALL-TIME', no),
    app.preview ? null : LeaderboardService.worldRank({ puzzleNo: no, guesses: g.guesses, won: g.status === 'won' })]);
  if (app.modal !== 'summary' || app.lbTab !== tab || app.no !== no || (!all.length && !rank)) return;
  const card = document.querySelector('.summary-card'), top = card ? card.scrollTop : 0;
  app.lbRows = rows; app.lbAll = all; app.rank = rank; render();
  const again = document.querySelector('.summary-card'); if (again) again.scrollTop = top;
}

async function openModal(name) {
  app.modal = name;
  if (name === 'summary') { clearTimeout(app.timers.summary); app.finale = false; loadLeague(); }
  if (name === 'help') app.helpStep = 0;
  if (name === 'country') { app.countryOpen = app.firstVisit; app.countryPick = null; }
  render();
}
function closeModal() {
  if (app.modal === 'help') Storage.setSeenHelp();
  app.modal = null; render();
}

/* ---------------- Rendering ---------------- */

function tile(kind, ch, extra = '', style = '', aria = '') {
  return `<span class="tl t-${kind} ${extra}" style="${style}" aria-label="${aria}">${ch || ''}</span>`;
}

function render() {
  const g = app.game, p = app.p;
  const playing = g.status === 'playing';
  const linkActive = playing && g.focus === 'link';
  const over = !playing && !app.hold;       // the ending is showing: the winning word, or the answer
  const lostOn = g.status === 'lost' ? g.last : null;      // the letter that used up the last guess, if it was a letter
  // Losing fills in every word, so look only at what the player had found.
  const unlocked = g.status === 'won' || g.tiles.some(r => r.every(x => x && x !== 'lost'));

  // Header
  const c = countryBy(app.country);
  $('flagPill').innerHTML = `${c.flag} ${c.code}<svg width="9" height="6" viewBox="0 0 9 6" aria-hidden="true"><path d="M0 0h9L4.5 6z" fill="#6A4120"/></svg>`;
  $('flagPill').setAttribute('aria-label', `Change country, currently ${c.name}`);
  const out = g.guesses >= MAX_GUESSES;
  $('counter').setAttribute('aria-label', `${g.guesses} of ${MAX_GUESSES} guesses used`);
  $('counter').innerHTML = `<span class="counter-num">${g.guesses}/${MAX_GUESSES} <small>GUESSES</small></span>
    <span class="pips">${Array.from({ length: MAX_GUESSES }, (_, i) => `<i class="pip ${i < g.guesses ? (out ? 'out' : 'used') : ''}"></i>`).join('')}</span>`;

  // Big Link panel
  const linkTiles = p.link.split('').map((ch, i) => {
    let kind = 'open', shown = '';
    if (g.status === 'won') { kind = 'solved'; shown = ch; }
    else if (g.status === 'lost' && !app.hold) { kind = 'answer'; shown = ch; }
    else if (app.wrongFlash) { kind = 'wrong'; shown = g.linkInput[i]; }
    else if (!unlocked) kind = 'locked';
    else if (g.linkInput[i]) { kind = 'typed'; shown = g.linkInput[i]; }
    const reveal = app.finale && over;
    return tile(kind, shown, reveal ? 'final' : '', reveal ? `animation-delay:${i * 110}ms` : '', `Big Link letter ${i + 1}${shown ? ', ' + shown : ', empty'}`);
  }).join('');
  const attempts = g.attempts.slice(-3).map((w, i, all) => `<span class="attempt ${over && g.status === 'lost' && !g.last && i === all.length - 1 ? 'last' : ''}" aria-label="Wrong guess ${w}">${w.split('').map(ch => tile('x', ch, 'mini')).join('')}</span>`).join('');
  const panelCls = g.status === 'won' ? 'won' : app.wrongFlash && app.hold ? 'miss' : over ? 'lost' : linkActive ? 'active' : unlocked ? '' : 'locked';

  const linkHtml = `<button class="link-panel ${panelCls} ${app.shake === 'link' ? 'shake' : ''}" data-action="focus" data-target="link" data-help="link" ${playing ? '' : 'disabled'} aria-pressed="${linkActive}" aria-label="${unlocked ? 'Guess the Big Link' : 'The Big Link, locked. Complete any word to unlock it'}">
      <span class="link-title"><b>THE BIG LINK</b><span>· ${over && g.status === 'lost' ? 'the answer' : p.link.length + ' letters'}</span></span>
      <span class="link-tiles">${linkTiles}</span>
      <span class="bar ${linkActive ? 'on' : ''}" style="width:${p.link.length * 64 - 8}px"><i></i></span>
      ${g.attempts.length ? `<span class="attempts">${attempts}</span>` : ''}
    </button>`;

  // The lock sits on the line between the Big Link and the three words.
  const lockHtml = `<div class="lock-line ${unlocked ? 'open' : ''} ${app.justUnlocked ? 'just' : ''}" data-help="lock">
      <span class="lock ${app.shake === 'lock' ? 'shake' : ''}" role="img" aria-label="${unlocked ? 'Big Link unlocked' : 'Big Link locked'}">${lockIcon(unlocked)}</span>
    </div>`;

  // The three words, one per row
  let html = `<div class="words ${over ? 'over' : ''}" data-help="words">`;
  p.words.forEach((word, wi) => {
    const id = 'w' + wi;
    const active = playing && g.focus === id;
    const done = playing && wordDone(g, wi);
    const tiles = word.split('').map((ch, k) => {
      const s = app.hold && g.tiles[wi][k] === 'lost' ? null : g.tiles[wi][k];
      const mark = lostOn && lostOn.wi === wi && lostOn.L === ch ? 'lastguess' : '';
      const fi = app.fresh[wi + '-' + k];
      return tile(done ? 'solved' : s || 'empty', s ? ch : '', `${fi !== undefined ? 'pop' : ''} ${mark}`, fi !== undefined ? `animation-delay:${fi * 60}ms` : '',
        `Letter ${k + 1}, ${s ? ch + ', ' + s : 'hidden'}`);
    }).join('');
    html += `<button class="word ${active ? 'active' : ''} ${lostOn && lostOn.wi === wi ? 'lastword' : ''} ${playing && !active && !done ? 'dim' : ''} ${app.shake === id ? 'shake' : ''}" data-action="focus" data-target="${id}"
        ${canFocus(g, id) ? '' : 'disabled'} aria-pressed="${active}" aria-label="${done ? `The ${WORD_NAMES[wi]} word, complete` : `Guess the ${WORD_NAMES[wi]} word`}">${tiles}</button>`;
  });
  html += `</div>`;
  $('board').innerHTML = linkHtml + lockHtml + html;

  // Banner
  let b;
  if (app.hold) b = lostOn
    ? { cls: 'wrong', t: `LAST GUESS · ${lostOn.L}`, s: p.words[lostOn.wi].includes(lostOn.L) ? 'That letter fits, but it used your last guess.' : 'Not in this word, and that was your last guess.' }
    : { cls: 'wrong', t: 'NOT THE LINK', s: 'That was your last guess.' };
  else if (g.status === 'won') b = { cls: 'won', t: `SOLVED IN ${g.guesses} / ${MAX_GUESSES}`, s: 'Nicely linked. See how your country did.' };
  else if (g.status === 'lost') b = { cls: 'lost', t: 'OUT OF GUESSES', s: `The link was ${p.link}. Back at midnight.` };
  else if (app.wrongFlash) b = { cls: 'wrong', t: 'NOT THE LINK', s: 'That cost a guess. Try another word.' };
  else if (app.lockHint) b = { cls: '', t: 'THE BIG LINK IS LOCKED', s: 'Complete any one of the three words to unlock it.' };
  else if (g.focus === 'link') b = { cls: '', t: `${app.justUnlocked ? 'UNLOCKED' : 'GUESSING'} · THE BIG LINK`, s: 'Type the word, then Enter. Wrong words cost a guess.' };
  else if (!unlocked) b = { cls: '', t: `GUESSING · ${WORD_NAMES[Number(g.focus.slice(1))].toUpperCase()} WORD`, s: 'Complete any one word to unlock the Big Link.' };
  else b = { cls: '', t: `COMPLETING · ${WORD_NAMES[Number(g.focus.slice(1))].toUpperCase()} WORD`, s: 'New letters cost a guess. Used letters are greyed out.' };
  const arrowColour = b.cls === 'wrong' ? '#7A3520' : b.cls ? '#2E231C' : '#FBF5EA';
  $('banner').className = `banner ${b.cls}`;
  $('banner').innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="${arrowColour}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 12V2M2.5 6.5L7 2l4.5 4.5"/></svg>
    <span class="banner-text"><b>${b.t}</b><span>${b.s}</span></span>
    ${over && app.modal !== 'summary' ? '<button class="btn-summary" data-action="open-summary">SUMMARY</button>' : ''}`;

  // Keyboard. Each word keeps its own. Greyed out always means done: guessed before the
  // unlock or already on show. Letters guessed on the other further clue stay available.
  const wi = g.focus === 'link' ? -1 : Number(g.focus.slice(1));
  const tried = wi < 0 ? [] : g.tried[wi];
  const cur = wi < 0 ? '' : p.words[wi];
  const keyCls = (L) => {
    if (lostOn) return L === lostOn.L ? 'final' : '';
    if (tried.includes(L)) return cur.includes(L) ? 'hit' : 'miss';
    if (wi >= 0 && usedUp(g, p, wi, L)) return 'used';
    return '';
  };
  const key = (L) => `<button class="key ${keyCls(L)}" data-action="key" data-key="${L}" aria-label="${L}${keyCls(L) ? ', used' : ''}">${L}</button>`;
  const enterOn = linkActive && !app.wrongFlash && g.linkInput.length === p.link.length;
  $('keyboard').classList.toggle('over', !playing);
  $('keyboard').innerHTML = `
    <div class="kb-row">${'QWERTYUIOP'.split('').map(key).join('')}</div>
    <div class="kb-row">${'ASDFGHJKL'.split('').map(key).join('')}</div>
    <div class="kb-row">
      <button class="key wide ${enterOn ? 'hit' : 'dim'}" data-action="enter" aria-label="Enter">ENTER</button>
      ${'ZXCVBNM'.split('').map(key).join('')}
      <button class="key wide ${linkActive ? '' : 'dim'}" data-action="back" aria-label="Delete"><svg width="22" height="16" viewBox="0 0 22 16" fill="none" stroke="#3D3028" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 1h13v14H7L1 8z"/><path d="M11 5l6 6M17 5l-6 6"/></svg></button>
    </div>`;

  renderOverlay();
  fitBoard();
}

function renderOverlay() {
  const el = $('overlay');
  if (app.modal === 'country') el.innerHTML = countryHTML();
  else if (app.modal === 'summary') { el.innerHTML = summaryHTML(); window.OtherGames?.attach(el); } // js/othergames.js: the button and Played today ✓
  else if (app.modal === 'help') { el.innerHTML = '<div class="help-layer" role="dialog" aria-label="How to play"><div class="help-ring" id="helpRing"></div><div class="help-card" id="helpCard"></div></div>'; placeHelp(); }
  else el.innerHTML = '';
}

// A brass padlock in the tile colours; the shackle swings up when the Big Link is unlocked.
const lockIcon = (open) => `<svg width="22" height="26" viewBox="0 0 22 26" aria-hidden="true">
    <path class="shackle" d="M6 13V8a5 5 0 0 1 10 0v5" ${open ? 'transform="translate(0 -1.5) rotate(-24 6 12)"' : ''}/>
    <rect class="lock-body" x="2.5" y="11.5" width="17" height="13" rx="3.5"/>
    <path class="keyhole" d="M11 16.2v3.6"/></svg>`;

const closeIcon = '<svg width="16" height="16" viewBox="0 0 16 16" stroke="#6A5545" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14"/></svg>';

function countryHTML() {
  const pick = countryBy(app.countryPick || app.country);
  const first = app.firstVisit;
  return `<div class="scrim" ${first ? '' : 'data-action="scrim"'}><div class="modal country" role="dialog" aria-label="Represent your country">
    <div class="country-head"><h2>${first ? 'WHERE ARE YOU PLAYING FROM?' : 'REPRESENT YOUR COUNTRY'}</h2>${first ? '' : `<button class="close-btn" data-action="close" aria-label="Close">${closeIcon}</button>`}</div>
    <p>${first ? 'Pick your country before your first puzzle. Your results count towards it in the Country vs. Country league.' : 'Every puzzle you finish counts towards your country in the Country vs. Country league.'}</p>
    <div class="rule-head">YOUR COUNTRY</div>
    <div class="your-country"><span>${pick.flag} ${pick.name}</span>
      <button class="swap-btn" data-action="toggle-countries" aria-label="Swap country" aria-expanded="${app.countryOpen}"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#3D3028" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h13l-3-3M17 13H4l3 3"/></svg></button></div>
    ${app.countryOpen ? `<div class="country-list">${COUNTRIES.map(x => `<button data-action="pick-country" data-code="${x.code}" aria-pressed="${x.code === pick.code}">${x.flag} ${x.name}</button>`).join('')}</div>` : ''}
    <button class="btn-primary" data-action="confirm-country">${first ? 'CONFIRM' : 'CONFIRM SWAP'}</button>
  </div></div>`;
}

function summaryHTML() {
  const g = app.game, p = app.p, st = app.stats, won = g.status === 'won';
  const c = countryBy(app.country);
  const avg = st.played ? (st.totalGuesses / st.played).toFixed(1) : '—';
  const winPct = st.played ? Math.round((st.wins / st.played) * 100) + '%' : '—';
  const rows = app.lbRows.map(r => {
    const rc = countryBy(r.code), me = r.code === app.country, plus = me && app.lbTab === 'TODAY';
    const note = plus ? '+1 added' : (r.players >= 100000 ? Math.round(r.players / 1000) + 'k' : r.players.toLocaleString('en-GB'));
    return `<div class="lb-row ${me ? 'me' : ''}"><span class="rank">${ordinal(r.rank)}</span><span class="name">${rc.flag} ${rc.name} <em>· ${r.avg.toFixed(1)} avg</em></span><span class="note ${plus ? 'plus' : ''}">${note}</span></div>`;
  }).join('');
  // The league opens once more than one country has real results. Until then the player's own country shows, with its real average.
  const leagueOpen = app.lbAll.length >= MIN_COUNTRIES;
  const mine = app.lbAll.find(r => r.code === app.country);
  const rk = app.rank, num = (n) => n.toLocaleString('en-GB');
  // A percentage only means something with a crowd; below that the position says it all.
  const top = rk && rk.players >= 100 ? Math.max(1, Math.ceil(rk.place / rk.players * 100)) : 0;
  const rankHtml = !rk ? '' : `<div class="rule-head">WORLD RANK TODAY</div>
    <div class="world-rank"><b>${rk.tied > 1 && !top ? '<small>JOINT</small> ' : ''}${num(rk.place)}${ordinal(rk.place).slice(String(rk.place).length)}</b><span>of ${num(rk.players)} ${rk.players === 1 ? 'player' : 'players'}${top ? '' : ' so far'}</span>${top && top <= 50 ? `<em>TOP ${top}%</em>` : ''}</div>`;
  const ms = msUntilNextPuzzle();
  const cd = `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}`;
  return `<div class="scrim summary" data-action="scrim"><div class="modal summary-card" role="dialog" aria-label="Round summary">
    <button class="close-btn" data-action="close" aria-label="Close summary">${closeIcon}</button>
    <div class="ribbon"><div><span>${won ? 'VICTORY!' : 'SO CLOSE'}</span></div></div>
    <div class="summary-title"><h2>BIG LINK #${String(app.no).padStart(3, '0')}</h2><b>Big Link: ${p.link}</b><span>${p.words.map(titleCase).join(' · ')}</span></div>
    <div class="divider"></div>
    <div class="result"><b>${won ? `${g.guesses} / ${MAX_GUESSES} Guesses Used` : 'Out of guesses'}</b>
      <div class="result-pips">${Array.from({ length: MAX_GUESSES }, (_, i) => `<i class="${i < g.guesses ? 'used' : ''}"></i>`).join('')}<span>${won ? 'Under Par!' : 'Back tomorrow'}</span></div></div>
    <div class="rule-head">PERSONAL STATS</div>
    <div class="stats"><div><b>${st.streak}</b><span>CURRENT STREAK</span></div><div><b>${avg}</b><span>AVG GUESSES</span></div><div><b>${winPct}</b><span>WIN RATE</span></div></div>
    <button class="btn-primary" data-action="share" id="shareBtn">Share Result<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#2E231C" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="2"/><path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5"/></svg></button>
    ${rankHtml}
    ${leagueOpen ? `<div class="rule-head">COUNTRY VS. COUNTRY</div>
    <div class="tabs" role="tablist">${TABS.map(t => `<button role="tab" data-action="tab" data-tab="${t}" aria-selected="${app.lbTab === t}">${t}</button>`).join('')}</div>
    <div>${rows}</div>
    <div class="contribution">Your ${won ? `${g.guesses}/${MAX_GUESSES} ` : ''}result counted for ${c.flag} ${c.code} today.</div>` : `<div class="rule-head">YOUR COUNTRY</div>
    <div class="home-country"><span class="home-flag">${c.flag}</span><span class="home-name"><b>${c.name}</b><span>${mine ? `${mine.players.toLocaleString('en-GB')} ${mine.players === 1 ? 'result' : 'results'} so far` : 'Your results count towards it'}</span></span>${mine ? `<span class="home-avg"><b>${mine.avg.toFixed(1)}</b><span>AVG GUESSES</span></span>` : ''}</div>
    ${app.lbAll.length ? '<div class="contribution">The Country vs. Country league opens when a second country joins in.</div>' : ''}`}
    <div class="countdown"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#6A5545" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M8 4.5V8l2.5 1.5"/></svg>NEXT PUZZLE IN <b id="countdown">${cd}</b></div>
    <button class="og-play" type="button" aria-controls="otherGames"><span>PLAY OTHER GAMES</span><span class="og-play__go" aria-hidden="true"><svg width="16" height="20" viewBox="0 0 16 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v15M2 11l6 6 6-6"/></svg></span></button>
    <div class="og-cards" id="otherGames">${OTHER_GAMES.map(og => `<a class="og-card og-card--${og.id}" data-game="${og.id}" href="${og.url}" target="_blank" rel="noopener" aria-label="${og.name}. ${og.tagline}. Opens in a new tab."><span><span class="og-card__name">${og.name}</span><span class="og-card__sub">${og.tagline}</span></span><span class="og-card__go" aria-hidden="true"><svg width="20" height="16" viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h15M11 2l6 6-6 6"/></svg></span></a>`).join('')}</div>
  </div></div>`;
}

const HELP = [
  { target: 'words', title: 'Start anywhere', text: 'Pick any of the three words and guess its letters. Right letters are free; wrong ones cost a guess.' },
  { target: 'words', title: 'Cascade', text: 'Every letter you guess, right or wrong, also drops into the matching spots in the other two words.' },
  { target: 'lock', title: 'Open the lock', text: 'Complete any one word to unlock the Big Link: the word that links all three. Whole words only.' },
  { target: 'words', title: 'Further clues', text: 'Not sure of the link yet? Complete further clues on the other two words. Every new letter now costs a guess.' },
  { target: 'counter', title: 'Target', text: `You have ${MAX_GUESSES} guesses, shared across everything. Find the Big Link before they run out.` }
];

// Positions the spotlight ring and the speech-bubble card on the real board.
function placeHelp() {
  const step = HELP[app.helpStep];
  const appRect = $('app').getBoundingClientRect();
  const rectOf = (sel) => document.querySelector(sel).getBoundingClientRect();
  const r = rectOf(`[data-help="${step.target}"]`);
  const ring = { left: r.left - appRect.left - 6, top: r.top - appRect.top - 6, w: r.right - r.left + 12, h: r.bottom - r.top + 12 };
  Object.assign($('helpRing').style, { left: ring.left + 'px', top: ring.top + 'px', width: ring.w + 'px', height: ring.h + 'px' });

  const card = $('helpCard');
  card.innerHTML = `<span class="caret"></span><small>HOW TO PLAY · ${app.helpStep + 1} / ${HELP.length}</small><h2>${step.title}</h2><p>${step.text}</p>
    <div class="help-actions"><button class="skip" data-action="close">SKIP</button><button class="next" data-action="help-next">${app.helpStep === HELP.length - 1 ? "Let's play" : 'Got it'}</button></div>`;
  // On wide screens the card keeps a readable width and sits under the highlighted part.
  const cardW = Math.min(appRect.width - 32, 420);
  const cardLeft = Math.min(appRect.width - cardW - 16, Math.max(16, ring.left + ring.w / 2 - cardW / 2));
  Object.assign(card.style, { width: cardW + 'px', left: cardLeft + 'px', right: 'auto' });
  const cardH = card.offsetHeight, H = appRect.height;
  const below = ring.top + ring.h + 16 + cardH < H - 8;
  card.style.top = (below ? ring.top + ring.h + 16 : Math.max(8, ring.top - cardH - 16)) + 'px';
  const caret = card.querySelector('.caret');
  caret.className = `caret ${below ? 'top' : 'bottom'}`;
  caret.style.left = Math.min(card.offsetWidth - 24, Math.max(24, ring.left + ring.w / 2 - cardLeft)) + 'px';
}

// Shrinks the board to fit short screens so nothing ever scrolls.
function fitBoard() {
  const stage = $('stage'), board = $('board');
  board.style.transform = 'none';
  // Phones only ever shrink the board; the wide view also lets it grow, up to 1.7x.
  const cs = getComputedStyle(stage);
  const room = (stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / board.offsetHeight;
  const s = Math.min(isWide() ? 1.7 : 1, (stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / board.offsetWidth, room);
  board.style.transform = s !== 1 ? `scale(${s})` : 'none';
  // A transform doesn't change layout size, so reserve the scaled height for centring.
  board.style.marginBottom = s > 1 ? `${board.offsetHeight * (s - 1)}px` : '0';
}

/* ---------------- Events ---------------- */

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const a = el.dataset.action;
  if (a === 'scrim' && e.target !== el) return; // clicks inside the card
  switch (a) {
    case 'key': onLetter(el.dataset.key); break;
    case 'enter': onEnter(); break;
    case 'back': onBackspace(); break;
    case 'focus': onFocus(el.dataset.target); break;
    case 'open-country': openModal('country'); break;
    case 'open-help': openModal('help'); break;
    case 'open-summary': openModal('summary'); break;
    case 'scrim': case 'close': closeModal(); break;
    case 'toggle-countries': app.countryOpen = !app.countryOpen; render(); break;
    case 'pick-country': app.countryPick = el.dataset.code; render(); break;
    case 'confirm-country': {
      app.country = app.countryPick || app.country; Storage.setCountry(app.country); app.modal = null;
      const wasFirst = app.firstVisit; app.firstVisit = false;
      if (wasFirst && app.game.status === 'playing' && !Storage.hasSeenHelp()) openModal('help'); else render();
      break;
    }
    case 'help-next': if (app.helpStep >= HELP.length - 1) closeModal(); else { app.helpStep++; placeHelp(); } break;
    case 'tab': app.lbTab = el.dataset.tab; app.lbRows = await LeaderboardService.get(app.lbTab, app.no); render(); break;
    case 'share': {
      const text = shareText({ no: app.no, country: app.country, guesses: app.game.guesses, won: app.game.status === 'won', streak: app.stats.streak });
      const how = await shareResult(text);
      const btn = $('shareBtn');
      if (btn && how !== 'failed') { btn.firstChild.textContent = how === 'copied' ? 'Copied to clipboard' : 'Shared'; setTimeout(() => { if ($('shareBtn')) $('shareBtn').firstChild.textContent = 'Share Result'; }, 1800); }
      break;
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (app.modal) { if (e.key === 'Escape' && !app.firstVisit) closeModal(); return; }
  if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); onLetter(e.key.toUpperCase()); }
  else if (e.key === 'Enter') { e.preventDefault(); onEnter(); }
  else if (e.key === 'Backspace') { e.preventDefault(); onBackspace(); }
});

window.addEventListener('resize', () => { fitBoard(); if (app.modal === 'help') placeHelp(); });

// Tick the countdown; roll over to the new puzzle at midnight.
setInterval(() => {
  const el = $('countdown');
  const ms = msUntilNextPuzzle();
  if (el) el.textContent = `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}`;
  if (app.puzzles.length && !app.starting && puzzleNumberFor(new Date()) + dayOffset !== app.no) start();
}, 1000);

/* ---------------- Start ---------------- */

async function start() {
  app.starting = true;
  app.no = puzzleNumberFor(new Date()) + dayOffset;
  app.preview = dayOffset !== 0; // previews don't touch your saved stats
  // Today's puzzle from days/ (copied in each night from the private bank); the sample list if it's missing.
  app.p = (await loadDay(app.no)) || puzzleFor(app.puzzles, app.no);
  app.starting = false;
  const saved = !app.preview && Storage.getToday(app.no);
  app.game = saved ? catchUp(saved, app.p) : newRound(app.p);
  app.modal = null; app.rank = null;
  render();
  app.firstVisit = !Storage.hasCountry();
  if (app.firstVisit) openModal('country');   // pick a country before anything else
  else if (app.game.status !== 'playing') openModal('summary');
  else if (!Storage.hasSeenHelp()) openModal('help');
}

(async function boot() {
  try {
    app.puzzles = await loadPuzzles();
    await start();
    $('app').setAttribute('aria-busy', 'false');
    if (document.fonts) document.fonts.ready.then(fitBoard);
  } catch (err) {
    $('board').innerHTML = `<p class="loading">Couldn't load today's puzzle. ${location.protocol === 'file:' ? 'Open this through a local web server (see README).' : 'Please refresh.'}</p>`;
    console.error(err);
  }
})();
