// The midpoint reward of a three-player match (room setting "Shadow relics"): after game 2 everyone takes a shadow
// relic. Last place takes one without its drawback, or skips; the other two must take one with it.
import { gamePoints } from "../../android/web/src/onslaught/onslaught-scoring.js";
import shadowRelics from "../../assets/data/onslaught-shadow-relics.json" with { type: "json" };

// The relics this mode offers here, with what was changed for it. A relic with `drop` has a drawback that can be left
// off (draft_relics.onslaught_setup).
export const SHADOW_RELICS = shadowRelics;

const OFFERED = 3;
const AFTER_GAMES = 2;
const SEATS = [0, 1, 2];
const SKIP = -1;

// Fewest points; a tie goes to whoever finished lower in the last game, and if that is tied too, to all of them.
export function lastPlaces(points, gamePointsEarned) {
  const lowest = (seats, value) => {
    const least = Math.min(...seats.map((seat) => value[seat]));
    return seats.filter((seat) => value[seat] === least);
  };
  return lowest(lowest(SEATS, points), gamePointsEarned);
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
  const offers = SEATS.map((seat) =>
    draw(
      Object.keys(SHADOW_RELICS).filter(
        (key) =>
          !room.relics[seat].includes(key) &&
          (!last.includes(seat) || SHADOW_RELICS[key].drop),
      ),
      OFFERED,
    ),
  );
  // What the screen says where the relic's own text does not: changed relics and no-drawback versions.
  const texts = offers.map((offer, seat) =>
    offer.map((key) => {
      const { text, clean } = SHADOW_RELICS[key];
      return {
        text: (last.includes(seat) ? clean : text) ?? null,
        changed: !!text || last.includes(seat),
      };
    }),
  );
  room.onslaught.clean ??= SEATS.map(() => []);
  room.onslaught.midpoint = {
    offers,
    texts,
    last,
    picks: SEATS.map(() => null),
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

// A player who is missing takes their first offer, so the match goes on. Returns whether everyone has chosen.
export function pickForMissing(room) {
  let done = false;
  for (const seat of room.missing || [])
    if (room.onslaught.midpoint.picks[seat] === null)
      done = pickMidpoint(room, seat, 0);
  return done;
}
