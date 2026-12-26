// The text a player shares at the end of a round: puzzle and score, the guess squares, and the link.

import { MAX_GUESSES, countryBy } from './config.js';

export function shareText({ no, country, guesses, won }) {
  const grid = '🟧'.repeat(Math.min(guesses, MAX_GUESSES)) + '⬜'.repeat(Math.max(0, MAX_GUESSES - guesses));
  return `BIG LINK #${String(no).padStart(3, '0')} ${countryBy(country).flag} ${won ? guesses : 'X'}/${MAX_GUESSES}\n${grid}\n${location.origin}${location.pathname}`;
}

// Phones: open the share sheet. Elsewhere: copy to the clipboard. Returns 'shared' | 'copied' | 'failed'.
export async function shareResult(text) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'failed'; }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch (e) { return 'failed'; }
}
