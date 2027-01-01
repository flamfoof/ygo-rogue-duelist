// Draft Onslaught match scoring ("Match scoring" in docs/online-ideas/draft-onslaught.md on the online-ideas branch), for the client and the
// Worker. A game result comes from onslaught-turns.js: `places` lists groups of seats from first to last.

import { cleanActions } from "./onslaught-coins.js";

// Points for 1st, 2nd and 3rd place.
const PLACE_POINTS = [3, 2, 1];
export const MATCH_TARGET = 9;

const END_REASONS = ["last-standing", "instant-win", "turn-limit"];

// A game result as it comes over the wire ({ places, reason, actions }), seats sorted within a place so that two
// clients' copies compare equal; null if it does not place each of the three seats once.
export function cleanResult({ places, reason, actions }) {
  if (!Array.isArray(places) || !END_REASONS.includes(reason)) return null;
  if (!places.every((group) => Array.isArray(group) && group.length))
    return null;
  const listed = places.flat();
  if (listed.length !== 3 || [0, 1, 2].some((seat) => !listed.includes(seat)))
    return null;
  const counts = cleanActions(actions);
  return {
    places: places.map((group) => [...group].sort()),
    reason,
    ...(counts && { actions: counts }),
  };
}

// The result of a game that one seat forfeited (missing when it started): that seat is last on its own, whatever the
// game said about it, and scores nothing.
export function withForfeit({ places, ...result }, seat) {
  const others = places
    .map((group) => group.filter((other) => other !== seat))
    .filter((group) => group.length);
  return { ...result, places: [...others, [seat]], forfeit: seat };
}

// Points per seat. Players sharing a place get the points of the lowest position their group covers: two out at once
// with three left both get 1, the last two out at once both get 2.
export function gamePoints({ places, forfeit = null }) {
  const points = [0, 0, 0];
  let position = 0;
  for (const group of places) {
    position += group.length;
    for (const seat of group)
      points[seat] = seat === forfeit ? 0 : PLACE_POINTS[position - 1];
  }
  return points;
}

export const createMatch = () => ({
  points: [0, 0, 0],
  winners: [],
  matchesWon: [0, 0, 0],
});

// Adds a finished game. Everyone sharing the top score of MATCH_TARGET or more wins the match.
export function recordGame(match, result) {
  if (match.winners.length) throw new Error("The match is already won");
  const earned = gamePoints(result);
  const points = match.points.map((total, seat) => total + earned[seat]);
  const best = Math.max(...points);
  const winners =
    best < MATCH_TARGET
      ? []
      : [0, 1, 2].filter((seat) => points[seat] === best);
  const matchesWon = match.matchesWon.map(
    (won, seat) => won + (winners.includes(seat) ? 1 : 0),
  );
  return { points, winners, matchesWon };
}

// The players continue after a won match: points start again from 0.
export function playOn(match) {
  if (!match.winners.length) throw new Error("The match is not won yet");
  return { ...createMatch(), matchesWon: match.matchesWon };
}
