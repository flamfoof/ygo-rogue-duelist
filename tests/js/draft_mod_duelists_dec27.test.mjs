// Mod duelists in Draft Duels: open like the game's own, now that the rooms Worker learns a mod's packs
// (draft-mods.js, multiplayer/cloudflare/draft-mods.mjs).
import { describe, expect, it } from "vitest";

globalThis.localStorage ??= {
  getItem: () => null,
  setItem() {},
  removeItem() {},
};
const select = "../../android/web/src/draft/draft-character-select.js";
const yugi = { name: "Yugi" };
const patchouli = { name: "Patchouli", mod_key: "patchouli" };

describe("mod duelists in Draft Duels", () => {
  it("can be chosen", async () => {
    const { draftBlocked, draftCharacterOpen } = await import(select);
    expect(draftBlocked(patchouli)).toBe(false);
    expect(draftBlocked(patchouli, 1)).toBe(false);
    expect(draftCharacterOpen(patchouli, true)).toBe(true);
    expect(draftBlocked(yugi)).toBe(false);
    expect(draftCharacterOpen(yugi, false)).toBe(true);
  });

  // Rogue Duelist Expanded adds 140: fitted to the screen, 30 rows left no height for a portrait.
  it("scroll in a roster of six rows when there are more than 36", async () => {
    const { draftCharacterSelect } = await import(select);
    const roster = (count) =>
      draftCharacterSelect(
        {
          characters: Object.fromEntries(
            Array.from({ length: count }, (_, id) => [
              id,
              { ...yugi, cards: [], pack: "P" },
            ]),
          ),
          playable: Array.from({ length: count }, (_, id) => id),
          cards: [],
          packs: [],
        },
        0,
        String,
      ).match(/<div class="roster[^>]*>/)[0];
    expect(roster(36)).toBe(
      '<div class="roster" data-keep-scroll="roster" style="--roster-rows:6">',
    );
    expect(roster(176)).toBe(
      '<div class="roster roster-many" data-keep-scroll="roster" style="--roster-rows:6">',
    );
  });
});
