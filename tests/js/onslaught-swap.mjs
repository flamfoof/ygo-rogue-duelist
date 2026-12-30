// Shared by the swap tests: a seeded random duel that can bench a side and bring it straight back.
import { expect } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgQueryFlags as Q,
} from "../../android/web/vendor/package/dist/index.js";
import { randomAnswer, randomGame } from "./onslaught-engine.mjs";
import { engine } from "./onslaught-script.mjs";

const [A, B_SEAT, C] = [0, 1, 2];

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
export function randomDuel(seed, swapEvery = 0) {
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

// Plays each seed from `first` to `last` with and without the swaps and expects the same duel.
export function expectSwapsChangeNothing(first, last) {
  let swaps = 0;
  for (let seed = first; seed <= last; seed++) {
    const control = randomDuel(seed);
    const swapped = randomDuel(seed, 3);
    swaps += swapped.swaps;
    expect(swapped.messages, `seed ${seed}`).toEqual(control.messages);
    expect(swapped.result).toEqual(control.result);
    expect(swapped.errors).toBe(control.errors);
  }
  expect(swaps).toBeGreaterThan((last - first + 1) * 50);
}
