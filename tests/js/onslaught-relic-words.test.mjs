// What a relic says in a three-player room: changed relics are marked wherever they are shown.
import { describe, expect, it } from "vitest";
import { relicWords } from "../../android/web/src/onslaught/onslaught-relic-words.js";

const content = {
  artifacts: {
    sword: ["Sword", 0, "Monsters you control gain 100 ATK."],
    cursed_hollow_chalice: ["Hollow Chalice", 0, "Gain 600 LP."],
    cursed_blood_crown: ["Blood Crown", 0, "Gain ATK. Take damage."],
  },
};
const room = {
  onslaught: {
    relicTexts: {
      cursed_hollow_chalice: { text: "Gain 300 LP.", clean: "Just gain." },
      cursed_blood_crown: { clean: "Gain ATK." },
    },
    clean: [["cursed_blood_crown"], [], []],
  },
};
const words = (key, seat) => relicWords(content, room, key, seat);

describe("relic words", () => {
  it("leave an unchanged relic as it is", () => {
    expect(words("sword", 0)).toEqual({
      name: "Sword",
      text: "Monsters you control gain 100 ATK.",
      changed: false,
    });
    expect(words("cursed_blood_crown", 1).changed).toBe(false);
  });
  it("give the changed text, or the holder's version without the drawback", () => {
    expect(words("cursed_hollow_chalice", 1).text).toBe("Gain 300 LP.");
    expect(words("cursed_blood_crown", 0)).toEqual({
      name: "Blood Crown",
      text: "Gain ATK.",
      changed: true,
    });
  });
  it("outside a three-player room are the relic's own", () => {
    expect(relicWords(content, {}, "cursed_hollow_chalice", 0).changed).toBe(
      false,
    );
  });
});
