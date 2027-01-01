// Early OCG cards (Cosmetics › Card Style, 2026-12-30): what drawOcgCard puts on monsters, Spells and Tokens.
import { describe, expect, it } from "vitest";
import { drawOcgCard } from "../../android/web/src/cosmetics/ocg-card-art.js";

const TEXT = { name: "Name", desc: "", line: "Line" };
const DARK = 0x20;

// Draws a card on a stand-in canvas; returns the texts written and the marker cells used, as "x,y".
function drawnOn(card, lang = "en") {
  const words = [],
    cells = [],
    markers = {},
    ctx = new Proxy(
      {
        measureText: (text) => ({ width: text.length * 5 }),
        fillText: (text) => words.push(text),
        drawImage: (image, x, y) =>
          image === markers && cells.push(`${x},${y}`),
      },
      { get: (target, key) => target[key] ?? (() => {}) },
    );
  drawOcgCard(
    { getContext: () => ctx },
    {
      card,
      scan: { width: 288, height: 420 },
      frame: {},
      markers,
      text: TEXT,
      lang,
    },
  );
  return { words, cells };
}

describe("early OCG cards", () => {
  it("shows a monster's stars, Attribute, type line and both numbers", () => {
    const data = { type: 0x11, level: 7, attribute: DARK, attack: 2500 };
    const { words, cells } = drawnOn({ data: { ...data, defense: 2100 } });
    expect(words).toEqual(["2500", "2100", "Name", "[Line]"]);
    expect(cells.filter((cell) => cell === "0,44")).toHaveLength(7);
    expect(cells).toContain("220,0"); // DARK is the sixth Attribute
  });
  it("prints ? for a monster without fixed ATK", () => {
    const data = { type: 0x21, level: 10, attribute: DARK };
    const { words } = drawnOn({ data: { ...data, attack: -2, defense: -2 } });
    expect(words.slice(0, 2)).toEqual(["?", "?"]);
  });
  it("reads a Token's numbers beside its data", () => {
    const token = { atk: 0, defense: 500, data: { type: 0x4011, level: 1 } };
    expect(drawnOn(token).words.slice(0, 2)).toEqual(["0", "500"]);
  });
  it("puts the sub-type's icon into a Spell's line and no numbers", () => {
    const { words, cells } = drawnOn({ data: { type: 0x40002 } });
    expect(words).toEqual(["Name", "]", "[Line"]);
    expect(cells).toEqual(["308,0", "88,45"]); // SPELL, then the Equip icon
  });
  it("uses Japanese brackets in Japanese", () => {
    expect(drawnOn({ data: { type: 0x4 } }, "ja").words).toContain("】");
  });
});
