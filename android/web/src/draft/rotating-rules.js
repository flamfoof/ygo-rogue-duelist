// Rotating 1v1v1 Draft (docs/online-ideas/other-modes.md on the online-ideas branch): who duels whom, and when a cycle
// and the match are won. Shared by the rooms Worker (rotating-room.mjs, which owns the state) and the client.
// room.rotating = { cycle, duel, wins, over, winner, matchesWon }: `duel` is an index into PAIRS, `wins` counts each
// seat's duels won in this cycle, `over` says the cycle has ended. Cycle N comes after N - 1 Draft Screens, so cycles
// keep counting when the players play on after a won match.

// The duels of a cycle, as room seats.
export const PAIRS = [
  [0, 1],
  [1, 2],
  [0, 2],
];
// The seat with the first turn in each of those duels: everyone goes first once a cycle.
const FIRST_SEATS = [0, 1, 2];
// Each player has two duels in a cycle; winning both wins the match.
export const DUELS_TO_WIN = 2;
export const DRAW = 2;

const newCycle = (cycle, matchesWon) => ({
  cycle,
  duel: 0,
  wins: [0, 0, 0],
  over: false,
  winner: null,
  matchesWon,
});
export const createRotation = () => newCycle(1, [0, 0, 0]);
export const nextCycle = ({ cycle, matchesWon }) =>
  newCycle(cycle + 1, matchesWon);

// The two seats of the current duel.
export const currentPair = ({ duel }) => PAIRS[duel];
// The two seats of the duel after it: the next cycle's first after the third.
export const followingPair = ({ duel }) => PAIRS[(duel + 1) % PAIRS.length];
export const watchingSeat = ({ duel }) =>
  [0, 1, 2].find((seat) => !PAIRS[duel].includes(seat));
// Which player of the pair has the first turn: 0 or 1, as room.first in a two-player room.
export const firstSide = ({ duel }) => PAIRS[duel].indexOf(FIRST_SEATS[duel]);

// Adds a finished duel. `side` is the winner's place in the pair, or DRAW, which is a win for nobody.
export function recordDuel(state, side) {
  const wins = [...state.wins];
  if (side !== DRAW) wins[PAIRS[state.duel][side]]++;
  const champion = wins.indexOf(DUELS_TO_WIN),
    winner = champion < 0 ? null : champion,
    over = winner !== null || state.duel === PAIRS.length - 1;
  return {
    ...state,
    wins,
    winner,
    over,
    duel: over ? state.duel : state.duel + 1,
    matchesWon: state.matchesWon.map(
      (won, seat) => won + (seat === winner ? 1 : 0),
    ),
  };
}
