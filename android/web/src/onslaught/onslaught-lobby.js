// Markup for the screens around a Draft Onslaught duel: the Host window's rows, the lobby seats, the points strip and the
// screen after a match is decided. draft-ui.js calls these for rooms with room.onslaught.
import { esc } from "../survey/survey-common.js";
import { matchTarget } from "./onslaught-scoring.js";
import { DEFAULT_TURN_LIMITS, PLAYERS } from "./onslaught-turns.js";
import { saveControlsMarkup } from "./onslaught-save-controls.js";

const seatsOf = (room) => Array.from({ length: room.size }, (_, seat) => seat);
const MINUTE_MS = 60000;
const DEFAULT_TURN_TIME = 3 * MINUTE_MS;
const DEFAULT_PICK_TIME = 2 * MINUTE_MS;

export const ONSLAUGHT_HOST_SETTINGS = Object.freeze({
  onslaughtOrder: "evenPairs",
  onslaughtLimit: DEFAULT_TURN_LIMITS[PLAYERS],
  onslaughtTime: DEFAULT_TURN_TIME,
  onslaughtPickTime: DEFAULT_PICK_TIME,
  onslaughtBetween: "picks",
  onslaughtShadow: false,
  onslaughtHex: false,
});

// Whole rounds of the turn order, by number of players.
const TURN_LIMITS = {
  3: [30, 48, DEFAULT_TURN_LIMITS[3], 90, 120],
  4: [48, 72, DEFAULT_TURN_LIMITS[4], 120],
};

// What changes when the host picks another number of players: a turn limit that is not offered for it.
export const onslaughtPlayersChosen = (players, { onslaughtLimit }) =>
  TURN_LIMITS[players].includes(onslaughtLimit)
    ? {}
    : { onslaughtLimit: DEFAULT_TURN_LIMITS[players] };

// [key, label, options], as draft-ui.js HOST_ROWS.
export const ONSLAUGHT_HOST_ROWS = [
  [
    "onslaughtOrder",
    "Turn order",
    [
      ["evenPairs", "Pairs"],
      ["circle", "Circle"],
    ],
  ],
  [
    "onslaughtLimit",
    "Turn limit",
    (players) => TURN_LIMITS[players].map((n) => [n, `${n} turns`]),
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
    "onslaughtShadow",
    "Shadow relics",
    [
      [false, "Off"],
      [true, "After game 2"],
    ],
  ],
  [
    "onslaughtHex",
    "Hex a rival",
    [
      [false, "Off"],
      [true, "On"],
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

const ORDER_NOTES = {
  evenPairs:
    "Pairs: you always attack whoever just played. Waits between your turns are uneven.",
  circle:
    "Circle: everyone waits equally long. You always attack the same player and are attacked by another.",
};

const HEX_NOTE =
  '<p class="draft-host-note">Hex a rival: once per match, last place curses a rival for one duel (not after duel 2).</p>';

// The notes under the Host window's rows: the chosen turn order and the mode.
export const onslaughtHostNote = ({ players, onslaughtOrder, onslaughtHex }) =>
  `<p class="draft-host-note">${ORDER_NOTES[onslaughtOrder]}</p><p class="draft-host-note">One duel for everyone: two fight while the others sit out. First to ${matchTarget(players)} points wins the match.</p>${onslaughtHex ? HEX_NOTE : ""}`;

// The host request's fields for an Onslaught room.
export const onslaughtHostBody = (settings) => ({
  size: settings.players,
  onslaught: true,
  ...(settings.relics ? {} : { noRelics: true }),
  turnOrder: settings.onslaughtOrder,
  turnLimit: settings.onslaughtLimit,
  turnTime: settings.onslaughtTime,
  pickTime: settings.onslaughtPickTime,
  between: settings.onslaughtBetween,
  shadow: settings.onslaughtShadow,
  hex: settings.onslaughtHex,
});

const ORDER_NAMES = { evenPairs: "Pairs", pairs: "Pairs", circle: "Circle" };

// The room's rules in one line.
export function onslaughtRulesLine(
  { turnOrder, turnLimit, turnTime, between, shadow, hex, match },
  noRelics,
) {
  return `${ORDER_NAMES[turnOrder]} turn order · ${turnLimit} turns · ${turnTime / MINUTE_MS} min per turn · First to ${matchTarget(match.points.length)} points · ${between === "shop" ? "Shop between games · " : ""}${hex ? "Hex a rival · " : ""}${noRelics ? "No relics" : shadow ? "Relics and shadow relics" : "Relics"}`;
}

// Whether two players look alike: the same character, or the same name (some screens show names in capitals).
const alike = (one, other) =>
  one.character === other.character ||
  one.name?.toLowerCase() === other.name?.toLowerCase();

// " (P2)" when another player looks like this one, otherwise nothing.
export function seatMark(room, seat) {
  const player = room.players[seat];
  const twin = room.players.some(
    (other, i) => i !== seat && player && other && alike(player, other),
  );
  return twin ? ` (P${seat + 1})` : "";
}

export const seatName = (room, seat) =>
  (room.players[seat]?.name || "") + seatMark(room, seat);

// Who is not there between duels (room.offline, room.missing) and what happens to the next duel, or nothing; then the
// `controls` for saving and for empty seats.
export function onslaughtAwayMarkup(room, controls = saveControlsMarkup(room)) {
  const { offline = [], missing = [] } = room,
    names = (seats) =>
      seats.map((seat) => esc(seatName(room, seat))).join(" and "),
    waiting = offline.filter((seat) => !missing.includes(seat));
  const lines = [];
  if (missing.length > 1)
    lines.push(
      `${names(missing)} are missing. No duel can start until one of them is back.`,
    );
  else if (missing.length)
    lines.push(
      `${names(missing)} is missing and forfeits the next duel.${room.phase === "shopping" ? "" : " Their draft picks are skipped."}`,
    );
  if (waiting.length)
    lines.push(
      `${names(waiting)} ${waiting.length > 1 ? "are" : "is"} offline. The next duel waits until their offline time is used up.`,
    );
  return lines
    .map((line) => `<p class="onslaught-away" role="status">${line}</p>`)
    .join("")
    .concat(controls);
}

export const matchesWonText = (won) =>
  won ? ` · ${won} ${won === 1 ? "match" : "matches"} won` : "";

export function onslaughtSeats(room, content, state) {
  const { points, matchesWon } = room.onslaught.match;
  return lobbySeats(
    room,
    content,
    state,
    (seat) => `${points[seat]} points${matchesWonText(matchesWon[seat])}`,
  );
}

// The seats of a lobby. `state(seat)` is the Ready / Building deck line, `record(seat)` how they stand once
// duels have been played.
export function lobbySeats(room, content, state, record) {
  const seats = seatsOf(room)
    .map((seat) => {
      const player = room.players[seat],
        character = player && content.characters[player.character];
      if (!player)
        return `<div class="tag-player-portrait onslaught-seat tag-empty"><strong>Waiting for a player</strong><small></small></div>`;
      return `<div class="tag-player-portrait onslaught-seat p${seat + 1}"><img src="assets/${esc(character.sprite)}" alt="${esc(character.name)}"><strong>${esc(seatName(room, seat))}</strong>${state(seat)}${room.game > 0 ? `<small>${record(seat)}</small>` : ""}</div>`;
    })
    .join("");
  return `<div class="tag-room-players onslaught-seats" data-seats="${room.size}">${seats}</div>`;
}

// Everyone's points, best first, with the finishing place of the last duel.
export function onslaughtStanding(room, me) {
  const { points } = room.onslaught.match,
    places = room.onslaught.places || [],
    place = (seat) => places.findIndex((group) => group.includes(seat)) + 1,
    ordinal = ["", "1st", "2nd", "3rd", "4th"];
  const rows = seatsOf(room)
    .sort((a, b) => points[b] - points[a])
    .map(
      (seat) =>
        `<li class="onslaught-player p${seat + 1}${seat === me ? " mine" : ""}"><b>${esc(seatName(room, seat))}</b><span>${points[seat]} / ${matchTarget(room.size)}</span>${place(seat) ? `<small>${room.onslaught.forfeit === seat ? "Forfeited" : ordinal[place(seat)]} last duel</small>` : ""}</li>`,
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
    how: `${names} reached ${matchTarget(room.size)} points.`,
    playOn: "If everyone agrees, points go back to 0 and the drafts go on.",
  });
}

// The screen after a match of three or four is won: `how` it was won and what `playOn` does.
export function decidedMarkup(
  room,
  me,
  { won, standing, button, connected, how, playOn },
) {
  const votes = room.continueVotes || [],
    voted = votes[me] === true,
    waiting = seatsOf(room).filter(
      (seat) => seat !== me && votes[seat] !== true,
    ).length;
  const status = voted
    ? `You want to play on. Waiting for ${waiting} more…`
    : votes.some((vote) => vote === true)
      ? "Someone wants to play on!"
      : "";
  return `<section class="collector-result draft-decided ${won ? "triumph" : ""}"><h2>${won ? "Match won!" : "Match lost"}</h2>${standing}<p>${how}</p><p>Play on? ${playOn}</p><p role="status">${status}</p>${button(voted ? "Waiting…" : "Play on", "continue-match", `class="start-run" ${voted || !connected ? "disabled" : ""}`)}${button("End match", "end-match")}</section>`;
}
