// The "In Effect" list (duel/effect-list.js): what it says during a chain, and what it never names.
import { describe, expect, it } from "vitest";
import {
  cueRows,
  effectRows,
  publicCardCode,
} from "../../android/web/src/duel/effect-list.js";
import { flipPerspective } from "../../android/web/src/engine/tag-duel.js";
import { L } from "../../android/web/src/engine/duel.js";

const FACE_UP = 1;
const FACE_DOWN = 8;
const link = (number, code, extra = {}) => ({
  link: number,
  code,
  player: (number + 1) % 2,
  targets: [],
  ...extra,
});
const engineWith = (activeChain, extra = {}) => ({
  activeChain,
  resolvingChain: 0,
  query: () => [],
  ...extra,
});

describe("effectRows", () => {
  it("lists a multi-link chain newest first, all waiting", () => {
    const rows = effectRows(engineWith([link(1, 11), link(2, 22)]));
    expect(rows.map((row) => [row.code, row.state])).toEqual([
      [22, "activated"],
      [11, "activated"],
    ]);
  });

  it("marks a negated link and the one resolving", () => {
    const chain = [
      link(1, 11),
      link(2, 22, { inactive: true, negated: true }),
      link(3, 33, { inactive: true }),
    ];
    const rows = effectRows(engineWith(chain, { resolvingChain: 11 }));
    expect(rows.map((row) => row.state)).toEqual([
      "resolved",
      "negated",
      "resolving",
    ]);
  });

  it("keeps the resolving card while its player is asked to choose", () => {
    const rows = effectRows(
      engineWith([link(1, 26202165)], { resolvingChain: 26202165 }),
    );
    expect(rows).toMatchObject([{ code: 26202165, state: "resolving" }]);
  });

  it("turns the activator round for the other seat of a room", () => {
    const rows = effectRows(engineWith([link(1, 11, { player: 0 })]));
    expect(flipPerspective({ effectRows: rows }).effectRows).toMatchObject([
      { code: 11, player: 1, targets: [] },
    ]);
  });

  it("is empty when no chain is open", () => {
    expect(effectRows(engineWith([]))).toEqual([]);
    expect(effectRows(engineWith(undefined))).toEqual([]);
  });

  it("names a target only when everyone can see it", () => {
    const zones = {
      [L.MZONE]: [
        { code: 7, position: FACE_UP },
        { code: 8, position: FACE_DOWN },
      ],
    };
    const engine = engineWith([], {
      query: (player, location) => zones[location] || [],
    });
    const at = (location, sequence) => ({ controller: 0, location, sequence });
    expect(publicCardCode(engine, at(L.MZONE, 0))).toBe(7);
    expect(publicCardCode(engine, at(L.MZONE, 1))).toBe(0);
    expect(publicCardCode(engine, at(L.HAND, 0))).toBe(0);
    expect(publicCardCode(engine, at(L.DECK, 0))).toBe(0);
  });

  it("does not name a monster that Blindfold hides", () => {
    const engine = engineWith([], {
      query: () => [{ code: 7, position: FACE_UP }],
      maskedMonsters: { isMasked: () => true },
    });
    const target = { controller: 1, location: L.MZONE, sequence: 0 };
    expect(publicCardCode(engine, target)).toBe(0);
  });
});

describe("cueRows", () => {
  const cue = (stage, number, code) => ({
    kind: "chain",
    stage,
    link: number,
    code,
    card: { controller: 1 },
  });

  it("follows the chain as the player watches it", () => {
    let rows = cueRows([], cue("activate", 1, 11));
    rows = cueRows(rows, cue("activate", 2, 22));
    rows = cueRows(rows, cue("negated", 2, 22));
    rows = cueRows(rows, cue("resolve", 1, 11));
    expect(rows.map((row) => [row.code, row.player, row.state])).toEqual([
      [22, 1, "negated"],
      [11, 1, "resolving"],
    ]);
  });

  it("starts over with the next chain", () => {
    const rows = cueRows(
      cueRows([], cue("activate", 1, 11)),
      cue("activate", 1, 33),
    );
    expect(rows.map((row) => row.code)).toEqual([33]);
  });
});
