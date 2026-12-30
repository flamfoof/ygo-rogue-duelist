// Discord and itch.io reports of Dec 29 about the screens: the controller's start in the Battle Phase, and Set It Up's cards.
import { describe, expect, it, vi } from "vitest";
import { battlePhaseStart } from "../../android/web/src/platform/pad-battle.js";

globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.document ??= {
  addEventListener() {},
  querySelector: () => null,
  documentElement: { classList: { toggle() {} } },
};
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
vi.mock("../../android/web/src/packs/experience-ui.js", () => ({
  safe: String,
}));
const { pendingCardChoice } =
  await import("../../android/web/src/relics/choice-relics-ui.js");

const M = { SELECT_BATTLECMD: 10, SELECT_IDLECMD: 11 };

describe("controller in the Battle Phase", () => {
  const app = { querySelector: (selector) => selector };
  const duel = (pending, turn = 3) => ({ presentationDuel: 1, turn, pending });
  const attack = (...sequences) => ({
    type: M.SELECT_BATTLECMD,
    player: 0,
    attacks: sequences.map((sequence) => ({ sequence })),
  });
  it("starts once on the leftmost monster that can attack", () => {
    const engine = duel(attack(3, 1, 4));
    expect(battlePhaseStart(app, engine, M)).toBe('.mat [data-zone="0,4,1"]');
    expect(battlePhaseStart(app, engine, M)).toBe(null); // the player moves on freely
    engine.turn = 5;
    expect(battlePhaseStart(app, engine, M)).toBe('.mat [data-zone="0,4,1"]');
  });
  it("leaves the opponent's phase, the Main Phase and a phase without attackers alone", () => {
    const theirs = { ...attack(0), player: 1 };
    const main = { type: M.SELECT_IDLECMD, player: 0 };
    for (const pending of [theirs, main, attack(), null])
      expect(battlePhaseStart(app, duel(pending), M)).toBe(null);
  });
});

describe("Set It Up", () => {
  const FUSION = 0x41,
    RITUAL = 0x81,
    EFFECT = 0x21;
  const types = { 1: FUSION, 2: RITUAL, 3: EFFECT };
  const cardOf = (id) => ({ id, data: { type: types[id] }, type: "" });
  const offered = (artifacts) =>
    pendingCardChoice(
      {
        artifacts: ["cursed_set_it_up", ...artifacts],
        pool: [1, 2, 3],
        selected: [0, 1, 2],
      },
      cardOf,
    );
  it("offers no Fusion Monster, and no Ritual Monster beside Thousand-Hand Rite", () => {
    expect(offered([]).cards).toEqual([2, 3]);
    expect(offered(["thousand_hand_rite"]).cards).toEqual([3]);
  });
});
