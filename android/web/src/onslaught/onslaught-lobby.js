// Markup for the screens around a three-player duel: the Host window's rows, the lobby seats, the points strip and the
// screen after a match is decided. draft-ui.js calls these for rooms with room.onslaught.
import { esc } from "../survey/survey-common.js";
import { MATCH_TARGET } from "./onslaught-scoring.js";
import { DEFAULT_TURN_LIMIT } from "./onslaught-turns.js";

const SEATS = [0, 1, 2];
const MINUTE_MS = 60000;
const DEFAULT_TURN_TIME = 3 * MINUTE_MS;

export const ONSLAUGHT_HOST_SETTINGS = Object.freeze({
  onslaughtOrder: "pairs",
  onslaughtLimit: DEFAULT_TURN_LIMIT,
  onslaughtTime: DEFAULT_TURN_TIME,
});

// [key, label, options], as draft-ui.js HOST_ROWS. The turn limits are multiples of 6.
export const ONSLAUGHT_HOST_ROWS = [
  [
    "onslaughtOrder",
    "Turn order",
    [
      ["pairs", "Pairs"],
      ["circle", "Circle"],
    ],
  ],
  [
    "onslaughtLimit",
    "Turn limit",
    [30, 48, DEFAULT_TURN_LIMIT, 90].map((n) => [n, `${n} turns`]),
  ],
  [
    "onslaughtTime",
    "Time per turn",
    [1, 2, 3, 5, 10].map((n) => [n * MINUTE_MS, `${n} min`]),
  ],
];

export const ONSLAUGHT_HOST_NOTE = `<p class="draft-host-note">Three players, one duel at a time: two fight while one sits out. First to ${MATCH_TARGET} points wins the match. Relics are off in this version.</p>`;

// The host request's fields for a three-player room.
export const onslaughtHostBody = (settings) => ({
  size: SEATS.length,
  noRelics: true,
  turnOrder: settings.onslaughtOrder,
  turnLimit: settings.onslaughtLimit,
  turnTime: settings.onslaughtTime,
});

const ORDER_NAMES = { pairs: "Pairs", circle: "Circle" };

// The room's rules in one line.
export function onslaughtRulesLine({ turnOrder, turnLimit, turnTime }) {
  return `${ORDER_NAMES[turnOrder]} turn order · ${turnLimit} turns · ${turnTime / MINUTE_MS} min per turn · First to ${MATCH_TARGET} points · No relics`;
}

// A player's name, with the seat when another player has the same character (and so, by default, the same name).
export function seatName(room, seat) {
  const { character, name = "" } = room.players[seat] || {};
  const twin = room.players.some(
    (other, i) => i !== seat && other?.character === character,
  );
  return twin ? `${name} (P${seat + 1})` : name;
}

export const matchesWonText = (won) =>
  won ? ` · ${won} ${won === 1 ? "match" : "matches"} won` : "";

export function onslaughtSeats(room, content, state) {
  const { points, matchesWon } = room.onslaught.match;
  return threeSeats(
    room,
    content,
    state,
    (seat) => `${points[seat]} points${matchesWonText(matchesWon[seat])}`,
  );
}

// The three seats of a lobby. `state(seat)` is the Ready / Building deck line, `record(seat)` how they stand once
// duels have been played.
export function threeSeats(room, content, state, record) {
  const seats = SEATS.map((seat) => {
    const player = room.players[seat],
      character = player && content.characters[player.character];
    if (!player)
      return `<div class="tag-player-portrait onslaught-seat tag-empty"><strong>Waiting for a player</strong><small></small></div>`;
    return `<div class="tag-player-portrait onslaught-seat p${seat + 1}"><img src="assets/${esc(character.sprite)}" alt="${esc(character.name)}"><strong>${esc(seatName(room, seat))}</strong>${state(seat)}${room.game > 0 ? `<small>${record(seat)}</small>` : ""}</div>`;
  }).join("");
  return `<div class="tag-room-players onslaught-seats">${seats}</div>`;
}

// Everyone's points, best first, with the finishing place of the last duel.
export function onslaughtStanding(room, me) {
  const { points } = room.onslaught.match,
    places = room.onslaught.places || [],
    place = (seat) => places.findIndex((group) => group.includes(seat)) + 1,
    ordinal = ["", "1st", "2nd", "3rd"];
  const rows = SEATS.toSorted((a, b) => points[b] - points[a]).map(
    (seat) =>
      `<li class="onslaught-player p${seat + 1}${seat === me ? " mine" : ""}"><b>${esc(seatName(room, seat))}</b><span>${points[seat]} / ${MATCH_TARGET}</span>${place(seat) ? `<small>${ordinal[place(seat)]} last duel</small>` : ""}</li>`,
  );
  return `<ol class="onslaught-standing">${rows.join("")}</ol>`;
}

export function onslaughtDecidedMarkup(room, me, standing, button, connected) {
  const { winners } = room.onslaught.match,
    names = winners.map((seat) => esc(seatName(room, seat))).join(" and ");
  return decidedMarkup(room, me, {
    won: winners.includes(me),
    standing,
    button,
    connected,
    how: `${names} reached ${MATCH_TARGET} points.`,
    playOn: "If all three agree, points go back to 0 and the drafts go on.",
  });
}

// The screen after a three-player match is won: `how` it was won and what `playOn` does.
export function decidedMarkup(
  room,
  me,
  { won, standing, button, connected, how, playOn },
) {
  const votes = room.continueVotes || [],
    voted = votes[me] === true,
    waiting = SEATS.filter(
      (seat) => seat !== me && votes[seat] !== true,
    ).length;
  const status = voted
    ? `You want to play on. Waiting for ${waiting} more…`
    : votes.some((vote) => vote === true)
      ? "Someone wants to play on!"
      : "";
  return `<section class="collector-result draft-decided ${won ? "triumph" : ""}"><h2>${won ? "Match won!" : "Match lost"}</h2>${standing}<p>${how}</p><p>Play on? ${playOn}</p><p role="status">${status}</p>${button(voted ? "Waiting…" : "Play on", "continue-match", `class="start-run" ${voted || !connected ? "disabled" : ""}`)}${button("End match", "end-match")}</section>`;
}
