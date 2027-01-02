// Draft Onslaught's duel screen shows the relics of the two players on the board, also to the one sitting out.
import { expect, it } from "vitest";
import { showSideRelics } from "../../android/web/src/onslaught/onslaught-side-relics.js";

// By room seat; the dice put room seat 2 first.
const room = {
  relics: [["sword"], ["shield"], ["crown", "ring"]],
  onslaught: { order: [2, 0, 1] },
};

const shown = (table, of = room) => {
  const run = {};
  showSideRelics(run, table, of);
  return [run.artifacts, run.opponent_relics, run.relic_seat];
};

it("follows the players on the board", () => {
  expect(shown({ sides: [0, 1], near: 0 })).toEqual([
    ["crown", "ring"],
    ["sword"],
    0,
  ]);
  expect(shown({ sides: [0, 1], near: 1 })).toEqual([
    ["sword"],
    ["crown", "ring"],
    1,
  ]);
  expect(shown({ sides: [2, 1], near: 0 })).toEqual([["shield"], ["sword"], 2]);
});

it("is empty in rooms without relics", () => {
  const plain = { onslaught: room.onslaught, relics: null };
  expect(shown({ sides: [0, 1], near: 0 }, plain)).toEqual([[], [], 0]);
});
