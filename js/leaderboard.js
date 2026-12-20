// Country vs. Country leaderboard.
// MOCK DATA for now. To go live, replace get() and submit() with calls to a real backend
// (e.g. Supabase). The rest of the game only uses these two functions.

const MOCK = {
  'TODAY':    [['JP', 4.6, 1204], ['UK', 4.8, 3912], ['CA', 5.0, 1377], ['AU', 5.1, 986], ['IN', 5.3, 2640], ['USA', 5.4, 4801]],
  'MONTH':    [['UK', 4.9, 88410], ['JP', 5.0, 31220], ['IN', 5.1, 70915], ['CA', 5.2, 36004], ['USA', 5.3, 129880], ['AU', 5.3, 25661]],
  'ALL-TIME': [['JP', 5.0, 212300], ['UK', 5.0, 498120], ['CA', 5.1, 190440], ['USA', 5.2, 801950], ['AU', 5.3, 140870], ['IN', 5.3, 412660]]
};

export const TABS = ['TODAY', 'MONTH', 'ALL-TIME'];

export const LeaderboardService = {
  // Returns rows sorted best first: [{ code, avg, players, rank }]
  async get(tab) {
    return (MOCK[tab] || []).map(([code, avg, players], i) => ({ code, avg, players, rank: i + 1 }));
  },

  // Called once when a player finishes today's puzzle.
  async submit({ puzzleNo, country, guesses, won }) {
    // No backend yet: nothing to send. Kept so the game code won't change when one is added.
    return { ok: true, puzzleNo, country, guesses, won };
  }
};
