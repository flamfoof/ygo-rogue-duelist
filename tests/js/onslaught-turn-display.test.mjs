// What the turn display says must be what the turn order then does: the listed turns and "You're up in N turns".
import { describe, expect, it } from "vitest";
import {
  comingTurns,
  createGame,
  eliminate,
  endTurn,
  reverseOrder,
  turnsUntil,
} from "../../android/web/src/onslaught/onslaught-turns.js";

const [A, B, C] = [0, 1, 2];
const LP = [8000, 8000, 8000];
const at = (game, turn) => {
  while (game.turn < turn) game = endTurn(game, LP);
  return game;
};
// The fights the game really plays after `game`'s turn.
function played(game, count) {
  const fights = [];
  while (fights.length < count) {
    game = endTurn(game, LP);
    fights.push(game.fight);
  }
  return fights;
}
const sitter = (game) =>
  [A, B, C].find((seat) => game.alive[seat] && !game.fight.includes(seat));

describe("the turn schedule", () => {
  it("lists the turns after this one in Pairs", () => {
    expect(comingTurns(createGame({ order: "pairs" }), 6)).toEqual([
      [B, A],
      [C, B],
      [A, C],
      [C, A],
      [B, C],
      [A, B],
    ]);
  });

  it("lists the turns after this one in Circle", () => {
    expect(comingTurns(createGame({ order: "circle" }), 3)).toEqual([
      [B, C],
      [C, A],
      [A, B],
    ]);
  });

  it("matches the turns played, also with a reversal pending and two players left", () => {
    for (const order of ["pairs", "circle"])
      for (let turn = 1; turn <= 12; turn++) {
        const game = at(createGame({ order }), turn);
        const states = [game, eliminate(game, [A])];
        if (turn >= 3) states.push(reverseOrder(game));
        for (const state of states)
          expect(comingTurns(state, 6)).toEqual(played(state, 6));
      }
  });
});

describe("when the player sitting out is up", () => {
  it("counts to their own turn in Pairs", () => {
    const upAt = (turn) => {
      const game = at(createGame({ order: "pairs" }), turn);
      return [sitter(game), turnsUntil(game, sitter(game))];
    };
    expect([1, 2, 3, 4, 5, 6].map(upAt)).toEqual([
      [C, 2],
      [C, 1],
      [A, 1],
      [B, 2],
      [B, 1],
      [A, 1],
    ]);
  });

  it("is always 2 turns in Circle", () => {
    for (let turn = 1; turn <= 6; turn++) {
      const game = at(createGame({ order: "circle" }), turn);
      expect(turnsUntil(game, sitter(game))).toBe(2);
    }
  });

  it("follows a reversal", () => {
    // The document's example: used on turn 4 (A v C), turn 5 becomes B v A.
    const game = reverseOrder(at(createGame({ order: "pairs" }), 4));
    expect(turnsUntil(game, B)).toBe(1);
    expect(turnsUntil(game, C)).toBe(2);
  });

  it("alternates with two players left, and is 0 past the turn limit or when out", () => {
    const two = eliminate(createGame({ order: "pairs" }), [C]);
    expect([turnsUntil(two, B), turnsUntil(two, A)]).toEqual([1, 2]);
    expect(turnsUntil(two, C)).toBe(0);
    expect(turnsUntil(createGame({ turnLimit: 2 }), C)).toBe(0);
  });
});
