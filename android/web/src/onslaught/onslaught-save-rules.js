// Rules of pausing and saving a Draft Onslaught match, shared by the rooms Worker and the client.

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
    return [...room.players.keys()].filter((seat) => !room.saved.back[seat]);
  return room.game > 0 && BETWEEN_DUELS.includes(room.phase)
    ? (room.missing ?? [])
    : [];
}

// Everyone who has to agree before `seat` changes hands: the others.
export const seatVoters = (room, seat) =>
  [...room.players.keys()].filter((other) => other !== seat);
