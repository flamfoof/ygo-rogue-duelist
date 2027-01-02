// Draft Onslaught rooms (three or four seats), the parts of the room rules that do not touch storage or sockets: host settings,
// the server's dice, the first fight, finishing places, scoring and the pick order. collector.mjs DraftRegistry keeps
// the room; hub.mjs runs the duel. Every seat number here is a room seat (join order). The duel's own seats are in
// dice order: room.onslaught.order[game seat] = room seat.
import {
  createGame,
  DEFAULT_TURN_LIMITS,
  PLAYER_COUNTS,
  PLAYERS,
} from "../../android/web/src/onslaught/onslaught-turns.js";
import {
  createMatch,
  playOn,
  recordGame,
  withForfeit,
} from "../../android/web/src/onslaught/onslaught-scoring.js";
import {
  onslaughtDeckErrors,
  usablePool,
  withoutOwnCards,
} from "../../android/web/src/onslaught/onslaught-cards.js";
import {
  autoDraftDeck,
  validateDraftDeck,
} from "../../android/web/src/collector/collector-rules.js";
import hourfae from "../../assets/data/hourfae-cards.json" with { type: "json" };
import shadowRelics from "../../assets/data/onslaught-shadow-relics.json" with { type: "json" };
import { MIDNIGHT_PACKS, RANDOM_PACK } from "./draft-pool.mjs";
import { TURN_TIME } from "./hub.mjs";
import { INCOMPATIBLE_RELICS } from "../../android/web/src/onslaught/onslaught-incompatible-list.js";
import { startingLists } from "./onslaught-bans.mjs";
import { restartHexes, scoreHexes, startHexes } from "./onslaught-hex.mjs";
import { createHex } from "../../android/web/src/onslaught/onslaught-hex.js";

// Draft protocol a client needs to host or join: another for rooms of four.
export const ONSLAUGHT_PROTOCOL = 10;
export const ONSLAUGHT_FOUR_PROTOCOL = 12;
export const onslaughtProtocol = ({ size }) =>
  size > PLAYERS ? ONSLAUGHT_FOUR_PROTOCOL : ONSLAUGHT_PROTOCOL;
// Packs and relics on each Draft Screen: two more than players.
const EXTRA_OFFERS = 2;
// How often a booster holds one of the mode's own cards, how many the Midnight boosters always hold, and the cards.
const HOURFAE_CHANCE = 1 / 3;
const SURE_HOURFAE = {
  ...Object.fromEntries(MIDNIGHT_PACKS.map((id) => [id, 1])),
  [hourfae.pack.id]: hourfae.pack.own_cards,
};
const HOURFAE = hourfae.cards;
// "pairs" is what game versions before the evenPairs order ask for.
const TURN_ORDERS = ["evenPairs", "pairs", "circle"];
// What happens between games: draft picks, or the shop (onslaught-shop.mjs).
const BETWEEN_GAMES = ["picks", "shop"];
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
const seatsOf = ({ size }) => Array.from({ length: size }, (_, seat) => seat);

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

// Its owner takes the first seat.
const FIRST_SEAT_RELIC = "cursed_premature_triumph";

// The changed shadow relics' texts: as held, and without the drawback.
const RELIC_TEXTS = Object.fromEntries(
  Object.entries(shadowRelics)
    .filter(([, { text, clean }]) => text || clean)
    .map(([key, { text, clean }]) => [key, { text, clean }]),
);

// Relics an Onslaught room never offers.
export const EXCLUDED_RELICS = INCOMPATIBLE_RELICS.map(({ id }) => id);

// Room fields for a new room from the host request. Throws what the host is told.
export function onslaughtHost(v, protocol, loop) {
  const size = PLAYER_COUNTS.includes(v.size) ? v.size : PLAYERS;
  if (v.net !== 3 || protocol < onslaughtProtocol({ size }) || !loop)
    throw Error("Draft Onslaught needs a newer game. Update or refresh.");
  if (v.starterRelics === true)
    throw Error("Draft Onslaught is played without starter relics.");
  return {
    size,
    ...(v.noRelics === true ? { noRelics: true } : {}),
    relicOffer: size + EXTRA_OFFERS,
    packOffer: size + EXTRA_OFFERS,
    score: createMatch(size).points,
    onslaught: {
      shadow: v.shadow === true && v.noRelics !== true,
      // What the changed relics say (onslaught-relic-words.js).
      relicTexts: RELIC_TEXTS,
      turnOrder: TURN_ORDERS.includes(v.turnOrder) ? v.turnOrder : "pairs",
      turnLimit:
        Number.isInteger(v.turnLimit) &&
        v.turnLimit >= MIN_TURN_LIMIT &&
        v.turnLimit <= MAX_TURN_LIMIT
          ? v.turnLimit
          : DEFAULT_TURN_LIMITS[size],
      turnTime: TURN_TIMES.includes(v.turnTime) ? v.turnTime : TURN_TIME,
      between: BETWEEN_GAMES.includes(v.between) ? v.between : BETWEEN_GAMES[0],
      // Banned and limited cards (onslaught-lists.js). The shop adds more.
      lists: startingLists(),
      match: createMatch(size),
      ...(v.hex === true ? { hex: createHex() } : {}),
    },
  };
}

export function dropUnusedSettings(room) {
  for (const setting of UNUSED_SETTINGS) delete room[setting];
}

// Rolls the dice for a new duel. A missing player forfeits it: they take the last seat, which sits out the first
// turns, so turn 1 is between present players.
export function seatDuel(room) {
  const dice = [],
    forfeit = room.missing?.length === 1 ? room.missing[0] : null,
    present = seatsOf(room).filter((seat) => seat !== forfeit),
    first = present.filter((seat) =>
      room.relics?.[seat]?.includes(FIRST_SEAT_RELIC),
    ),
    rest = present.filter((seat) => !first.includes(seat)),
    // Each group rolls among itself, so owners of the relic come before everyone else.
    order = [first, rest].flatMap((group) => rollOrder(group, die, dice));
  if (forfeit !== null) order.push(forfeit);
  Object.assign(room.onslaught, { order, dice, forfeit });
  startHexes(room);
}

// A started match with no duel running: the next one waits for offline players and goes on without missing ones.
export const betweenDuels = (room) =>
  room.game > 0 &&
  ["picking", "shopping", "midpoint", "drafting"].includes(room.phase);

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

// Draft picks nobody is there to take are skipped, not made. With more players missing nothing is skipped: no duel can
// start, so the picks wait with it.
export function skipMissingPicks(room) {
  if (room.missing?.length !== 1) return;
  for (;;) {
    const seat = room.pickOrder.find((other) => !room.picks[other]);
    if (seat === undefined || seat !== room.missing[0]) return;
    room.picks[seat] = { skipped: true };
  }
}

// Whether the next duel can start: every player is ready or missing, nobody is offline with time left, and at most
// one is missing.
export function readyToDuel(room) {
  const missing = room.missing ?? [];
  return (
    room.players.length === room.size &&
    missing.length < 2 &&
    seatsOf(room).every(
      (seat) => room.ready?.[seat] || missing.includes(seat),
    ) &&
    (room.offline ?? []).every((seat) => missing.includes(seat))
  );
}

// The room seats of the duel's first turn: [turn player, opponent].
export function firstFight({ order, turnOrder }) {
  return createGame({ players: order.length, order: turnOrder }).fight.map(
    (slot) => order[slot],
  );
}

// Adds a finished duel to the room's match. True when the match is decided.
export function scoreDuel(room, result) {
  const state = room.onslaught;
  const scored =
    state.forfeit == null ? result : withForfeit(result, state.forfeit);
  state.match = recordGame(state.match, scored);
  state.places = scored.places;
  room.score = [...state.match.points];
  scoreHexes(room);
  return state.match.winners.length > 0;
}

// Last place picks first and first place last; players sharing a place roll for it.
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
  room.onslaught.matchStart = room.games.length;
  room.score = [...room.onslaught.match.points];
  restartHexes(room);
}

const randomShare = () =>
  crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

// The boosters with the last commons of some swapped for Hourfae cards the player does not have yet (more than 1 copy
// cannot be played). packIds: the pack of each booster, if it can be a Midnight one. Random Packs, which the clients
// build, are empty here and stay as they are.
export function addHourfae(
  boosters,
  pool,
  { packIds = [], random = randomShare } = {},
) {
  const missing = HOURFAE.map((card) => card.id).filter(
    (id) => !pool.includes(id),
  );
  return boosters.map((booster, i) => {
    if (!booster.length) return booster;
    const wanted =
      SURE_HOURFAE[packIds[i]] ?? (random() < HOURFAE_CHANCE ? 1 : 0);
    const added = [];
    while (added.length < wanted && missing.length)
      added.push(...missing.splice(Math.floor(random() * missing.length), 1));
    return [...booster.slice(0, booster.length - added.length), ...added];
  });
}

// A Draft Screen's packs with one of them swapped for a Midnight pack. Rooms of Random Packs only keep theirs.
export function offerMidnightPack(packs, random = randomShare) {
  if (packs.every((id) => id === RANDOM_PACK)) return packs;
  const pickOf = (items) => items[Math.floor(random() * items.length)];
  return packs.with(pickOf([...packs.keys()]), pickOf(MIDNIGHT_PACKS));
}

// The first boosters were dealt before the player chose a room: puts Hourfae cards in them as the draft starts.
export function startHourfaeDraft(player) {
  const signatures = player.pool.slice(
    0,
    player.pool.length - player.packs.flat().length,
  );
  player.packs = addHourfae(player.packs, player.pool);
  player.pool = [...signatures, ...player.packs.flat()];
}

// Before entering another room: the cards of an earlier three-seat draft stay behind.
export function leaveHourfaeBehind(player) {
  player.pool = withoutOwnCards(player.pool, HOURFAE);
  player.packs = player.packs?.map((pack) => withoutOwnCards(pack, HOURFAE));
}

// Problems with a Deck in a three-seat room; the arguments are validateDraftDeck's.
export const onslaughtDeckProblems = (deck, pool, cards, ...rules) => [
  ...validateDraftDeck(deck, pool, [...cards, ...HOURFAE], ...rules),
  ...onslaughtDeckErrors(deck, HOURFAE),
];

// autoDraftDeck for a three-seat room.
export const autoOnslaughtDeck = (deck, pool, cards, ...rules) =>
  autoDraftDeck(
    deck,
    usablePool(deck, pool, HOURFAE),
    [...cards, ...HOURFAE],
    ...rules,
  );
