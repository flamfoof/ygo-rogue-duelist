// The midpoint reward of a Draft Onslaught match (room setting "Shadow relics"): after game 2 everyone takes a shadow
// relic. Last place takes one without its drawback, or skips; the others must take one with it.
import { gamePoints } from "../../android/web/src/onslaught/onslaught-scoring.js";
import shadowRelics from "../../assets/data/onslaught-shadow-relics.json" with { type: "json" };

// The relics this mode offers here, with what was changed for it. A relic with `drop` has a drawback that can be left
// off (draft_relics.onslaught_setup).
export const SHADOW_RELICS = shadowRelics;

const OFFERED = 3;
const AFTER_GAMES = 2;
const SKIP = -1;

// Fewest points; a tie goes to whoever finished lower in the last game, and if that is tied too, to all of them.
export function lastPlaces(points, gamePointsEarned) {
  const lowest = (seats, value) => {
    const least = Math.min(...seats.map((seat) => value[seat]));
    return seats.filter((seat) => value[seat] === least);
  };
  return lowest(lowest([...points.keys()], points), gamePointsEarned);
}

export const midpointDue = (room) =>
  !!room.onslaught.shadow &&
  !room.noRelics &&
  room.games.length - (room.onslaught.matchStart || 0) === AFTER_GAMES;

const draw = (keys, count) => {
  const left = [...keys];
  return Array.from({ length: count }, () => {
    const share = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
    return left.splice(Math.floor(share * left.length), 1)[0];
  });
};

export function openMidpoint(room) {
  const last = lastPlaces(
    room.onslaught.match.points,
    gamePoints(room.games.at(-1)),
  );
  const seats = [...room.players.keys()];
  const offers = seats.map((seat) =>
    draw(
      Object.keys(SHADOW_RELICS).filter(
        (key) =>
          !room.relics[seat].includes(key) &&
          (!last.includes(seat) || SHADOW_RELICS[key].drop),
      ),
      OFFERED,
    ),
  );
  room.onslaught.clean ??= seats.map(() => []);
  room.onslaught.midpoint = {
    offers,
    last,
    picks: seats.map(() => null),
  };
  room.phase = "midpoint";
}

// Takes `seat`'s choice (an offer's index, or SKIP for last place). Returns whether everyone has chosen.
export function pickMidpoint(room, seat, index) {
  const { midpoint, clean } = room.onslaught;
  if (room.phase !== "midpoint" || midpoint.picks[seat] !== null)
    throw Error("There is no shadow relic for you to choose.");
  const free = midpoint.last.includes(seat);
  const key = midpoint.offers[seat][index];
  if (!key && !(free && index === SKIP))
    throw Error("Choose one of your shadow relics.");
  midpoint.picks[seat] = key ? index : SKIP;
  if (key) {
    room.relics[seat].push(key);
    if (free) clean[seat].push(key);
  }
  return midpoint.picks.every((pick) => pick !== null);
}

const randomShare = () =>
  crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

// What happens to a seat that does not choose: last place skips, the others get a random one of their offers.
function chooseFor(room, seat, random) {
  const { last, offers } = room.onslaught.midpoint;
  const index = last.includes(seat)
    ? SKIP
    : Math.floor(random() * offers[seat].length);
  return pickMidpoint(room, seat, index);
}

const stillChoosing = (room, seats) =>
  seats.filter((seat) => room.onslaught.midpoint.picks[seat] === null);

// Chooses for the players who are missing. Returns whether everyone has now chosen.
export function pickForMissing(room, random = randomShare) {
  let done = false;
  for (const seat of stillChoosing(room, room.missing || []))
    done = chooseFor(room, seat, random);
  return done;
}

// The pick timer ran out.
export function timeUpMidpoint(room, random = randomShare) {
  for (const seat of stillChoosing(room, [...room.players.keys()]))
    chooseFor(room, seat, random);
}
