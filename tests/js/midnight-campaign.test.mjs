// Two-player campaign coverage of the Midnight Games cards and their dedicated CPU choices.
import { describe, expect, it } from "vitest";
import { MobileDuel, M, L, R, I } from "../../android/web/src/engine/duel.js";
import {
  midnightActivation,
  midnightChoice,
} from "../../android/web/src/ai/midnight-policy.js";
import { CARDS, engine } from "./onslaught-script.mjs";
import { randomAnswer } from "./onslaught-engine.mjs";

import fs from "node:fs";
import {
  packTermCounts,
  packTermMatcher,
} from "../../android/web/src/packs/pack-summary.js";
import { python } from "./helpers/block_duel.mjs";

const NAME = 190000602;
const AUCTION = 190000612;
const PROMISE = 190000616;
const RPS = 190000609;
const WOLF = 190000600;
const CARD_COUNT = 34;
const START_LP = 8000;
const normalDeck = Array(30).fill(CARDS.mysticalElf);
const describeEngine = engine ? describe : describe.skip;

async function start(code) {
  const data = JSON.parse(
    JSON.stringify(engine.cardData, (_, v) =>
      typeof v === "bigint" ? v.toString() : v,
    ),
  );
  const cards = Array.from({ length: CARD_COUNT }, (_, i) => ({
    id: WOLF + i,
    name: String(WOLF + i),
  }));
  const duel = await new MobileDuel(cards).init([data, engine.scripts]);
  duel.start(
    Array(30).fill(code),
    normalDeck,
    START_LP,
    START_LP,
    5,
    37,
    [],
    [],
    "",
  );
  return duel;
}

function cast(duel, code) {
  expect(duel.pending.type).toBe(M.SELECT_IDLECMD);
  const index = duel.pending.activates.findIndex((c) => c.code === code);
  expect(index).toBeGreaterThanOrEqual(0);
  duel.respond({ type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index });
  for (let i = 0; i < 20 && duel.pending.type !== M.SELECT_IDLECMD; i++) {
    const prompt = duel.pending;
    duel.respond(
      prompt.type === M.SELECT_CHAIN
        ? { type: R.SELECT_CHAIN, index: null }
        : prompt.type === M.ANNOUNCE_NUMBER
          ? duel.chooseDecision(prompt)
          : randomAnswer(prompt, () => 0, duel.data),
    );
  }
  expect(duel.errors).toEqual([]);
}

describeEngine("Midnight Games in a two-player campaign duel", () => {
  it("loads all card files in the stock engine", async () => {
    const duel = await start(WOLF);
    duel.start(
      [...Array.from({ length: CARD_COUNT }, (_, i) => WOLF + i)],
      normalDeck,
      START_LP,
      START_LP,
      5,
      37,
      [],
      [],
      "",
    );
    expect(duel.pending.type).toBe(M.SELECT_IDLECMD);
    expect(duel.errors).toEqual([]);
    duel.destroy();
  });

  it("uses the CPU budget on an actual Auction prompt without exposing either bid early", async () => {
    const duel = await start(AUCTION);
    cast(duel, AUCTION);
    expect(duel.lp).toEqual([6500, 6500]);
    expect(duel.query(0, L.HAND).filter(Boolean)).toHaveLength(7);
    duel.destroy();
  });
});

describe("Midnight Games CPU policy", () => {
  const duel = {
    reasoningSeed: 37,
    turn: 2,
    lp: [8000, 8000],
    player: 0,
    query: () => [],
  };
  const ask = (source, type, opts) =>
    midnightChoice(
      { ...duel, resolvingChain: source },
      { type, player: 0, ...opts },
      M,
      R,
      L,
      [],
      [],
    );
  it("spends only its own LP budget on the Auction", () => {
    const prompt = {
      type: M.ANNOUNCE_NUMBER,
      options: [0, 500, 1000, 1500, 2000, 2500, 3000],
      player: 0,
    };
    expect(ask(AUCTION, M.ANNOUNCE_NUMBER, prompt)).toEqual({
      type: R.ANNOUNCE_NUMBER,
      value: 3,
    });
    expect(
      midnightChoice(
        { ...duel, lp: [600, 8000], resolvingChain: AUCTION },
        prompt,
        M,
        R,
        L,
        [],
        [],
      ).value,
    ).toBe(0);
  });

  it("chooses valid secret guesses without access to either player's hidden cards", () => {
    const number = ask(NAME, M.ANNOUNCE_NUMBER, { options: [1, 3, 6] });
    expect(number.value).toBeLessThan(3);
    expect(ask(NAME, M.ANNOUNCE_NUMBER, { options: [1, 3, 6] })).toEqual(
      number,
    );
    const options = [0, 1, 2].map((n) => (BigInt(RPS) << 20n) + BigInt(n));
    expect(ask(RPS, M.SELECT_OPTION, { options }).index).toBeLessThan(
      options.length,
    );
  });

  it("holds Pinky Promise when ahead and able to attack", () => {
    const own = [{ position: 1, attack: 2500 }];
    const enemy = [{ position: 1, attack: 1000 }];
    expect(
      midnightActivation(duel, 0, L, { code: PROMISE }, own, enemy, [], false),
    ).toBeLessThan(0);
    expect(
      midnightActivation(duel, 0, L, { code: PROMISE }, [], enemy, [], false),
    ).toBeGreaterThan(0);
  });
});

it("lists the Festival series in Collection and exposes its pack and relics to the shop", () => {
  const catalog = JSON.parse(
    fs.readFileSync(
      new URL("../../android/web/public/content.json", import.meta.url),
      "utf8",
    ),
  );
  const booster = "CUSTOM-MIDNIGHT-GAMES";
  const series = "Midnight Festival";
  const members = catalog.cards.filter((c) => c.data.setcodes?.includes(3920));
  const match = packTermMatcher(catalog, "series", series);
  expect(catalog.archetypes.find((a) => a.name === series)).toMatchObject({
    name_changer: false,
    monsters: 0,
  });
  expect(packTermCounts(catalog, booster).series).toContainEqual([
    series,
    members.length,
  ]);
  expect(catalog.cards.filter(match).map((c) => c.id)).toEqual(
    members.map((c) => c.id),
  );
  const inShop = python(
    "import content,midnight_relics as mg; print(json.dumps({'pack':any(p['id']=='CUSTOM-MIDNIGHT-GAMES' and not p.get('draft_only') for p in content.PACKS),'relics':[k for k,*_ in mg.ROWS if k in content.ARTIFACTS]}))",
    null,
  );
  expect(inShop.pack).toBe(true);
  expect(inShop.relics).toHaveLength(9);
});
