// The Maker's card list from EDOPro has Synchro, Xyz, Pendulum and Link Monsters (PipeBomb and Farn Magi on Discord, Dec 28:
// none was found; user, Dec 29: Pendulum and Link too), and their Scales, Link Rating and Link Arrows reach the game.
import fs from "node:fs";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ROOT } from "./helpers/block_duel.mjs";
import { loadMaker } from "./helpers/maker_blocks.mjs";
import { normalizeCard } from "../../android/web/src/mods/mod-merge.js";
import { databaseNumbers, forgetKind } from "../../mod-maker/card-kinds.js";

// Card pictures are drawn on a canvas, which only a page has.
vi.mock("../../mod-maker/card-art.js", async (original) => ({
  ...(await original()),
  renderCardJPEG: async () => new Blob(["picture"], { type: "image/jpeg" }),
}));

const TIMEOUT = 60000;
const LANCEA = 96402918; // a Synchro Monster
const UTOPIA = 84013237; // Number 39: Utopia, an Xyz Monster
const DECODE_TALKER = 1861629; // a Link Monster
const ODD_EYES = 16178681; // Odd-Eyes Pendulum Dragon
const NOBODY = 999999999;
const DECODE_TALKER_ARROWS = 0x80 | 0x1 | 0x4; // Top, Bottom-Left, Bottom-Right
const OWN_ID = 201000101;
const deckFile = (text) => ({ name: "test.ydk", text: async () => text });
let maker;
beforeAll(async () => {
  maker = await loadMaker();
  // The Maker's own data files; pictures and scripts are "offline", so the Maker does without them.
  vi.stubGlobal("fetch", async (url) => {
    if (!String(url).startsWith("data/")) throw Error("offline");
    const text = fs.readFileSync(path.join(ROOT, "mod-maker", url), "utf8");
    return new Response(text);
  });
}, TIMEOUT);
beforeEach(() => {
  maker.store.project.files["cards/cards.json"] = { add: [] };
});

describe("EDOPro's card list in the Maker", () => {
  it("has the Synchro and Xyz Monsters", async () => {
    const cards = await maker.edopro.edoproCards();
    expect(maker.edopro.edoproCard(cards.get(LANCEA))).toMatchObject({
      name: "Lancea, Ancestral Dragon of the Ice Mountain",
      type: "Synchro Monster",
      level: 10,
      atk: 3300,
    });
    expect(maker.edopro.edoproCard(cards.get(UTOPIA))).toMatchObject({
      type: "Xyz Monster",
      level: 4, // its Rank
    });
  });
  it("has Link and Pendulum Monsters with the numbers the game and EDOPro read", async () => {
    const cards = await maker.edopro.edoproCards();
    const link = maker.edopro.edoproCard(cards.get(DECODE_TALKER)),
      pendulum = maker.edopro.edoproCard(cards.get(ODD_EYES));
    expect(link).toMatchObject({ type: "Link Monster", level: 3, defense: 0 });
    expect(pendulum).toMatchObject({
      type: "Pendulum Effect Monster",
      level: 7,
    });
    expect(normalizeCard(link).card.data).toMatchObject({
      level: 3,
      link_marker: DECODE_TALKER_ARROWS,
    });
    expect(normalizeCard(pendulum).card.data).toMatchObject({
      level: 7,
      lscale: 4,
      rscale: 4,
    });
    for (const [id, card] of [
      [DECODE_TALKER, link],
      [ODD_EYES, pendulum],
    ])
      expect(databaseNumbers(card)).toEqual({
        level: cards.get(id).level,
        def: cards.get(id).def,
      });
  });
});

describe("importing them", () => {
  it("takes all four kinds from a deck file and names the cards nobody knows", async () => {
    const result = await maker.edopro.readDeckFiles([
      deckFile(
        `#main\n${ODD_EYES}\n${NOBODY}\n#extra\n${LANCEA}\n${UTOPIA}\n${DECODE_TALKER}\n`,
      ),
    ]);
    expect(result.added).toBe(4);
    expect(result.unknown).toEqual([NOBODY]);
    expect(result.decks[0].extra).toEqual([LANCEA, UTOPIA, DECODE_TALKER]);
    expect(maker.edopro.deckImportText(result)).toContain("no Pendulum Zones");
  });
  it("reads a card list in words", async () => {
    const list = [
      {
        id: OWN_ID,
        name: "My Link",
        type: "Link Monster",
        race: "Cyberse",
        attribute: "DARK",
        atk: 1500,
        linkval: 2,
        linkmarkers: ["Top", "Bottom-Left"],
      },
      {
        id: OWN_ID + 1,
        name: "My Pendulum",
        type: "Pendulum Normal Monster",
        level: 4,
        scale: 5,
      },
    ];
    const result = await maker.edopro.importCustomCards([
      { name: "cards.json", text: async () => JSON.stringify(list) },
    ]);
    expect(result.problems).toEqual([]);
    const [link, pendulum] = maker.store.project.files["cards/cards.json"].add;
    expect(link).toMatchObject({
      type: "Link Monster",
      level: 2,
      data: { link_marker: 0x80 | 0x1 },
    });
    expect(pendulum).toMatchObject({
      type: "Pendulum Normal Monster",
      data: { lscale: 5, rscale: 5 },
    });
  });
});

describe("changing a card's type in the form", () => {
  it("drops the numbers of the old kind", async () => {
    const cards = await maker.edopro.edoproCards();
    const card = maker.edopro.edoproCard(cards.get(DECODE_TALKER));
    card.type = "Effect Monster";
    forgetKind(card);
    expect(card.data).not.toHaveProperty("type");
    expect(card.data).not.toHaveProperty("link_marker");
    expect(normalizeCard(card).card.data.type).toBe(0x21);
  });
});
