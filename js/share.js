// The text a player shares at the end of a round.

import { MAX_GUESSES, countryBy } from './config.js';

export function shareText({ no, country, guesses, won, streak }) {
  const c = countryBy(country);
  const grid = '🟧'.repeat(Math.min(guesses, MAX_GUESSES)) + '⬜'.repeat(Math.max(0, MAX_GUESSES - guesses));
  const line = won ? `${guesses}/${MAX_GUESSES} guesses — Under Par!` : `✕ ${MAX_GUESSES}/${MAX_GUESSES} — out of guesses`;
  return `BIG LINK #${String(no).padStart(3, '0')} ${c.flag}\n${line}\n${grid}${won ? '🟨' : ''}\n🔥 Streak ${streak}\n${location.origin}${location.pathname}`;
}

// Phones: open the share sheet. Elsewhere: copy to the clipboard. Returns 'shared' | 'copied' | 'failed'.
export async function shareResult(text) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'failed'; }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch (e) { return 'failed'; }
}
