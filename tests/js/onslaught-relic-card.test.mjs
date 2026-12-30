// The large relic card in a three-player room: a changed or drawback-free shadow relic shows its new words as one
// text, not the old benefit and drawback boxes.
import { describe, expect, it, vi } from "vitest";

// The relic card's module wires page listeners as it loads; nothing here needs them.
vi.stubGlobal("document", { addEventListener() {} });
const { relicCard } =
  await import("../../android/web/src/relics/relic-inspect.js");

const relic = (name, text, parts) => ({
  artifacts: { [`cursed_${name}`]: [name, 0, text] },
  artifactInfo: { [`cursed_${name}`]: { parts } },
});
const textOf = (card) =>
  card.match(/<div class="relic-card-text">(.*?)<\/div>(?=<|$)/s)[1];

describe("relic card with this room's words", () => {
  it.each([
    [
      "ritual_scar",
      "Monsters you control gain 300 ATK and lose 300 DEF.",
      ["Old benefit.", "Old drawback."],
    ],
    [
      "trapbound_idol",
      "Monsters you control gain 300 DEF. You pay 300 LP to activate each Spell Card.",
      ["Your Trap Monsters cannot be destroyed.", "Old drawback."],
    ],
    [
      "cracked_sword",
      "Monsters you control gain 300 ATK.",
      ["Monsters you control gain 300 ATK.", "Lose 1000 DEF."],
    ],
    ["blood_crown", "Monsters you control gain 500 ATK.", undefined],
  ])("shows %s as one text", (name, text, parts) => {
    const card = relicCard(relic(name, text, parts), `cursed_${name}`, {
      whole: true,
    });
    expect(textOf(card)).toBe(`<p>${text}</p>`);
  });

  it("otherwise still splits a shadow relic", () => {
    const content = relic("cracked_sword", "Both.", ["Good.", "Bad."]);
    expect(relicCard(content, "cursed_cracked_sword")).toContain(
      "relic-drawback",
    );
  });
});
