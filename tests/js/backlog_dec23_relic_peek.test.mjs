// Dec 23 backlog (Kenny, Discord Dec 22), Dec 26 (UI idea 27.1): the run's relics as a strip above the Relic Picker's
// offers, and the Card Picker's chosen card beside its list (28.2).
import { describe, expect, it, vi } from "vitest";
globalThis.localStorage ??= {
  getItem: () => null,
  setItem() {},
  removeItem() {},
};
globalThis.document ??= {
  addEventListener() {},
  querySelector: () => null,
  documentElement: { classList: { toggle() {} } },
};
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
vi.mock("../../android/web/src/packs/experience-ui.js", () => ({
  safe: (v) => String(v).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`),
}));
const { ownedRelicStrip, cardPickChosen, cardPickMarkup } =
  await import("../../android/web/src/relics/choice-relics-ui.js");

const content = {
  artifacts: {
    lucky: ["Lucky <Coin>", 20, "Flip a coin."],
    dice: ["Weighted Dice", 30, "Roll high."],
  },
  artifactInfo: { lucky: { art: "lucky_art" }, dice: {} },
};
const art = {
  relicIconArt: (id) => `<img src="img/${id}.png">`,
};

describe("Relic Picker: the run's relics above the offers", () => {
  it("draws nothing without relics", () => {
    expect(ownedRelicStrip(content, { artifacts: [] }, art)).toBe("");
    expect(ownedRelicStrip(content, null, art)).toBe("");
  });
  it("shows one button per relic, escaped, with the copies owned", () => {
    const run = { artifacts: ["lucky", "dice", "dice", "gone"] },
      html = ownedRelicStrip(content, run, art);
    expect(html.match(/data-do="owned-relic"/g)).toHaveLength(2);
    expect(html).toContain("Lucky &#60;Coin&#62;");
    expect(html).toContain('src="img/lucky_art.png"');
    expect(html).toContain("×2");
    expect(html).not.toContain("gone");
  });
});

describe("Card Picker: the chosen card", () => {
  const options = { image: (id) => `art/${id}.jpg`, facts: "", text: "A <b>" };
  it("shows a card back until a card is chosen", () => {
    const html = cardPickChosen(null, options);
    expect(html).toContain("card-back");
    expect(html).not.toContain("data-inspect");
  });
  it("shows the chosen card's art, name and text", () => {
    const html = cardPickChosen({ id: 7, name: "Kuriboh" }, options);
    expect(html).toContain('data-inspect="7"');
    expect(html).toContain("<h4>Kuriboh</h4>");
    expect(html).toContain("A &#60;b&#62;");
  });
  it("keeps the confirm button in the chosen card's panel", () => {
    const html = cardPickMarkup((label, action) => `<button ${action}>`);
    expect(html).toMatch(/card-pick-side.*card-pick-confirm/s);
  });
});
