// Draft Onslaught turn rules (docs/online-ideas/draft-onslaught.md on the online-ideas branch), for the client and the Worker: who fights whom,
// eliminations, turn order reversal, the turn limit and instant wins. A game is a plain object that can be stored as
// JSON; every function returns a new one. Players are seats 0, 1 and 2 (A, B and C in dice order).

export const PLAYERS = 3;
export const DEFAULT_TURN_LIMIT = 66;
// Nobody can attack on turns 1 and 2 (Suggested in the document).
export const DEFAULT_ATTACK_BAN_TURNS = 2;
// Both reversal cards are usable once everyone has had a turn.
export const REVERSAL_FIRST_TURN = 3;
// Final Countdown counts 30 turns with three players, the printed 20 with two.
const COUNTDOWN_TURNS = { 3: 30, 2: 20 };

// [turn player, opponent] of each turn; both orders repeat after six.
const PATTERNS = {
  pairs: [
    [0, 1],
    [1, 0],
    [2, 1],
    [0, 2],
    [2, 0],
    [1, 2],
  ],
  circle: [
    [0, 1],
    [1, 2],
    [2, 0],
    [0, 1],
    [1, 2],
    [2, 0],
  ],
};

const SEATS = [0, 1, 2];

const livingSeats = (game) => SEATS.filter((seat) => game.alive[seat]);

// The fight the turn order gives for `turn`; `slots` maps the pattern's positions to seats.
function patternFight(order, slots, turn) {
  const pattern = PATTERNS[order];
  return pattern[(turn - 1) % pattern.length].map((slot) => slots[slot]);
}

export function createGame({
  order = "pairs",
  turnLimit = DEFAULT_TURN_LIMIT,
  attackBanTurns = DEFAULT_ATTACK_BAN_TURNS,
} = {}) {
  if (!PATTERNS[order]) throw new Error(`Unknown turn order: ${order}`);
  return {
    order,
    turnLimit,
    attackBanTurns,
    turn: 1,
    slots: [...SEATS],
    fight: patternFight(order, SEATS, 1),
    alive: [true, true, true],
    // The last turn each seat had as turn player, 0 for none yet.
    lastActed: [1, 0, 0],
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
  COUNTDOWN_TURNS[livingSeats(game).length];

export const canReverse = (game) =>
  !game.result &&
  game.turn >= REVERSAL_FIRST_TURN &&
  livingSeats(game).length === PLAYERS;

// A reversal card resolved: it takes effect at the end of this turn, and a second one cancels it.
export function reverseOrder(game) {
  if (!canReverse(game)) throw new Error("The turn order cannot be reversed");
  return { ...game, reversing: !game.reversing };
}

// The two players not taking this turn trade places in the order.
function nextSlots(game) {
  if (!game.reversing) return game.slots;
  const actor = game.fight[0];
  const [first, second] = SEATS.filter((seat) => seat !== actor);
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
      [actor] = patternFight(game.order, game.slots, turn);
      if (game.alive[actor]) break;
    }
  }
  return [actor, actor === first ? second : first];
}

export function nextFight(game) {
  if (livingSeats(game).length < PLAYERS) return duelFight(game);
  return patternFight(game.order, nextSlots(game), game.turn + 1);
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
const LONGEST_WAIT = 18;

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

// The players in `seats` are out at the same moment. The turn under way goes on without them.
export function eliminate(game, seats) {
  assertRunning(game);
  const out = seats.filter((seat) => game.alive[seat]);
  if (!out.length) return game;
  const alive = game.alive.map((living, seat) => living && !out.includes(seat));
  const next = { ...game, alive, knockouts: [...game.knockouts, out] };
  const left = livingSeats(next);
  if (left.length > 1) return next;
  return finish(next, "last-standing", left.length ? [left] : []);
}

// Exodia, Final Countdown, Destiny Board and Last Turn win against everyone.
export function winByCard(game, winner) {
  assertRunning(game);
  const others = SEATS.filter((seat) => seat !== winner);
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
