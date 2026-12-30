// node tools/onslaught_engine/simulate.mjs [duels per turn order]
// Plays many three-player duels with random choices and reports crashes, stuck duels, script errors, anything that touched the
// sitting-out player, turns per game and wins per seat. Random play says little about balance.
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition as P,
  OcgQueryFlags as Q,
} from "../../android/web/vendor/package/dist/index.js";
import {
  loadEngine,
  maybeReverse,
  randomAnswer,
  randomGame,
} from "../../tests/js/onslaught-engine.mjs";

const DUELS = Number(process.argv[2] || 500);
// A duel that asks for this many answers is stuck.
const MAX_ANSWERS = 20000;
const ORDERS = ["pairs", "circle"];
const ZONES = Object.entries({
  deck: L.DECK,
  hand: L.HAND,
  monsters: L.MZONE,
  spells: L.SZONE,
  graveyard: L.GRAVE,
  banished: L.REMOVED,
  extra: L.EXTRA,
});

// The engine's player number for whoever sits out.
const BENCH = 4;
const engine = await loadEngine();

// Where the sitting-out player's monsters that a card still in play holds as a target are.
function targetedMonsters(duel) {
  const held = new Set();
  for (const seat of duel.sides)
    for (const location of [L.MZONE, L.SZONE])
      for (const card of duel.cards(seat, location, Q.TARGET_CARD))
        for (const target of card?.targetCards ?? [])
          if (target.controller === BENCH && target.location === L.MZONE)
            held.add(target.sequence);
  return held;
}

// What a message did to the sitting-out player that rotating should not allow. A face-up card in their Spell & Trap
// Zone may leave it: that is an Equip Card or lock whose monster left the field.
function touched(message) {
  if (message.type === M.MOVE && message.from.controller === BENCH) {
    const attachment =
      message.from.location === L.SZONE && message.from.position & P.FACEUP;
    return attachment
      ? null
      : `card moved from location ${message.from.location}`;
  }
  if (message.type === M.POS_CHANGE && message.controller === BENCH)
    return "card changed position";
  return null;
}

// Whether `message` is an earlier effect reaching its target off screen (Viser Des, Call of the Haunted), which is
// the rule.
const reachedTarget = (message, held) =>
  message.type === M.MOVE &&
  message.from.location === L.MZONE &&
  held.has(message.from.sequence);

const bump = (tally, key) => (tally[key] = (tally[key] || 0) + 1);

function play(order, seed, report) {
  const { duel, random } = randomGame(engine, seed, order);
  let read = 0,
    errors = 0;
  // The bench's Life Points at the start of the turn.
  let turn = 0,
    lifePoints = 0,
    held = new Set();
  try {
    for (let answers = 0; ; answers++) {
      if (answers === MAX_ANSWERS) {
        report.stuck.push(seed);
        break;
      }
      const step = duel.run();
      for (const text of duel.errors.slice(errors))
        if (!text.startsWith("stack traceback")) bump(report.errors, text);
      errors = duel.errors.length;
      for (const message of duel.messages.slice(read)) {
        const what = touched(message);
        if (what && reachedTarget(message, held)) report.targetsReached++;
        else if (what)
          report.benchTouched.push({ seed, turn: duel.game.turn, what });
      }
      read = duel.messages.length;
      if (step.result) {
        bump(report.endings, step.result.reason);
        for (const seat of step.result.places[0]) bump(report.firstPlace, seat);
        report.turns.push(duel.game.turn);
        break;
      }
      const benched = duel.lifePoints[duel.bench];
      if (duel.game.turn === turn && benched !== lifePoints)
        report.benchTouched.push({ seed, turn, what: "Life Points changed" });
      [turn, lifePoints] = [duel.game.turn, benched];
      held = targetedMonsters(duel);
      maybeReverse(duel, random);
      duel.respond(randomAnswer(step.prompt, random, engine.cardData));
    }
  } catch (error) {
    report.crashes.push({ seed, message: error.message });
  }
  duel.destroy();
}

const median = (values) =>
  [...values].sort((a, b) => a - b)[values.length >> 1];

for (const order of ORDERS) {
  const report = {
    endings: {},
    firstPlace: {},
    turns: [],
    crashes: [],
    stuck: [],
    errors: {},
    benchTouched: [],
    targetsReached: 0,
  };
  for (let seed = 1; seed <= DUELS; seed++) play(order, seed, report);
  const { turns, ...rest } = report;
  console.log(`\n== ${order}: ${DUELS} duels, ${turns.length} finished`);
  console.log(
    `turns min ${Math.min(...turns)}, median ${median(turns)}, max ${Math.max(...turns)}`,
  );
  console.log(rest);
}
