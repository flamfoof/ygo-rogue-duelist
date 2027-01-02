// Shared by the lockstep tests: online play relays only the choices, so every client's engine must reach the same duel
// from the same seed and answers, whatever its memory held before.
import {
  OcgMessageType as M,
  OcgPhase,
} from "../../android/web/vendor/package/dist/index.js";
import {
  engineBuilt,
  loadEngine,
  maybeReverse,
  randomAnswer,
  randomGame,
  randomSource,
} from "./onslaught-engine.mjs";

// Duels whose two copies drifted apart after a knockout, among their neighbours.
export const SEEDS = [200052, 200109, 201049, 202007, 203040, 203133, 205022];
const NEIGHBOURS = 6;
const KEPT_DUELS = 3;
// The order within a run of these follows memory addresses, and they only label cards on screen.
const HINTS = new Set([M.CARD_HINT, M.PLAYER_HINT]);
export const engines = engineBuilt()
  ? [await loadEngine(), await loadEngine()]
  : null;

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
export function firstDifference(duels, answer, done = () => false) {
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
export function randomDifference(seed, order, reversals = false, players = 3) {
  const games = engines.map((engine) =>
    randomGame(engine, seed, order, { players }),
  );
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

// The duels around `seeds`, the second copy of each on an engine whose memory earlier duels have used.
export function knockoutDifferences(seeds) {
  const kept = [];
  const differences = [];
  for (const first of seeds)
    for (let seed = first - NEIGHBOURS; seed <= first + NEIGHBOURS; seed++)
      for (const order of ["pairs", "circle"]) {
        useMemory(engines[1], kept, seed);
        const difference = randomDifference(seed, order);
        if (difference) differences.push(difference);
      }
  kept.forEach((duel) => duel.destroy());
  return differences;
}

// Chance, at each prompt, that a player is taken out, and the answers after which a duel counts as stuck.
const LEAVE_CHANCE = 0.006;
const STUCK_AFTER = 4000;
// The first and last step of the Battle Phase, as the engine numbers phases.
const BATTLE_PHASES = [OcgPhase.BATTLE_START, OcgPhase.BATTLE];

// Whether the duel is in the middle of a chain or in the Battle Phase, from its latest messages.
function busy(messages) {
  const latest = (...types) =>
    messages.findLast((message) => types.includes(message.type))?.type;
  const phase = messages.findLast((message) => message.type === M.NEW_PHASE);
  const kinds = [];
  if (latest(M.CHAINING, M.CHAIN_END) === M.CHAINING) kinds.push("in a chain");
  if (
    phase &&
    phase.phase >= BATTLE_PHASES[0] &&
    phase.phase <= BATTLE_PHASES[1]
  )
    kinds.push("in battle");
  return kinds;
}

// The kinds of moment a removal can land on, from the leaver's point of view.
function moment(duel, prompt, seat) {
  if (!duel.game.fight.includes(seat)) return "sitting out";
  const asked = duel.seatOn(prompt.player) === seat ? "asked" : "not asked";
  const turn = duel.game.fight[0] === seat ? "own turn" : "other turn";
  return `${asked}, ${turn}`;
}

// Unrelated duels left open on the second engine by the removal runs.
const usedByRemovals = [];

// A random duel in which players are taken out at random prompts, on both engines. Half the time the answer the
// asked player had already sent is dropped, as the hub refuses one that arrives after the removal. `moments` counts
// where the removals landed. Returns what went wrong, or null.
export function removalDifference(seed, order, moments, players = 3) {
  // Without this both engines share one history, so their memory lays out alike and a difference that follows
  // memory addresses would not show.
  useMemory(engines[1], usedByRemovals, seed);
  const games = engines.map((engine) =>
    randomGame(engine, seed, order, { players }),
  );
  const duels = games.map(({ duel }) => duel);
  const luck = randomSource(seed * 31 + 7);
  const read = [0, 0];
  let problem = null;
  for (let answers = 0; !problem; answers++) {
    const steps = duels.map((duel) => duel.run());
    const [a, b] = duels.map((duel, copy) => {
      const news = newsSince(duel, read[copy]);
      read[copy] = duel.messages.length;
      return news;
    });
    if (text([a, duels[0].game]) !== text([b, duels[1].game]))
      problem = "drifted apart";
    else if (duels[0].errors.length) problem = duels[0].errors[0];
    if (problem || steps[0].result) break;
    if (answers > STUCK_AFTER) problem = "stuck";
    const replies = steps.map((step, copy) =>
      randomAnswer(step.prompt, games[copy].random, engines[copy].cardData),
    );
    if (luck() < LEAVE_CHANCE) {
      const { alive: living } = duels[0].game;
      const alive = [...living.keys()].filter((seat) => living[seat]);
      const seat = alive[Math.floor(luck() * alive.length)];
      const where = moment(duels[0], steps[0].prompt, seat);
      for (const kind of [where, ...busy(duels[0].messages)])
        moments[kind] = (moments[kind] || 0) + 1;
      duels.forEach((duel) => duel.leave(seat));
      if (luck() < 0.5) continue;
      // The answer still counts if its sender stayed and is still being asked.
      const next = duels.map((duel) => duel.run());
      if (next.some((step, copy) => step.prompt !== steps[copy].prompt))
        continue;
    }
    duels.forEach((duel, copy) => duel.respond(replies[copy]));
  }
  if (!problem && duels[0].game.result) {
    const out = duels[0].game.result.places.flat().sort();
    if (out.length !== players || new Set(out).size !== players)
      problem = `places ${out}`;
  }
  duels.forEach((duel) => duel.destroy());
  return problem && `${order} ${seed}: ${problem}, turn ${duels[0].game.turn}`;
}
