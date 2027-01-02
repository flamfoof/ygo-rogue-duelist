// "Hex a rival": who may hex, when, once per match, not after game 2, and for one game only.
import { describe, expect, it } from "vitest";
import {
  HEX_CURSES,
  afterGame,
  chooseHex,
  createHex,
  startGame,
} from "../../android/web/src/onslaught/onslaught-hex.js";

const PLAYERS = 3;
const [A, B, C] = [0, 1, 2];
const OFFER = ["frailty", "tax", "junk"];
const draw = () => [...OFFER];
const places = (...groups) => ({ places: groups });
const choosers = (hex) => Object.keys(hex.offers).map(Number);
const normal = places([A], [B], [C]);

describe("who may hex", () => {
  it("is the player who finished last, with 3 curses to choose from", () => {
    const hex = afterGame(createHex(), normal, draw);
    expect(choosers(hex)).toEqual([C]);
    expect(hex.offers[C]).toEqual(OFFER);
  });

  it("is both losers after an instant win", () => {
    const hex = afterGame(createHex(), places([B], [A, C]), draw);
    expect(choosers(hex)).toEqual([A, C]);
  });

  it("is nobody for a forfeit, a decided match or the reward game", () => {
    const forfeited = { places: [[A], [B], [C]], forfeit: C };
    expect(choosers(afterGame(createHex(), forfeited, draw))).toEqual([]);
    const decided = { ...normal, decided: true };
    expect(choosers(afterGame(createHex(), decided, draw))).toEqual([]);
    const first = afterGame(createHex(), normal, draw);
    const second = afterGame(first, { ...normal, midpoint: true }, draw);
    expect(choosers(second)).toEqual([]);
    expect(choosers(afterGame(second, normal, draw))).toEqual([C]);
  });

  it("offers 3 different curses, never Relic Seal", () => {
    expect(HEX_CURSES.map((curse) => curse.id)).not.toContain("relic_seal");
    expect(choosers(afterGame(createHex(), normal))).toEqual([C]);
    const offered = afterGame(createHex(), normal).offers[C];
    expect(new Set(offered).size).toBe(3);
  });
});

describe("casting a hex", () => {
  const offered = () => afterGame(createHex(), normal, draw);

  it("takes one offered curse and one rival", () => {
    const hex = chooseHex(offered(), C, { target: A, curse: "tax" }, PLAYERS);
    expect(hex.chosen).toEqual([{ by: C, target: A, curse: "tax" }]);
    expect(choosers(hex)).toEqual([]);
  });

  it("refuses oneself, a curse not offered and a player without an offer", () => {
    for (const [seat, choice] of [
      [C, { target: C, curse: "tax" }],
      [C, { target: A, curse: "exposed" }],
      [C, { target: 5, curse: "tax" }],
      [A, { target: B, curse: "tax" }],
    ])
      expect(() => chooseHex(offered(), seat, choice, PLAYERS)).toThrow();
  });

  it("can be skipped, which keeps it for later", () => {
    let hex = chooseHex(offered(), C, { curse: null }, PLAYERS);
    expect([hex.chosen, hex.used]).toEqual([[], []]);
    hex = afterGame(afterGame(hex, normal, draw), normal, draw);
    expect(choosers(hex)).toEqual([C]);
  });

  it("works once per match", () => {
    let hex = chooseHex(offered(), C, { target: A, curse: "tax" }, PLAYERS);
    hex = afterGame(startGame(hex), normal, draw);
    hex = afterGame(startGame(hex), normal, draw);
    expect(choosers(hex)).toEqual([]);
  });

  it("lasts one game", () => {
    let hex = chooseHex(offered(), C, { target: A, curse: "tax" }, PLAYERS);
    expect(hex.active).toEqual([]);
    hex = startGame(hex);
    expect(hex.active).toEqual([{ by: C, target: A, curse: "tax" }]);
    hex = afterGame(hex, places([B], [C], [A]), draw);
    expect(hex.active).toEqual([]);
    expect(startGame(hex).active).toEqual([]);
  });

  it("lapses when the next game starts without a choice", () => {
    expect(choosers(startGame(offered()))).toEqual([]);
  });
});
