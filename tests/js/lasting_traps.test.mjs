// The turns left on Crush Card Virus and Deck Devastation Virus (Discord 2026-12-30).
import { expect, it } from "vitest";
import {
  lastingTrapChips,
  trapResolved,
  turnEnded,
} from "../../android/web/src/duel/lasting-traps.js";

const CRUSH_CARD = 57728570;
const POT_OF_GREED = 55144522;

it("counts three of the opponent's turns", () => {
  let list = trapResolved([], { code: CRUSH_CARD, player: 0 });
  const seen = [];
  for (const ended of [0, 1, 0, 1, 0, 1]) {
    list = turnEnded(list, ended);
    seen.push(list[0]?.left ?? 0);
  }
  expect(seen).toEqual([3, 2, 2, 1, 1, 0]);
});

it("counts the opponent's current turn when activated in it", () => {
  const list = trapResolved([], { code: CRUSH_CARD, player: 1 });
  expect(turnEnded(list, 0)[0].left).toBe(2);
});

it("leaves other cards alone and says whose Trap it is", () => {
  expect(trapResolved([], { code: POT_OF_GREED, player: 0 })).toEqual([]);
  const html = lastingTrapChips([{ code: CRUSH_CARD, player: 1, left: 2 }], {
    image: (code) => `cards/${code}.jpg`,
    name: () => "Crush Card Virus",
    esc: String,
  });
  expect(html).toContain("Crush Card Virus (opponent): 2 turns left");
  expect(html).toContain("enemy");
});
