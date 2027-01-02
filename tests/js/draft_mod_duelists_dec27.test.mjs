// Mod duelists in Draft Duels (user, 2026-12-27; Discord Dec 25): the rooms Worker deals Draft pools from its
// base-game catalog, so a duelist a mod adds is greyed out there (draft-character-select.js draftBlocked).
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
  it("are greyed out", async () => {
    const { draftBlocked, draftCharacterOpen } = await import(select);
    expect(draftBlocked(patchouli)).toBe(true);
    expect(draftBlocked(patchouli, 1)).toBe(true);
    expect(draftCharacterOpen(patchouli, true)).toBe(false);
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
    expect(roster(36)).toBe('<div class="roster" style="--roster-rows:6">');
    expect(roster(176)).toBe(
      '<div class="roster roster-many" style="--roster-rows:6">',
    );
  });
});
