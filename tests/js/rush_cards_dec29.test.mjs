// RUSH Duel cards (Cosmetics › Card Style, 2026-12-29): frames, printed text and switching styles.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rushFrameKind } from "../../android/web/src/cosmetics/rush-card-art.js";
import { printedText } from "../../android/web/src/cards/localized-cards.js";

const cardOf = (type, extra = {}) => ({ id: 7, data: { type }, ...extra });

describe("RUSH frames and text", () => {
  it.each([
    [0x11, "normal"],
    [0x21, "effect"],
    [0x61, "fusion"],
    [0xa1, "ritual"],
    [0x4011, "token"],
    [0x10002, "spell"],
    [0x100004, "trap"],
  ])("frames type %i as %s", (type, kind) => {
    expect(rushFrameKind(cardOf(type))).toBe(kind);
  });
  it("prints a card's own name, text and type line in English", () => {
    const monster = cardOf(0x11, {
      name: "Dark Magician",
      desc: "Wizard",
      type: "Normal Monster",
      race: "Spellcaster",
    });
    expect(printedText(monster)).toEqual({
      kind: "monster",
      name: "Dark Magician",
      desc: "Wizard",
      line: "Spellcaster/Normal",
      flavor: true,
    });
    const token = cardOf(0x4011, { name: "Sheep Token" });
    expect(printedText(token)).toMatchObject({ line: "Token", desc: "" });
  });
});

describe("switching the Card Style", () => {
  let chosen, styles, images, asked;
  const dark = {
    ...cardOf(0x11, { name: "Dark Magician", desc: "Wizard" }),
    race: "Spellcaster",
  };
  beforeEach(async () => {
    vi.resetModules();
    chosen = "rush-cards";
    images = [];
    asked = [];
    let urls = 0;
    vi.stubGlobal("document", {
      documentElement: { classList: { contains: (name) => name === chosen } },
      images,
    });
    vi.stubGlobal(
      "Image",
      class {
        set src(_url) {
          queueMicrotask(() => this.onload());
        }
      },
    );
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:${++urls}`);
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.stubGlobal("caches", {
      open: async () => ({
        match: async (key) => {
          asked.push(key);
          return { blob: async () => ({}) };
        },
      }),
    });
    styles = await import("../../android/web/src/cosmetics/card-styles.js");
    const source = (id) => `assets/cards/${id}.jpg`;
    styles.setupCardStyles({ card: () => dark, source, standard: source });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

  it("takes a style's pictures off the screen when another is chosen", async () => {
    styles.styledImage(7);
    await settle();
    const rush = styles.styledImage(7);
    expect(rush).toMatch(/^blob:/);
    expect(asked.at(-1)).toMatch(/^rush-card\/7-/);
    const shown = {
      src: rush,
      getAttribute: () => shown.src,
      hasAttribute: () => false,
    };
    images.push(shown);
    chosen = "anime-cards";
    styles.refreshStyledCards();
    expect(shown.src).toBe("assets/cards/7.jpg");
    await settle();
    expect(shown.src).toMatch(/^blob:/);
    expect(asked.at(-1)).toMatch(/^anime-card\/7-/);
    chosen = "";
    styles.refreshStyledCards();
    expect(shown.src).toBe("assets/cards/7.jpg");
    expect(styles.styledImage(7)).toBeUndefined();
  });
});
