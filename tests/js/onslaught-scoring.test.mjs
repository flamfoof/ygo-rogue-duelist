// Draft Onslaught match scoring (android/web/src/onslaught/onslaught-scoring.js): 3, 2 and 1 points to 9.
import { describe, expect, it } from "vitest";
import {
  createMatch,
  gamePoints,
  playOn,
  recordGame,
  withForfeit,
} from "../../android/web/src/onslaught/onslaught-scoring.js";

const finish = (places, reason = "last-standing") => ({ reason, places });

describe("points for one game", () => {
  it.each([
    ["a finishing order", [[2], [0], [1]], [2, 1, 3]],
    ["two out at once", [[2], [0, 1]], [1, 1, 3]],
    ["the last two out at once", [[1, 2], [0]], [1, 2, 2]],
    ["an instant win", [[1], [0, 2]], [1, 3, 1]],
  ])("%s", (_, places, points) => {
    expect(gamePoints(finish(places))).toEqual(points);
  });
});

describe("a forfeited game", () => {
  const points = (places, reason = "last-standing") =>
    gamePoints(withForfeit({ places, reason }, 2));

  it("gives the absent seat nothing and the others 3 and 2", () => {
    expect(points([[0], [1], [2]])).toEqual([3, 2, 0]);
  });

  it("keeps the loser of an instant win second", () => {
    expect(points([[1], [0, 2]], "instant-win")).toEqual([2, 3, 0]);
  });

  it("shares second place between the two who tied at the turn limit", () => {
    expect(points([[0, 1], [2]], "turn-limit")).toEqual([2, 2, 0]);
  });
});

describe("match", () => {
  const record = (match, ...games) =>
    games.reduce((next, places) => recordGame(next, finish(places)), match);

  it("is won by the first player to reach 9", () => {
    let match = record(createMatch(3), [[0], [1], [2]], [[0], [1], [2]]);
    expect([match.points, match.winners]).toEqual([[6, 4, 2], []]);
    match = record(match, [[0], [1], [2]]);
    expect([match.points, match.winners]).toEqual([[9, 6, 3], [0]]);
  });

  it("is shared by everyone with the top score of 9 or more", () => {
    const match = record(
      createMatch(3),
      [[0], [1], [2]],
      [[1], [0], [2]],
      [[0], [1], [2]],
      [[1], [0], [2]],
    );
    expect([match.points, match.winners]).toEqual([
      [10, 10, 4],
      [0, 1],
    ]);
    expect(() => record(match, [[0], [1], [2]])).toThrow();
  });

  it("can end in a three-way tie after an instant win", () => {
    const match = record(
      createMatch(3),
      [[1], [0], [2]],
      [[1], [0], [2]],
      [[0], [1, 2]],
      [[2], [0, 1]],
      [[2], [0, 1]],
    );
    expect([match.points, match.winners]).toEqual([
      [9, 9, 9],
      [0, 1, 2],
    ]);
  });

  it("starts again from 0 when playing on, and remembers the match winner", () => {
    const won = record(
      createMatch(3),
      [[0], [1], [2]],
      [[0], [1], [2]],
      [[0], [1], [2]],
    );
    const next = playOn(won);
    expect([next.points, next.winners, next.matchesWon]).toEqual([
      [0, 0, 0],
      [],
      [1, 0, 0],
    ]);
  });
});

// The document's figures for equally strong players, from every possible run of finishing orders.
describe("match length and ties", () => {
  const ORDERS = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ].map((order) => order.map((seat) => [seat]));
  const lengths = {};
  let shared = 0;
  let tiedAfterTwo = 0;
  (function play(match, games, chance) {
    if (games === 2) {
      const lowest = Math.min(...match.points);
      if (match.points.filter((p) => p === lowest).length > 1)
        tiedAfterTwo += chance;
    }
    if (match.winners.length) {
      lengths[games] = (lengths[games] ?? 0) + chance;
      if (match.winners.length > 1) shared += chance;
      return;
    }
    for (const places of ORDERS)
      play(recordGame(match, finish(places)), games + 1, chance / 6);
  })(createMatch(3), 0, 1);

  it("takes 3 to 5 games, about 82% of them 4", () => {
    expect(Object.keys(lengths)).toEqual(["3", "4", "5"]);
    expect(lengths[4]).toBeCloseTo(0.82, 2);
  });
  it("is shared about 1 time in 8", () => {
    expect(shared).toBeGreaterThan(0.1);
    expect(shared).toBeLessThan(0.15);
  });
  it("has a tie for last after two games about 1 time in 3", () => {
    expect(tiedAfterTwo).toBeGreaterThan(0.28);
    expect(tiedAfterTwo).toBeLessThan(0.39);
  });
});
