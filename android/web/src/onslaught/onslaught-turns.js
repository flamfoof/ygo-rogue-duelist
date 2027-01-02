// Draft Onslaught turn rules (docs/online-ideas/draft-onslaught.md on the online-ideas branch), for the client and the Worker: who fights whom,
// eliminations, turn order reversal, the turn limit and instant wins. A game is a plain object that can be stored as
// JSON; every function returns a new one. Players are seats 0 to 2, or 0 to 3 in a game of four (A, B, C and D in dice
// order).

// How many can play.
export const PLAYER_COUNTS = [3, 4];
export const PLAYERS = PLAYER_COUNTS[0];
export const DEFAULT_TURN_LIMITS = { 3: 66, 4: 96 };
// With fewer players left, a reversal would change nothing.
export const REVERSAL_PLAYERS = 3;
// Final Countdown counts 10 turns for each player left: the printed 20 with two.
const COUNTDOWN_TURNS_EACH = 10;

const PAIRS_OF_FOUR = [0, 2, 1, 3, 0, 1, 2, 0, 3, 2, 3, 1];
// The turn players of each order by number of players; the turns of a list repeat.
const PATTERNS = {
  // The Pairs setting: the turn player fights whoever had the turn before. Each player attacks every other equally
  // often, and is attacked equally often by a player who sat out the turn before.
  evenPairs: {
    3: [0, 1, 2, 0, 1, 0, 2, 1, 2, 0, 2, 1, 0, 2, 0, 1, 2, 1],
    4: PAIRS_OF_FOUR,
  },
  // Pairs in rooms made before 2027-01-02, whose saved duels are played again turn by turn: with three, nobody who sat
  // out ever attacked the first player.
  pairs: { 3: [0, 1, 2, 0, 2, 1], 4: PAIRS_OF_FOUR },
  // The turn player fights whoever has the turn after.
  circle: { 3: [0, 1, 2], 4: [0, 1, 2, 3] },
};

const seatsOf = (game) => game.alive.map((_, seat) => seat);

const livingSeats = (game) => seatsOf(game).filter((seat) => game.alive[seat]);

// The fight, [turn player, opponent], the turn order gives for its `turn`; `slots` maps the pattern's positions to
// seats.
function patternFight(order, slots, turn) {
  const actors = PATTERNS[order][slots.length];
  const at = (t) => slots[actors[(t - 1 + actors.length) % actors.length]];
  return [at(turn), at(order === "circle" ? turn + 1 : turn - 1)];
}

export function createGame({
  players = PLAYERS,
  order = "pairs",
  turnLimit = DEFAULT_TURN_LIMITS[players],
  // Nobody can attack before the last player's first turn (Suggested in the document).
  attackBanTurns = players - 1,
} = {}) {
  if (!PATTERNS[order]) throw new Error(`Unknown turn order: ${order}`);
  const seats = Array.from({ length: players }, (_, seat) => seat);
  return {
    order,
    turnLimit,
    attackBanTurns,
    turn: 1,
    slots: seats,
    // Turns before the turn order started: it starts anew when four become three.
    before: 0,
    fight: patternFight(order, seats, 1),
    alive: seats.map(() => true),
    // The last turn each seat had as turn player, 0 for none yet.
    lastActed: seats.map((seat) => +(seat === 0)),
    // Seats that went out, in order; players out at once share a group.
    knockouts: [],
    reversing: false,
    suddenDeath: false,
    result: null,
  };
}

export const canAttack = (game) => game.turn > game.attackBanTurns;

export const isOnBoard = (game, seat) => game.fight.includes(seat);

export const countdownTarget = (game) =>
  COUNTDOWN_TURNS_EACH * livingSeats(game).length;

// Both reversal cards are usable once everyone has had a turn.
export const canReverse = (game) =>
  !game.result &&
  game.turn >= game.alive.length &&
  livingSeats(game).length >= REVERSAL_PLAYERS;

// A reversal card resolved: it takes effect at the end of this turn, and a second one cancels it.
export function reverseOrder(game) {
  if (!canReverse(game)) throw new Error("The turn order cannot be reversed");
  return { ...game, reversing: !game.reversing };
}

// Of the players not taking this turn, the one who would be up first and the one who would be up last trade places in
// the order.
function nextSlots(game) {
  if (!game.reversing) return game.slots;
  const coming = [];
  for (
    let turn = game.turn + 1;
    coming.length < game.slots.length - 1;
    turn++
  ) {
    const [actor] = patternFight(game.order, game.slots, turn - game.before);
    if (actor !== game.fight[0] && !coming.includes(actor)) coming.push(actor);
  }
  const first = coming[0];
  const second = coming.at(-1);
  return game.slots.map((seat) => {
    if (seat === first) return second;
    return seat === second ? first : seat;
  });
}

// With two players left they take turns; the one whose own turn is longest ago goes next.
function duelFight(game) {
  const [first, second] = livingSeats(game);
  let actor = game.lastActed[first] < game.lastActed[second] ? first : second;
  if (game.lastActed[first] === game.lastActed[second]) {
    // Neither has had a turn: the first of them the turn order reaches.
    for (let turn = game.turn + 1; ; turn++) {
      [actor] = patternFight(game.order, game.slots, turn - game.before);
      if (game.alive[actor]) break;
    }
  }
  return [actor, actor === first ? second : first];
}

export function nextFight(game) {
  if (livingSeats(game).length < PLAYERS) return duelFight(game);
  return patternFight(game.order, nextSlots(game), game.turn + 1 - game.before);
}

// The next turn, without looking at the turn limit.
function advance(game) {
  const fight = nextFight(game);
  const turn = game.turn + 1;
  // Copied by hand: Array.prototype.with is missing on older Android WebViews.
  const lastActed = [...game.lastActed];
  lastActed[fight[0]] = turn;
  const slots = nextSlots(game);
  return { ...game, turn, slots, fight, lastActed, reversing: false };
}

// This turn's fight and the ones after it, if nobody goes out and nothing reverses.
export function upcomingFights(game, count) {
  const fights = [];
  for (let next = game; fights.length < count; next = advance(next))
    fights.push(next.fight);
  return fights;
}

// The turns after this one, in the order they come.
export const comingTurns = (game, count) =>
  upcomingFights(game, count + 1).slice(1);

// Far enough ahead for any wait, several reversals included.
const LONGEST_WAIT = 24;

// How many turns until `seat` takes one; 0 if they are out or the turn limit comes first.
export function turnsUntil(game, seat) {
  if (game.result || !game.alive[seat]) return 0;
  const left = game.suddenDeath ? LONGEST_WAIT : game.turnLimit - game.turn;
  const coming = comingTurns(game, Math.min(left, LONGEST_WAIT));
  return coming.findIndex(([actor]) => actor === seat) + 1;
}

// The turn number of the `count`th turn, from this one on, with `seat` on the board: when a counting card finishes.
export function turnOfBoardTurn(game, seat, count) {
  if (!game.alive[seat]) throw new Error(`Seat ${seat} is out of the game`);
  let next = game;
  for (let left = count; ; next = advance(next)) {
    if (isOnBoard(next, seat) && --left === 0) return next.turn;
  }
}

// Everyone still in shares first place unless `ranked` orders them; knockouts follow, latest first.
function finish(game, reason, ranked) {
  const places = [...ranked, ...[...game.knockouts].reverse()];
  return { ...game, result: { reason, places } };
}

function assertRunning(game) {
  if (game.result) throw new Error("The game is over");
}

// Who draws for eliminating `seat`: the player facing them. Nobody if they were sitting out, or if the opponent goes
// out at the same moment (`out` lists everyone going out together).
export function eliminationReward(game, seat, out = [seat]) {
  if (!isOnBoard(game, seat)) return null;
  const facing = game.fight.find((other) => other !== seat);
  return out.includes(facing) ? null : facing;
}

// One of four went out: the others play on in the turn order of three, whoever has waited longest first. If this turn's
// player is still in, this is that order's first turn.
function orderOfThree(game) {
  const [actor] = game.fight;
  const waiting = livingSeats(game)
    .filter((seat) => seat !== actor)
    .sort((a, b) => game.lastActed[a] - game.lastActed[b]);
  return game.alive[actor]
    ? { slots: [actor, ...waiting], before: game.turn - 1 }
    : { slots: waiting, before: game.turn };
}

// The players in `seats` are out at the same moment. The turn under way goes on without them.
export function eliminate(game, seats) {
  assertRunning(game);
  const out = seats.filter((seat) => game.alive[seat]);
  if (!out.length) return game;
  const alive = game.alive.map((living, seat) => living && !out.includes(seat));
  const next = { ...game, alive, knockouts: [...game.knockouts, out] };
  const left = livingSeats(next);
  if (left.length === PLAYERS) return { ...next, ...orderOfThree(next) };
  if (left.length > 1) return next;
  return finish(next, "last-standing", left.length ? [left] : []);
}

// Exodia, Final Countdown, Destiny Board and Last Turn win against everyone.
export function winByCard(game, winner) {
  assertRunning(game);
  const others = seatsOf(game).filter((seat) => seat !== winner);
  const result = { reason: "instant-win", places: [[winner], others] };
  return { ...game, result };
}

const lifePointsTied = (game, lifePoints) => {
  const living = livingSeats(game).map((seat) => lifePoints[seat]);
  return new Set(living).size < living.length;
};

function finishByLifePoints(game, lifePoints) {
  const ranked = livingSeats(game)
    .sort((a, b) => lifePoints[b] - lifePoints[a])
    .map((seat) => [seat]);
  return finish(game, "turn-limit", ranked);
}

export function endTurn(game, lifePoints) {
  assertRunning(game);
  if (game.turn < game.turnLimit) return advance(game);
  if (!lifePointsTied(game, lifePoints))
    return finishByLifePoints(game, lifePoints);
  return { ...advance(game), suddenDeath: true };
}

// Call after every LP change: ends sudden death as soon as the tie is broken.
export function settleLifePoints(game, lifePoints) {
  if (game.result || !game.suddenDeath) return game;
  if (lifePointsTied(game, lifePoints)) return game;
  return finishByLifePoints(game, lifePoints);
}
