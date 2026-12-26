// The text a player shares at the end of a round. No emojis. The invite picture comes from the link itself:
// messaging apps draw it from the og:image tag in index.html.

import { MAX_GUESSES } from './config.js';
import { dateForPuzzle } from './puzzles.js';

export function shareText({ no, guesses, won, streak }) {
  const date = new Date(dateForPuzzle(no) + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return [
    'BIG LINK',
    date,
    won ? `Solved in ${guesses}/${MAX_GUESSES} guesses` : `Out of guesses, ${MAX_GUESSES}/${MAX_GUESSES} used`,
    ...(streak > 0 ? [`Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`] : []),
    '',
    'Three words, one hidden link. Find it.',
    location.origin + location.pathname
  ].join('\n');
}

// Phones: open the share sheet. Elsewhere: copy to the clipboard. Returns 'shared' | 'copied' | 'failed'.
export async function shareResult(text) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'failed'; }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch (e) { return 'failed'; }
}
