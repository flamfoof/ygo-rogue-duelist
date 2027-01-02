// What a greyed Activate names as the reason, and what blinks purple for it.
import fs from "node:fs";
import { expect, test } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
} from "../../android/web/vendor/package/dist/index.js";
import {
  ACTIVATION_REASONS,
  activationCause,
} from "../../android/web/src/duel/activation-reasons.js";

const DOUBLE_SUMMON = 43422537;
const TYPE_SPELL = 0x2;
const TYPE_TRAP = 0x4;
const MAIN_PHASE = 0x4;
const BATTLE_PHASE = 0x8;
const content = JSON.parse(
  fs
    .readFileSync(
      new URL("../../android/web/public/content.json", import.meta.url),
      "utf8",
    )
    .replace(/^\uFEFF/, ""),
);
const onField = (name, player = 1) => ({
  player,
  loc: L.MZONE,
  seq: 2,
  name,
  desc: content.cards.find((card) => card.name === name).desc,
});

const cause = (more = {}) =>
  activationCause({
    code: 1,
    type: TYPE_SPELL,
    loc: L.HAND,
    seq: 0,
    turnPlayer: 0,
    phase: MAIN_PHASE,
    spells: [],
    lp: 50,
    pending: { player: 0, type: M.SELECT_IDLECMD, activates: [] },
    relicName: (key) => content.artifacts[key]?.[0],
    M,
    L,
    ...more,
  });
const mine = (...relics) => ({ modifiers: { activeRelics: [relics, []] } });
const setTrap = { type: TYPE_TRAP, loc: L.SZONE, faceDown: true };

test("Double Summon names the relic that already gives extra Normal Summons", () => {
  const bloodletting = mine("cursed_bloodletting");
  for (const place of [{}, { loc: L.SZONE, faceDown: true }]) {
    const found = cause({ code: DOUBLE_SUMMON, ...bloodletting, ...place });
    expect(found.reason).toBe(
      ACTIVATION_REASONS.extraSummons.replace("{0}", "Bloodletting"),
    );
    expect(found.relics).toEqual(["cursed_bloodletting"]);
  }
  expect(cause(bloodletting).relics).toEqual([]);
  const theirs = { modifiers: { activeRelics: [[], ["cursed_bloodletting"]] } };
  expect(cause({ code: DOUBLE_SUMMON, ...theirs }).relics).toEqual([]);
});

test("a relic's LP cost that cannot be paid names that relic", () => {
  expect(cause(mine("cursed_trapbound_idol", "sword")).relics).toEqual([
    "cursed_trapbound_idol",
  ]);
  expect(cause({ lp: 8000, ...mine("cursed_trapbound_idol") }).relics).toEqual(
    [],
  );
});

test("face-up cards that lock Spells or Traps are named", () => {
  const stopped = (name, more = {}, player = 1) =>
    cause({ fieldCards: [onField(name, player)], ...more }).cards.length === 1;
  const inBattle = {
    ...setTrap,
    phase: BATTLE_PHASE,
    pending: { player: 0, type: M.SELECT_BATTLECMD, chains: [] },
  };
  expect(stopped("Spell Canceller")).toBe(true);
  expect(stopped("Spell Canceller", setTrap)).toBe(false);
  expect(stopped("Talisman of Spell Sealing")).toBe(true);
  expect(stopped("Anti-Spell Fragrance")).toBe(true);
  expect(stopped("Jinzo", setTrap)).toBe(true);
  expect(stopped("Jinzo")).toBe(false);
  expect(stopped("Mirage Dragon", inBattle)).toBe(true);
  expect(stopped("Mirage Dragon", inBattle, 0)).toBe(false);
  expect(stopped("Mirage Dragon", setTrap)).toBe(false);
  expect(stopped("Sonic Jammer")).toBe(false);
  expect(stopped("Obelisk the Tormentor")).toBe(false);
});

test("without a cause elsewhere the reason names nothing", () => {
  expect(cause()).toEqual({
    reason: ACTIVATION_REASONS.generic,
    relics: [],
    curses: [],
    cards: [],
  });
});
