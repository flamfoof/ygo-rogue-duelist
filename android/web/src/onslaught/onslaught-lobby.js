// Markup for the screens around a three-player duel: the Host window's rows, the lobby seats, the points strip and the
// screen after a match is decided. draft-ui.js calls these for rooms with room.onslaught.
import { esc } from "../survey/survey-common.js";
import { MATCH_TARGET } from "./onslaught-scoring.js";
import { DEFAULT_TURN_LIMIT } from "./onslaught-turns.js";

const SEATS = [0, 1, 2];
const MINUTE_MS = 60000;
const DEFAULT_TURN_TIME = 3 * MINUTE_MS;
const DEFAULT_PICK_TIME = 2 * MINUTE_MS;

export const ONSLAUGHT_HOST_SETTINGS = Object.freeze({
  onslaughtOrder: "pairs",
  onslaughtLimit: DEFAULT_TURN_LIMIT,
  onslaughtTime: DEFAULT_TURN_TIME,
  onslaughtPickTime: DEFAULT_PICK_TIME,
  onslaughtBetween: "picks",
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
  [
    "onslaughtBetween",
    "Between games",
    [
      ["picks", "Draft picks"],
      ["shop", "Shop"],
    ],
  ],
  [
    "onslaughtPickTime",
    "Pick timer",
    [
      [0, "No limit"],
      [30000, "30 sec"],
      [MINUTE_MS, "1 min"],
      [DEFAULT_PICK_TIME, "2 min"],
    ],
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
  pickTime: settings.onslaughtPickTime,
  between: settings.onslaughtBetween,
});

const ORDER_NAMES = { pairs: "Pairs", circle: "Circle" };

// The room's rules in one line.
export function onslaughtRulesLine({
  turnOrder,
  turnLimit,
  turnTime,
  between,
}) {
  return `${ORDER_NAMES[turnOrder]} turn order · ${turnLimit} turns · ${turnTime / MINUTE_MS} min per turn · First to ${MATCH_TARGET} points · ${between === "shop" ? "Shop between games · " : ""}No relics`;
}

// A player's name, with the seat when another player has the same character (and so, by default, the same name).
export function seatName(room, seat) {
  const { character, name = "" } = room.players[seat] || {};
  const twin = room.players.some(
    (other, i) => i !== seat && other?.character === character,
  );
  return twin ? `${name} (P${seat + 1})` : name;
}

// The three seats of the lobby. `state(seat)` is the Ready / Building deck line.
export function onslaughtSeats(room, content, state) {
  const { points, matchesWon } = room.onslaught.match;
  const seats = SEATS.map((seat) => {
    const player = room.players[seat],
      character = player && content.characters[player.character];
    if (!player)
      return `<div class="tag-player-portrait onslaught-seat tag-empty"><strong>Waiting for a player</strong><small></small></div>`;
    const won = matchesWon[seat]
      ? ` · ${matchesWon[seat]} ${matchesWon[seat] === 1 ? "match" : "matches"} won`
      : "";
    return `<div class="tag-player-portrait onslaught-seat p${seat + 1}"><img src="assets/${esc(character.sprite)}" alt="${esc(character.name)}"><strong>${esc(seatName(room, seat))}</strong>${state(seat)}${room.game > 0 ? `<small>${points[seat]} points${won}</small>` : ""}</div>`;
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
    won = winners.includes(me),
    votes = room.continueVotes || [],
    voted = votes[me] === true,
    waiting = SEATS.filter(
      (seat) => seat !== me && votes[seat] !== true,
    ).length,
    names = winners.map((seat) => esc(seatName(room, seat))).join(" and ");
  const status = voted
    ? `You want to play on. Waiting for ${waiting} more…`
    : votes.some((vote) => vote === true)
      ? "Someone wants to play on!"
      : "";
  return `<section class="collector-result draft-decided ${won ? "triumph" : ""}"><h2>${won ? "Match won!" : "Match lost"}</h2>${standing}<p>${names} reached ${MATCH_TARGET} points.</p><p>Play on? If all three agree, points go back to 0 and the drafts go on.</p><p role="status">${status}</p>${button(voted ? "Waiting…" : "Play on", "continue-match", `class="start-run" ${voted || !connected ? "disabled" : ""}`)}${button("End match", "end-match")}</section>`;
}
