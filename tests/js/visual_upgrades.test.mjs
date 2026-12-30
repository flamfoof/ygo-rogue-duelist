// The visual upgrades of 2026-12-29: every listed Summon cut-out has its file and a cut-in to show it, itch.io's bundles
// serve those files with the right type, and the engine marks a Ritual Summon for its effect.
import fs from "node:fs";
import { describe, expect, it } from "vitest";

globalThis.document ??= {
  documentElement: { classList: { contains: () => false }, style: {} },
  addEventListener() {},
};
globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {} };

const read = (path) =>
  fs.readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const { legendarySummons } =
  await import("../../android/web/src/duel/legendary-summon.js");
const { showsAsCard } =
  await import("../../android/web/src/duel/chain-card.js");
const { MobileDuel } = await import("../../android/web/src/engine/duel.js");

const TYPE = {
  ritualMonster: 0x81,
  ritualSpell: 0x82,
  spell: 2,
  trap: 4,
  monster: 0x21,
};

describe("Summon cut-outs", () => {
  const listed = [
    ...read("android/web/src/duel/cut-in-art.js")
      .split("new Set([")[1]
      .split("])")[0]
      .matchAll(/\d+/g),
  ].map(([code]) => code);
  const files = fs
    .readdirSync(new URL("../../assets/img/cutins/monsters", import.meta.url))
    .map((file) => file.replace(".webp", ""));

  it("lists exactly the pictures that exist", () => {
    expect([...listed].sort()).toEqual([...files].sort());
  });
  it("gives each of them a cut-in", () => {
    expect(listed.filter((code) => !legendarySummons[code])).toEqual([]);
  });
  it("is served from the itch.io bundles as WebP", () => {
    expect(read("tools/web_artwork_bundles.py")).toContain("assets/cutins");
    expect(read("tools/pwa/bundle-sw.js")).toContain('"image/webp"');
  });
});

describe("duel effects", () => {
  it("shows Spells and Traps as a card, monsters as the panel", () => {
    expect(showsAsCard(TYPE.spell)).toBe(true);
    expect(showsAsCard(TYPE.trap)).toBe(true);
    expect(showsAsCard(TYPE.monster)).toBe(false);
  });
  it("marks a Ritual Summon only while a Ritual Spell resolves", () => {
    const duel = {
      data: {
        1: { type: TYPE.ritualMonster },
        2: { type: TYPE.ritualSpell },
        3: { type: TYPE.spell },
      },
      resolvingChain: 2,
    };
    const isRitual = MobileDuel.prototype.isRitualSummon;
    expect(isRitual.call(duel, 1)).toBe(true);
    expect(isRitual.call({ ...duel, resolvingChain: 3 }, 1)).toBe(false);
    expect(isRitual.call({ ...duel, resolvingChain: 0 }, 1)).toBe(false);
    expect(isRitual.call(duel, 3)).toBe(false);
  });
});
