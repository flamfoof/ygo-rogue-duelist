// The rotation rules of Rotating 1v1 Draft for three and four players (android/web/src/draft/rotating-rules.js).
import { describe, expect, it } from "vitest";
import {
  isTeamRoom,
  teamOf,
} from "../../android/web/src/collector/collector-rules.js";
import {
  DRAW,
  createRotation,
  currentPair,
  firstSide,
  followingPair,
  nextCycle,
  pairsOf,
  recordDuel,
  watchingSeats,
} from "../../android/web/src/draft/rotating-rules.js";

const FOUR_PAIRS = [
  [0, 1],
  [2, 3],
  [0, 2],
  [1, 3],
  [0, 3],
  [1, 2],
];
// Plays a duel for each entry of `sides` (the winner's place in the pair, or DRAW).
const play = (state, sides) => sides.reduce(recordDuel, state);
const firstSeats = (players) => {
  let state = createRotation(players);
  return pairsOf(state).map(() => {
    const seat = currentPair(state)[firstSide(state)];
    state = recordDuel(state, DRAW);
    return seat;
  });
};

describe("a rotation of four", () => {
  it("duels all six pairings in order while the two others watch", () => {
    let state = createRotation(4);
    for (const pair of FOUR_PAIRS) {
      expect(currentPair(state)).toEqual(pair);
      expect(watchingSeats(state)).toEqual(
        [0, 1, 2, 3].filter((seat) => !pair.includes(seat)),
      );
      state = recordDuel(state, DRAW);
    }
    expect(state.over).toBe(true);
    expect(state.winner).toBeNull();
    expect(state.wins).toEqual([0, 0, 0, 0]);
    expect(followingPair(state)).toEqual([0, 1]);
  });

  it("spreads the first turns: nobody never, nobody more than twice", () => {
    const counts = [0, 0, 0, 0];
    for (const seat of firstSeats(4)) counts[seat]++;
    expect(counts.toSorted()).toEqual([1, 1, 2, 2]);
  });

  it("ends the cycle once somebody has won all three", () => {
    // A beats B, C, then A beats C, a draw, A beats D.
    const state = play(createRotation(4), [0, 0, 0, DRAW, 0]);
    expect(state).toMatchObject({
      over: true,
      winner: 0,
      duel: 4,
      wins: [3, 0, 1, 0],
      matchesWon: [1, 0, 0, 0],
    });
    expect(nextCycle(state)).toMatchObject({
      cycle: 2,
      duel: 0,
      wins: [0, 0, 0, 0],
      winner: null,
      matchesWon: [1, 0, 0, 0],
    });
  });

  it("does not take the match with two wins", () => {
    const state = play(createRotation(4), [0, 0, 0]);
    expect(state).toMatchObject({ over: false, winner: null, duel: 3 });
  });
});

describe("a rotation of three", () => {
  it("is as before: three pairings, everyone first once, two wins take it", () => {
    expect(pairsOf(createRotation())).toEqual([
      [0, 1],
      [1, 2],
      [0, 2],
    ]);
    expect(firstSeats(3)).toEqual([0, 1, 2]);
    expect(play(createRotation(), [0, DRAW, 0])).toMatchObject({
      over: true,
      winner: 0,
    });
  });
});

describe("rooms of four", () => {
  it("have teams only in 2v2", () => {
    expect(isTeamRoom({ size: 4 })).toBe(true);
    for (const room of [
      { size: 4, rotating: createRotation(4) },
      { size: 4, onslaught: {} },
    ]) {
      expect(isTeamRoom(room)).toBe(false);
      expect([0, 1, 2, 3].map((seat) => teamOf(room, seat))).toEqual([
        0, 1, 2, 3,
      ]);
    }
  });
});
