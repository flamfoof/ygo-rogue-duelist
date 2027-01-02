// Rotating 1v1 Draft rooms (three or four seats), the parts of the room rules that do not touch storage or sockets.
// collector.mjs DraftRegistry keeps the room and rotating-hub.mjs says what its match hub does differently.
// Whose duel it is and the scoring: android/web/src/draft/rotating-rules.js.
import {
  ROTATING_FOUR_PROTOCOL,
  createRotation,
  currentPair,
  duelsToWin,
  firstSide,
  nextCycle,
} from "../../android/web/src/draft/rotating-rules.js";
import { rollOrder } from "./onslaught-room.mjs";

// Draft protocol a client needs to host or join a three-player room.
export const ROTATING_PROTOCOL = 11;
export const rotatingProtocol = (players) =>
  players === 4 ? ROTATING_FOUR_PROTOCOL : ROTATING_PROTOCOL;
// Duel requests a rotating room takes only through its match hub.
export const ROTATING_HUB_OPS = new Set(["response", "result", "clock"]);
// Draft Duels settings that mean nothing here: one cycle decides the match, and turn time costs the duel only.
const UNUSED_SETTINGS = ["wins", "timeoutDuel"];

// Turns a new Draft room into a rotating one. Throws what the host is told.
export function rotatingHost(room, { net, size }, protocol) {
  if (net !== 3 || protocol < rotatingProtocol(size) || !room.loop)
    throw Error("Rotating 1v1 needs a newer game. Update or refresh.");
  for (const setting of UNUSED_SETTINGS) delete room[setting];
  Object.assign(room, {
    size,
    score: Array(size).fill(0),
    target: duelsToWin(size),
    rotating: createRotation(size),
  });
}

// Sets up the next duel of the rotation: a new cycle when the last one is over, and who goes first.
export function seatRotatingDuel(room) {
  if (room.rotating.over) room.rotating = nextCycle(room.rotating);
  room.score = [...room.rotating.wins];
  room.first = firstSide(room.rotating);
  room.actor = currentPair(room.rotating)[room.first];
}

// The place in the pair of a player who gives up the duel.
export function duelistSide(room, seat) {
  const side = currentPair(room.rotating).indexOf(seat);
  if (side < 0) throw Error("You are watching this duel.");
  return side;
}

// Fewest wins in the cycle picks first; players with as many wins roll for it.
export function rotatingPickOrder({ wins }) {
  const order = [];
  const seats = [...wins.keys()];
  for (let won = 0; won <= duelsToWin(wins.length); won++)
    order.push(...rollOrder(seats.filter((seat) => wins[seat] === won)));
  return order;
}
