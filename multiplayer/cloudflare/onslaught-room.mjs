// Draft Onslaught rooms (three seats), the parts of the room rules that do not touch storage or sockets: host settings,
// the server's dice, the first fight, finishing places, scoring and the pick order. collector.mjs DraftRegistry keeps
// the room; hub.mjs runs the duel. Every seat number here is a room seat (join order). The duel's own seats are in
// dice order: room.onslaught.order[game seat] = room seat.
import {
  createGame,
  DEFAULT_TURN_LIMIT,
  PLAYERS,
} from "../../android/web/src/onslaught/onslaught-turns.js";
import {
  createMatch,
  playOn,
  recordGame,
  withForfeit,
} from "../../android/web/src/onslaught/onslaught-scoring.js";
import { TURN_TIME } from "./hub.mjs";

// Draft protocol a client needs to host or join.
export const ONSLAUGHT_PROTOCOL = 10;
// Packs on each Draft Screen, as in 2v2.
const PACK_OFFER = 5;
const TURN_ORDERS = ["pairs", "circle"];
const MIN_TURN_LIMIT = 6,
  MAX_TURN_LIMIT = 600;
const TURN_TIMES = [60000, 120000, TURN_TIME, 300000, 600000];
// Draft Duels settings that mean nothing here: the turn limit, timeouts and match length follow Onslaught's rules.
const UNUSED_SETTINGS = [
  "turnLimit",
  "timeoutDuel",
  "wins",
  "relicOffer",
  "noFusions",
  "relicRounds",
];

const die = () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 6);
const seats = () => Array.from({ length: PLAYERS }, (_, seat) => seat);

// Seats from the highest roll to the lowest; tied seats roll again among themselves. `log` collects every roll.
export function rollOrder(rolling, roll = die, log = []) {
  if (rolling.length < 2) return [...rolling];
  const rolls = rolling.map(() => roll());
  log.push({ seats: [...rolling], rolls });
  return [...new Set(rolls)]
    .sort((a, b) => b - a)
    .flatMap((value) =>
      rollOrder(
        rolling.filter((_, i) => rolls[i] === value),
        roll,
        log,
      ),
    );
}

// Room fields for a new three-seat room from the host request. Throws what the host is told.
export function onslaughtHost(v, protocol, loop) {
  if (v.net !== 3 || protocol < ONSLAUGHT_PROTOCOL || !loop)
    throw Error("Draft Onslaught needs a newer game. Update or refresh.");
  if (v.noRelics !== true || v.starterRelics === true)
    throw Error(
      "Draft Onslaught is played without relics for now. Turn on No relics.",
    );
  return {
    size: PLAYERS,
    noRelics: true,
    packOffer: PACK_OFFER,
    score: createMatch().points,
    onslaught: {
      turnOrder: TURN_ORDERS.includes(v.turnOrder) ? v.turnOrder : "pairs",
      turnLimit:
        Number.isInteger(v.turnLimit) &&
        v.turnLimit >= MIN_TURN_LIMIT &&
        v.turnLimit <= MAX_TURN_LIMIT
          ? v.turnLimit
          : DEFAULT_TURN_LIMIT,
      turnTime: TURN_TIMES.includes(v.turnTime) ? v.turnTime : TURN_TIME,
      match: createMatch(),
    },
  };
}

export function dropUnusedSettings(room) {
  for (const setting of UNUSED_SETTINGS) delete room[setting];
}

// Rolls the dice for a new duel. A missing player forfeits it: they take the last seat, which sits out the first
// turns, so turn 1 is between the two present players.
export function seatDuel(room) {
  const dice = [],
    forfeit = room.missing?.length === 1 ? room.missing[0] : null,
    present = seats().filter((seat) => seat !== forfeit),
    order = rollOrder(present, die, dice);
  if (forfeit !== null) order.push(forfeit);
  Object.assign(room.onslaught, { order, dice, forfeit });
}

// A started match with no duel running: the next one waits for offline players and goes on without missing ones.
export const betweenDuels = (room) =>
  room.game > 0 && (room.phase === "picking" || room.phase === "drafting");

// room.offline: seats the hub lost; room.missing: those whose offline time is used up. Only a request the hub's report
// predates proves a player is away.
export function markAway(room, { offline, gone, at }) {
  const away = (seat) => !(room.seen[seat] > at);
  room.offline = offline.filter(away);
  room.missing = gone.filter(away);
}

// The player is back. True if they were marked away.
export function markBack(room, seat) {
  const marked = !!(
    room.offline?.includes(seat) || room.missing?.includes(seat)
  );
  if (marked) {
    room.offline = room.offline.filter((other) => other !== seat);
    room.missing = room.missing.filter((other) => other !== seat);
  }
  return marked;
}

// Draft picks nobody is there to take are skipped, not made. With two players missing nothing is skipped: no duel can
// start, so the picks wait with it.
export function skipMissingPicks(room) {
  if (room.missing?.length !== 1) return;
  for (;;) {
    const seat = room.pickOrder.find((other) => !room.picks[other]);
    if (seat === undefined || seat !== room.missing[0]) return;
    room.picks[seat] = { skipped: true };
  }
}

// Whether the next duel can start: every player is ready or missing, nobody is offline with time left, and at least two
// are there to play it.
export function readyToDuel(room) {
  const missing = room.missing ?? [];
  return (
    room.players.length === PLAYERS &&
    missing.length < 2 &&
    seats().every((seat) => room.ready?.[seat] || missing.includes(seat)) &&
    (room.offline ?? []).every((seat) => missing.includes(seat))
  );
}

// The room seats of the duel's first turn: [turn player, opponent].
export function firstFight({ order, turnOrder }) {
  return createGame({ order: turnOrder }).fight.map((slot) => order[slot]);
}

// Adds a finished duel to the room's match. True when the match is decided.
export function scoreDuel(room, result) {
  const state = room.onslaught;
  const scored =
    state.forfeit == null ? result : withForfeit(result, state.forfeit);
  state.match = recordGame(state.match, scored);
  state.places = scored.places;
  room.score = [...state.match.points];
  return state.match.winners.length > 0;
}

// Last place picks first, then second, then first; players sharing a place roll for it.
export function nextPickOrder(state) {
  const dice = [];
  const order = [...state.places]
    .reverse()
    .flatMap((group) => rollOrder(group, die, dice));
  state.pickDice = dice;
  return order;
}

// Everyone agreed to play on: the points start again.
export function restartMatch(room) {
  room.onslaught.match = playOn(room.onslaught.match);
  room.score = [...room.onslaught.match.points];
}
