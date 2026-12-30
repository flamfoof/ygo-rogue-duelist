// Online play relays only the choices, so every client's engine must reach the same duel from the same seed and
// answers, whatever its memory held before. Skipped when the engine has not been built.
import { describe, expect, it } from "vitest";
import { OcgMessageType as M } from "../../android/web/vendor/package/dist/index.js";
import {
  engineBuilt,
  loadEngine,
  randomAnswer,
  randomGame,
} from "./onslaught-engine.mjs";

// Duels whose two copies drifted apart after a knockout, among their neighbours.
const SEEDS = [200052, 200109, 201049, 202007, 203040, 203133, 205022];
const NEIGHBOURS = 6;
const KEPT_DUELS = 3;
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

// Where the two copies of a duel first differ, or null if they never do.
function firstDifference(seed, order) {
  const games = engines.map((engine) => randomGame(engine, seed, order));
  const read = [0, 0];
  let difference = null;
  for (let ended = false; !ended && !difference;) {
    const steps = games.map(({ duel }) => duel.run());
    const [a, b] = games.map(({ duel }, copy) => {
      const news = duel.messages
        .slice(read[copy])
        .filter((message) => !HINTS.has(message.type))
        .map(text);
      read[copy] = duel.messages.length;
      return news;
    });
    if (text(a) !== text(b))
      difference = `${order} ${seed}, turn ${games[0].duel.game.turn}`;
    ended = steps.some((step) => step.result);
    if (!ended && !difference)
      games.forEach(({ duel, random }, copy) =>
        duel.respond(
          randomAnswer(steps[copy].prompt, random, engines[copy].cardData),
        ),
      );
  }
  games.forEach(({ duel }) => duel.destroy());
  return difference;
}

describe.skipIf(!engines)("two clients playing the same duel", () => {
  it("never drift apart, even after a knockout", () => {
    const kept = [];
    const differences = [];
    for (const first of SEEDS)
      for (let seed = first - NEIGHBOURS; seed <= first + NEIGHBOURS; seed++)
        for (const order of ["pairs", "circle"]) {
          useMemory(engines[1], kept, seed);
          const difference = firstDifference(seed, order);
          if (difference) differences.push(difference);
        }
    kept.forEach((duel) => duel.destroy());
    expect(differences).toEqual([]);
  }, 180000);
});
