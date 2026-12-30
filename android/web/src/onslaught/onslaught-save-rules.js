// Rules of pausing and saving a three-player match, shared by the rooms Worker and the client.
import { PLAYERS } from "./onslaught-turns.js";

const SEATS = Array.from({ length: PLAYERS }, (_, seat) => seat);
const DAY_MS = 86400000;

// How long a saved match is kept after its last activity.
export const SAVE_KEEP_MS = 30 * DAY_MS;
// Room phases a match can be saved in. A decided match is over, and a lobby has nothing to save.
export const SAVABLE_PHASES = [
  "duel",
  "picking",
  "midpoint",
  "shopping",
  "drafting",
];
const BETWEEN_DUELS = ["picking", "midpoint", "shopping", "drafting"];

// The seats a player joining with the room code may be given: in a saved match those not back yet, between duels those
// whose offline time is used up.
export function emptySeats(room) {
  if (room.phase === "saved")
    return SEATS.filter((seat) => !room.saved.back[seat]);
  return room.game > 0 && BETWEEN_DUELS.includes(room.phase)
    ? (room.missing ?? [])
    : [];
}

// Everyone who has to agree before `seat` changes hands: the two others.
export const seatVoters = (seat) => SEATS.filter((other) => other !== seat);
