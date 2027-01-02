// What the Draft screen tells the rooms Worker about mods (draft-mods.js) and how differing mods are put into words
// (mod-differences.js).
import { describe, expect, it } from "vitest";
import { modDifferences } from "../../android/web/src/mods/mod-differences.js";

globalThis.localStorage ??= {
  getItem: () => null,
  setItem() {},
  removeItem() {},
};

const mod = (name, version, settings) => ({ name, version, settings });

describe("modDifferences", () => {
  it("names missing mods, versions and settings", () => {
    const text = modDifferences(
      [mod("A", "1", {}), mod("B", "1", {}), mod("C", "1", { GX: "on" })],
      [mod("B", "2", {}), mod("C", "1", { GX: "off" }), mod("D", "3", {})],
    );
    expect(text).toContain("A: turn it off");
    expect(text).toContain("B: you have v1, they have v2.");
    expect(text).toContain("C, GX: you have on, they have off.");
    expect(text).toContain("D v3: turn it on.");
  });
  it("still says what to do when nothing it knows of differs", () => {
    expect(modDifferences([mod("A", "1", {})], undefined)).toContain(
      "Use the same mods",
    );
  });
});

describe("modCatalog", () => {
  it("sends cards, packs and only the duelists mods add", async () => {
    const { modCatalog } =
      await import("../../android/web/src/draft/draft-mods.js");
    const content = {
      cards: [{ id: 5, name: "Card", type: "Spell Card", data: { type: 2 } }],
      packs: [{ id: "P", common: [5], rare: [], draft_only: true }],
      playable: [0, 1],
      characters: [
        { name: "Yugi", pack: "P" },
        {
          name: "New",
          mod_key: "new",
          pack: "P",
          starting_packs: ["P"],
          cards: ["Card", "Not a card"],
        },
      ],
    };
    const { cards, packs, characters } = modCatalog(content, []);
    expect(cards).toEqual([[5, "Card", 2, 0, "Spell Card"]]);
    expect(packs).toEqual([
      { id: "P", common: [5], rare: [], draftOnly: true },
    ]);
    expect(characters).toEqual([
      {
        id: 1,
        standard: { name: "New", pack: "P", packs: ["P"], cards: [5] },
      },
    ]);
  });
});
