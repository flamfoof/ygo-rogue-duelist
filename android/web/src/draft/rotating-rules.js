// Rotating 1v1 Draft for three or four players (docs/online-ideas/other-modes.md on the online-ideas branch): who
// duels whom, and when a cycle and the match are won. Shared by the rooms Worker (rotating-room.mjs, which owns the
// state) and the client.
// room.rotating = { cycle, duel, wins, over, winner, matchesWon }: `wins` counts each seat's duels won in this cycle
// (one entry per seat, so its length says how many play), `duel` is an index into pairsOf(state), `over` says the cycle
// has ended. Cycle N comes after N - 1 Draft Screens, so cycles keep counting when the players play on after a won
// match.

// Draft protocol a client needs to host or join a four-player room (three players: rotating-room.mjs).
export const ROTATING_FOUR_PROTOCOL = 12;

// The duels of a cycle (every pairing of the room's seats once), and the seat with the first turn in each. With three
// everyone goes first once a cycle; with four, six duels give two players two first turns and two players one.
const CYCLES = {
  3: {
    pairs: [
      [0, 1],
      [1, 2],
      [0, 2],
    ],
    firsts: [0, 1, 2],
  },
  4: {
    pairs: [
      [0, 1],
      [2, 3],
      [0, 2],
      [1, 3],
      [0, 3],
      [1, 2],
    ],
    firsts: [0, 2, 2, 1, 3, 1],
  },
};
export const DRAW = 2;

// Each player duels every other once in a cycle; winning all of those wins the match.
export const duelsToWin = (players) => players - 1;
export const pairsOf = ({ wins }) => CYCLES[wins.length].pairs;

const newCycle = (cycle, matchesWon) => ({
  cycle,
  duel: 0,
  wins: matchesWon.map(() => 0),
  over: false,
  winner: null,
  matchesWon,
});
export const createRotation = (players = 3) =>
  newCycle(1, Array(players).fill(0));
export const nextCycle = ({ cycle, matchesWon }) =>
  newCycle(cycle + 1, matchesWon);

// The two seats of the current duel.
export const currentPair = (state) => pairsOf(state)[state.duel];
// The two seats of the duel after it: the next cycle's first after the last.
export const followingPair = (state) =>
  pairsOf(state)[(state.duel + 1) % pairsOf(state).length];
export const watchingSeats = (state) =>
  [...state.wins.keys()].filter((seat) => !currentPair(state).includes(seat));
// Which player of the pair has the first turn: 0 or 1, as room.first in a two-player room.
export const firstSide = (state) =>
  currentPair(state).indexOf(CYCLES[state.wins.length].firsts[state.duel]);

// Adds a finished duel. `side` is the winner's place in the pair, or DRAW, which is a win for nobody.
export function recordDuel(state, side) {
  const wins = [...state.wins];
  if (side !== DRAW) wins[currentPair(state)[side]]++;
  const champion = wins.indexOf(duelsToWin(wins.length)),
    winner = champion < 0 ? null : champion,
    over = winner !== null || state.duel === pairsOf(state).length - 1;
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
