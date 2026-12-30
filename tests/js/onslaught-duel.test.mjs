// The patched engine leaves a duel unchanged when nothing should change, and keeps Equip Cards right when their
// owner sits out. Skipped when the engine has not been built (tools/onslaught_engine/README.md).
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition as P,
  OcgQueryFlags as Q,
} from "../../android/web/vendor/package/dist/index.js";
import { randomAnswer, randomGame } from "./onslaught-engine.mjs";
import {
  CARDS,
  activate,
  duelWith,
  engine,
  find,
  passUntil,
} from "./onslaught-script.mjs";

const [A, B_SEAT, C] = [0, 1, 2];

// Puts an Equip Card on A's side and a Gemini Elf on B's.
const equipBoard = (equip) => (duel) => {
  duel.addCard(0, equip, L.SZONE, 0, P.FACEDOWN);
  duel.addCard(1, CARDS.geminiElf, L.MZONE, 0, P.FACEUP_ATTACK);
};

const describeEngine = engine ? describe : describe.skip;

describeEngine("an Equip Card whose owner sits out", () => {
  it("keeps a flat ATK boost on a monster that is still fighting", () => {
    const duel = duelWith(equipBoard(CARDS.axeOfDespair));
    activate(duel, passUntil(duel, 1), CARDS.axeOfDespair, CARDS.geminiElf);
    passUntil(duel, 3);
    expect(duel.bench).toBe(A);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf).attack).toBe(2900);
    expect(duel.errors).toEqual([]);
    duel.destroy();
  });

  it("pauses a calculated ATK change until the owner returns", () => {
    // Megamorph halves the ATK while its controller has more Life Points than the opponent.
    const duel = duelWith((d) => {
      equipBoard(CARDS.megamorph)(d);
      d.lua("Debug.SetPlayerInfo(1,4000,5,1)");
      d.lifePoints[B_SEAT] = 4000;
    });
    activate(duel, passUntil(duel, 1), CARDS.megamorph, CARDS.geminiElf);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf).attack).toBe(950);
    passUntil(duel, 3);
    expect(duel.bench).toBe(A);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf).attack).toBe(1900);
    expect(duel.errors).toEqual([]);
    passUntil(duel, 4);
    expect(duel.bench).toBe(B_SEAT);
    expect(C).not.toBe(duel.bench);
    duel.destroy();
  });
});

// Everything the engine reports about every card and player.
const STATE_FLAGS =
  Q.CODE |
  Q.POSITION |
  Q.ATTACK |
  Q.DEFENSE |
  Q.LEVEL |
  Q.STATUS |
  Q.COUNTERS |
  Q.EQUIP_CARD |
  Q.OWNER;
const LOCATIONS = [
  L.DECK,
  L.HAND,
  L.MZONE,
  L.SZONE,
  L.GRAVE,
  L.REMOVED,
  L.EXTRA,
];
const text = (value) =>
  JSON.stringify(value, (key, v) => (typeof v === "bigint" ? String(v) : v));
const snapshot = (duel) =>
  text([
    duel.lifePoints,
    [A, B_SEAT, C].map((seat) =>
      LOCATIONS.map((location) => duel.cards(seat, location, STATE_FLAGS)),
    ),
  ]);

// The order of a run of card and player hints follows memory addresses, not the rules.
const HINTS = [M.CARD_HINT, M.PLAYER_HINT];
function inSettledOrder(messages) {
  const out = [];
  for (let start = 0, end; start < messages.length; start = end) {
    end = start + 1;
    if (HINTS.includes(messages[start].type))
      while (end < messages.length && HINTS.includes(messages[end].type)) end++;
    out.push(...messages.slice(start, end).map(text).sort());
  }
  return out;
}

// A seeded random duel between three of the game's Decks. With `swapEvery`, one side goes to the bench and straight
// back before every nth answer, checking that nothing the engine reports has changed.
function randomDuel(seed, swapEvery = 0) {
  const { duel, random } = randomGame(
    engine,
    seed,
    seed % 2 ? "pairs" : "circle",
  );
  let swaps = 0;
  for (let answers = 1; ; answers++) {
    const step = duel.run();
    if (step.result) break;
    if (swapEvery && answers % swapEvery === 0) {
      const side = swaps++ % 2;
      const before = snapshot(duel);
      duel.lua(`Debug.SwapBench(${side}) Debug.SwapBench(${side})`);
      expect(snapshot(duel), `seed ${seed}, answer ${answers}`).toBe(before);
    }
    duel.respond(randomAnswer(step.prompt, random, engine.cardData));
  }
  const played = {
    swaps,
    messages: inSettledOrder(duel.messages),
    result: duel.game.result,
    errors: duel.errors.length,
  };
  duel.destroy();
  return played;
}

describeEngine("swapping a whole player out and straight back in", () => {
  it("changes neither the state nor the rest of the duel", () => {
    const SEEDS = 40;
    let swaps = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const control = randomDuel(seed);
      const swapped = randomDuel(seed, 3);
      swaps += swapped.swaps;
      expect(swapped.messages, `seed ${seed}`).toEqual(control.messages);
      expect(swapped.result).toEqual(control.result);
      expect(swapped.errors).toBe(control.errors);
    }
    expect(swaps).toBeGreaterThan(SEEDS * 50);
  }, 120000);
});

describeEngine("asking the duel what it is waiting for", () => {
  it("gives the same question again until it is answered", () => {
    const duel = duelWith(() => {});
    const first = passUntil(duel, 2);
    const messages = duel.messages.length;
    expect(duel.run().prompt).toBe(first);
    expect(duel.messages).toHaveLength(messages);
    duel.destroy();
  });
});
