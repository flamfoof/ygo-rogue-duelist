// Anime style cards (2026-12-27): Tokens, randomized cards, reused ids and cached pictures (card-styles.js).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  animeFrameKind,
  frameFile,
} from "../../android/web/src/cosmetics/anime-card-art.js";
import {
  CARD_TYPE_SYMBOLS,
  symbolSvg,
} from "../../android/web/src/cards/card-type-symbols.js";

const RANDOM_ID = 199000001;
const FIELD_SPELL = 0x80002;
const FUSION_MONSTER = 0x61;
const TOKEN = 0x4011;
const randomCard = (type, level) => ({
  id: RANDOM_ID,
  data: { type, level, attribute: 1, attack: 1000, defense: 1000 },
  randomized: { art_from: 46986414 },
});

describe("frames and symbols", () => {
  it("gives a Token its own frame, made from the Normal one", () => {
    const kind = animeFrameKind({ id: 1, data: { type: TOKEN } });
    expect(kind).toBe("token");
    expect(frameFile(kind)).toBe("normal");
    expect(frameFile("spell")).toBe("spell");
  });
  it("frames a randomized card by its own type", () => {
    expect(animeFrameKind(randomCard(FIELD_SPELL, 0))).toBe("spell");
    expect(animeFrameKind(randomCard(FUSION_MONSTER, 6))).toBe("fusion");
  });
  it("has a symbol for every Spell and Trap kind but the Normal ones", () => {
    for (const kind of Object.keys(CARD_TYPE_SYMBOLS))
      expect(symbolSvg(kind)).toContain(CARD_TYPE_SYMBOLS[kind].path);
    expect(symbolSvg("normal-spell")).toBe("");
  });
});

// The browser parts card-styles.js uses: every picture is already in the cache, so nothing is drawn.
function fakeBrowser() {
  const asked = [];
  let urls = 0;
  vi.stubGlobal("document", {
    documentElement: { classList: { contains: () => true } },
    images: [],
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
  return asked;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("pictures by card, not by id", () => {
  let cards, asked, anime;
  beforeEach(async () => {
    vi.resetModules();
    asked = fakeBrowser();
    cards = new Map();
    anime = await import("../../android/web/src/cosmetics/card-styles.js");
    const source = (id) => `assets/cards/${id}.jpg`;
    anime.setupCardStyles({
      card: (id) => cards.get(id),
      source,
      standard: source,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows a cached picture without waiting for idle time", async () => {
    cards.set(RANDOM_ID, randomCard(FIELD_SPELL, 0));
    expect(anime.styledImage(RANDOM_ID)).toBeUndefined();
    await settle();
    const url = anime.styledImage(RANDOM_ID);
    expect(url).toBe("blob:1");
    expect(url).toMatch(/^blob:/);
  });

  it("does not show an earlier run's card for a reused id", async () => {
    cards.set(RANDOM_ID, randomCard(0x21, 3));
    anime.styledImage(RANDOM_ID);
    await settle();
    cards.set(RANDOM_ID, randomCard(FUSION_MONSTER, 6));
    expect(anime.styledImage(RANDOM_ID)).toBeUndefined();
    await settle();
    expect(anime.styledImage(RANDOM_ID)).toBe("blob:2");
    expect(new Set(asked).size).toBe(2);
  });

  it("keeps the picture when the same card comes in a new record", async () => {
    cards.set(RANDOM_ID, randomCard(FUSION_MONSTER, 6));
    anime.styledImage(RANDOM_ID);
    await settle();
    cards.set(RANDOM_ID, randomCard(FUSION_MONSTER, 6));
    expect(anime.styledImage(RANDOM_ID)).toBe("blob:1");
  });
});
