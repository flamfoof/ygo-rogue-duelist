// MP2 and EP stand out once no monster can attack any more in your own Battle Phase (flags of 2027-01-01).
import { expect, it } from "vitest";
import { attacksSpent } from "../../android/web/src/duel/phase-hint.js";

const M = { SELECT_BATTLECMD: 10, SELECT_IDLECMD: 11 };
const battle = (attacks, player = 0) => ({
  type: M.SELECT_BATTLECMD,
  player,
  attacks,
});

it.each([
  ["no attack left", battle([]), true],
  ["an attack left", battle([{ code: 1 }]), false],
  ["the opponent's Battle Phase", battle([], 1), false],
  ["a Main Phase", { type: M.SELECT_IDLECMD, player: 0 }, false],
  ["nothing asked", null, false],
])("phase buttons stand out: %s", (_, pending, expected) => {
  expect(attacksSpent(pending, M)).toBe(expected);
});
