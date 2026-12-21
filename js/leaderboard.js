// Country vs. Country leaderboard.
// There's no backend yet, so get() returns no rows and the summary card hides the league.
// To go live, replace get() and submit() with calls to a real backend (e.g. Supabase).
// The league appears by itself once get() returns rows for at least MIN_COUNTRIES countries.

export const TABS = ['TODAY', 'MONTH', 'ALL-TIME'];

// The league only means something once more than one country is playing.
export const MIN_COUNTRIES = 2;

export const LeaderboardService = {
  // Returns rows sorted best first: [{ code, avg, players, rank }]
  async get(tab) {
    return [];
  },

  // Called once when a player finishes today's puzzle.
  async submit({ puzzleNo, country, guesses, won }) {
    // No backend yet: nothing to send. Kept so the game code won't change when one is added.
    return { ok: true, puzzleNo, country, guesses, won };
  }
};
