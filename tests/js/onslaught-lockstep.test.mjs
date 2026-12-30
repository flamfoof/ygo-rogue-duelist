// Online play relays only the choices, so every client's engine must reach the same duel from the same seed and
// answers, whatever its memory held before. Skipped when the engine has not been built.
import { describe, expect, it } from "vitest";
import {
  OcgLocation,
  OcgMessageType as M,
  OcgPosition,
} from "../../android/web/vendor/package/dist/index.js";
import {
  engineBuilt,
  loadEngine,
  maybeReverse,
  randomAnswer,
  randomGame,
} from "./onslaught-engine.mjs";
import {
  CARDS,
  duelWith,
  passAnswer,
  passUntil,
  summon,
} from "./onslaught-script.mjs";

// Duels whose two copies drifted apart after a knockout, among their neighbours.
const SEEDS = [200052, 200109, 201049, 202007, 203040, 203133, 205022];
const NEIGHBOURS = 6;
const KEPT_DUELS = 3;
const FACEUP = OcgPosition.FACEUP_ATTACK;
// Duels played with the turn order reversed at random moments, from seed 1.
const REVERSING_SEEDS = 60;
// The order within a run of these follows memory addresses, and they only label cards on screen.
const HINTS = new Set([M.CARD_HINT, M.PLAYER_HINT]);
const engines = engineBuilt() ? [await loadEngine(), await loadEngine()] : null;

const text = (value) =>
  JSON.stringify(value, (key, v) => (typeof v === "bigint" ? String(v) : v));

// Plays part of an unrelated duel on `engine` and leaves it open, so that its memory is not fresh.
function useMemory(engine, kept, seed) {
  const { duel, random } = randomGame(engine, seed + 5_000_000, "pairs");
  for (let answers = 0; answers < 25 + (seed % 40); answers++) {
    const step = duel.run();
    if (step.result) break;
    duel.respond(randomAnswer(step.prompt, random, engine.cardData));
  }
  kept.push(duel);
  if (kept.length > KEPT_DUELS) kept.shift().destroy();
}

// Messages added since the last look, without the hints.
function newsSince(duel, read) {
  return duel.messages
    .slice(read)
    .filter((message) => !HINTS.has(message.type))
    .map(text);
}

// Runs two copies of a duel side by side, each answered by its own `answer`, until `done` or the end. Returns the turn
// on which they first differ, or null if they never do.
function firstDifference(duels, answer, done = () => false) {
  const read = [0, 0];
  for (;;) {
    const steps = duels.map((duel) => duel.run());
    const [a, b] = duels.map((duel, copy) => {
      const news = newsSince(duel, read[copy]);
      read[copy] = duel.messages.length;
      return news;
    });
    if (text(a) !== text(b)) return `turn ${duels[0].game.turn}`;
    if (steps.some((step) => step.result) || done(duels[0])) return null;
    duels.forEach((duel, copy) => duel.respond(answer(steps[copy], copy)));
  }
}

// A random duel from `seed` on both engines; returns where the copies differ, or null.
function randomDifference(seed, order, reversals = false) {
  const games = engines.map((engine) => randomGame(engine, seed, order));
  const difference = firstDifference(
    games.map(({ duel }) => duel),
    (step, copy) => {
      const { duel, random } = games[copy];
      if (reversals) maybeReverse(duel, random);
      return randomAnswer(step.prompt, random, engines[copy].cardData);
    },
  );
  games.forEach(({ duel }) => duel.destroy());
  return difference && `${order} ${seed}, ${difference}`;
}

describe.skipIf(!engines)("two clients playing the same duel", () => {
  it("never drift apart, even after a knockout", () => {
    const kept = [];
    const differences = [];
    for (const first of SEEDS)
      for (let seed = first - NEIGHBOURS; seed <= first + NEIGHBOURS; seed++)
        for (const order of ["pairs", "circle"]) {
          useMemory(engines[1], kept, seed);
          const difference = randomDifference(seed, order);
          if (difference) differences.push(difference);
        }
    kept.forEach((duel) => duel.destroy());
    expect(differences).toEqual([]);
  }, 180000);

  it("never drift apart while the turn order reverses", () => {
    const differences = [];
    for (let seed = 1; seed <= REVERSING_SEEDS; seed++)
      for (const order of ["pairs", "circle"]) {
        const difference = randomDifference(seed, order, true);
        if (difference) differences.push(difference);
      }
    expect(differences).toEqual([]);
  }, 180000);

  it("stay together when a sitting-out card is destroyed and answers later", () => {
    const duels = engines.map((engine) => {
      const duel = duelWith((d) => {
        d.addCard(0, CARDS.viserDes, OcgLocation.HAND);
        d.addCard(1, CARDS.sangan, OcgLocation.MZONE, 0, FACEUP);
      }, engine);
      summon(duel, passUntil(duel, 1), CARDS.viserDes, CARDS.sangan);
      return duel;
    });
    const difference = firstDifference(
      duels,
      (step) => passAnswer(step.prompt),
      (duel) => duel.game.turn > 14,
    );
    expect(difference).toBeNull();
    duels.forEach((duel) => duel.destroy());
  });
});
