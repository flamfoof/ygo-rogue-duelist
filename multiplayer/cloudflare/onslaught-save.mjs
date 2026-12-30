// Pausing and saving Draft Onslaught rooms (design: docs/online-ideas/draft-onslaught.md, "Pausing and saving"): the
// registry's side. A saved room has phase "saved" and room.saved = {at, from: the phase to return to, back: who pressed
// Continue, versions: their game versions}. Its match hub keeps the duel's answer log meanwhile (onslaught-save-hub.mjs),
// which also collects the save votes. collector.mjs DraftRegistry keeps the room and calls in here.
import {
  emptySeats,
  SAVABLE_PHASES,
  seatVoters,
} from "../../android/web/src/onslaught/onslaught-save-rules.js";
import { PLAYERS } from "../../android/web/src/onslaught/onslaught-turns.js";
import { SHOP_TIME } from "./onslaught-shop.mjs";

// Requests of a three-player room that are about saving.
export const SAVE_OPS = new Set(["resume", "seat-vote"]);

const perSeat = (value) => Array(PLAYERS).fill(value);

// Closes the room until all three continue. Timers and away marks start over then.
function saveRoom(room, now = Date.now()) {
  if (!SAVABLE_PHASES.includes(room.phase)) return;
  room.saved = {
    at: now,
    from: room.phase,
    back: perSeat(false),
    versions: perSeat(null),
  };
  room.phase = "saved";
  for (const field of ["offline", "missing", "left", "draftUntil", "pickUntil"])
    delete room[field];
  delete room.claim;
}

// Goes on once all three are back on one game version. After a game update a half-played duel starts again from its
// first turn with the same Decks.
function resumeRoom(registry, room) {
  const { back, versions, from } = room.saved;
  if (!back.every(Boolean) || new Set(versions).size !== 1) return;
  const updated = versions[0] !== room.version;
  room.version = versions[0];
  room.phase = from;
  delete room.saved;
  delete room.claim;
  if (from === "picking" || from === "midpoint") registry.pickClock(room);
  else if (from === "shopping")
    room.onslaught.shop.until = Date.now() + SHOP_TIME;
  else if (from === "drafting") registry.deckClock(room);
  else if (updated) registry.beginDuel(room);
}

export const isSaveReport = (room, { type }) =>
  !!room.onslaught &&
  (type === "save" ||
    type === "resume" ||
    (room.phase === "saved" && type !== "away"));

// The match hub's reports: everyone connected agreed to save, or all three are connected to a saved room. A saved room
// takes no other report.
export async function takeSaveReport(registry, room, { type }) {
  if (type === "save") saveRoom(room);
  else if (type === "resume" && room.phase === "saved")
    resumeRoom(registry, room);
  else return registry.reply({ ok: true });
  await registry.persist();
  registry.notifyHub(room);
  return registry.reply({ ok: true });
}

// Whether a player joining by code asks for an empty seat instead of a free one.
export const takesSeat = (room, player) =>
  !!room?.onslaught &&
  !room.players.includes(player.id) &&
  emptySeats(room).length > 0;

// A player with the room code asks for an empty seat. A newer request replaces an older one.
export function claimSeat(room, player, version) {
  if (room.phase !== "saved" && room.version !== version)
    throw Error(
      `This room is on version ${room.version} of the game. Update or refresh the game to join it.`,
    );
  room.claim = {
    id: player.id,
    name: player.name,
    version,
    votes: perSeat(null),
  };
  player.claim = room.code;
}

// For the asking player's replies: the request still waiting for the two others, or nothing.
export function pendingClaim(rooms, player) {
  const code = player.claim;
  return !player.room && code && rooms[code]?.claim?.id === player.id
    ? { claim: { code } }
    : {};
}

// The new player gets everything the seat had: card pool, Deck, packs, coins and character.
function giveSeat(registry, room, seat) {
  const { claim } = room,
    players = registry.data.players,
    before = players[room.players[seat]],
    after = players[claim.id];
  if (!after) throw Error("That player has left.");
  const { id, token, created, sleeve, shiny } = after;
  players[claim.id] = {
    ...structuredClone(before),
    id,
    token,
    created,
    sleeve,
    shiny,
    history: [],
    room: room.code,
  };
  before.room = null;
  room.players[seat] = claim.id;
  // Tells the match hub to start this seat's reconnect time over.
  room.taken ??= perSeat(0);
  room.taken[seat]++;
  room.seen[seat] = Date.now();
  if (room.saved) {
    room.saved.back[seat] = true;
    room.saved.versions[seat] = claim.version;
  } else room.missing = room.missing.filter((other) => other !== seat);
  delete room.claim;
}

// A member's answer to the request: {seat, agree}. Both others agreeing hands the seat over.
function voteSeat(registry, room, voter, { seat, agree }) {
  if (!room.claim) throw Error("Nobody is asking for a seat.");
  if (!agree) {
    delete room.claim;
    return;
  }
  if (!emptySeats(room).includes(seat) || seat === voter)
    throw Error("That seat is not empty.");
  room.claim.votes[voter] = seat;
  if (seatVoters(seat).every((other) => room.claim.votes[other] === seat))
    giveSeat(registry, room, seat);
}

// One of SAVE_OPS from the player in `seat`, on the game `version` they run.
export function saveOp(registry, room, seat, { op, body, version }) {
  if (op === "seat-vote") voteSeat(registry, room, seat, body);
  else if (room.phase === "saved") {
    room.saved.back[seat] = true;
    room.saved.versions[seat] = version;
  }
}
