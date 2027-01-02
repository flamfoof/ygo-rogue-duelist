// What a Rotating 1v1 duel adds to the screen: the current duel and the next one at the top of the card text column,
// and everyone's wins, who is watching and the watcher's Edit deck button at its foot. A change of pairs adds one line to the top box for a moment, and
// a watcher's emotes appear beside their name, as they have no side of the field. It uses the boxes, styles and player
// colors of Draft Onslaught (onslaught/onslaught-hud.js).
import { playEmoteSound } from "../duel/duel-emotes.js";
import {
  drawHudBoxes,
  markSides,
  removeOnslaughtHud,
} from "../onslaught/onslaught-hud.js";
import { editButton } from "../onslaught/onslaught-out-editor.js";
import { seatName } from "../onslaught/onslaught-lobby.js";
import { esc } from "../survey/survey-common.js";
import {
  currentPair,
  followingPair,
  pairsOf,
  watchingSeats,
} from "./rotating-rules.js";

function playerTag(room, seat, me) {
  return `<span class="onslaught-player p${seat + 1}">${esc(seatName(room, seat))}${seat === me ? " <b>You</b>" : ""}</span>`;
}

const pairLine = (room, pair, me) =>
  pair.map((seat) => playerTag(room, seat, me)).join(" vs ");

// How long the line about the next duel stays, and an emote of the watcher.
export const NOTICE_MS = 3000;
const EMOTE_MS = 1600;

// The line about the change of pairs, or "" once its time is up. The time starts when it is first drawn: the duel
// screen may take a while to appear.
export function noticeLine(ui, now = Date.now()) {
  const note = ui.nextDuelNote;
  if (!note) return "";
  note.until ??= now + NOTICE_MS;
  return now < note.until
    ? `<span class="rotating-notice" role="status">${esc(note.text)}</span>`
    : "";
}

// Draws the strip again once something in it has had its time.
export const redrawAfter = (ui, ms) =>
  setTimeout(() => ui.alive && ui.drawTurnTimer(), ms);

// An emote of the watching player, shown in their row for a moment.
export function showWatcherEmote(ui, seat, emoji) {
  ui.watcherEmote = { seat, emoji, until: Date.now() + EMOTE_MS };
  playEmoteSound(emoji);
  ui.drawTurnTimer();
  redrawAfter(ui, EMOTE_MS);
}

function duelsMarkup(ui) {
  const { room, seat: me } = ui;
  const { rotating } = room,
    duels = pairsOf(rotating).length,
    lastOfCycle = rotating.duel === duels - 1;
  return `<div class="onslaught-now">
      <span>Duel ${rotating.duel + 1}/${duels} · Cycle ${rotating.cycle}</span>
      <span>Current: ${pairLine(room, currentPair(rotating), me)}</span>
      <span class="next">${lastOfCycle ? "Next cycle" : "Next"}: ${pairLine(room, followingPair(rotating), me)}</span>
      ${noticeLine(ui)}
    </div>`;
}

function winsMarkup(ui) {
  const { room, seat: me, watcherEmote: emote } = ui,
    shown = (seat) =>
      emote?.seat === seat && Date.now() < emote.until
        ? ` <b class="rotating-emote">${esc(emote.emoji)}</b>`
        : "",
    watching = watchingSeats(room.rotating),
    rows = room.score.map(
      (wins, seat) =>
        `<li class="${watching.includes(seat) ? "is-away" : ""}">${playerTag(room, seat, me)} <span>${wins} ${wins === 1 ? "win" : "wins"}</span>${watching.includes(seat) ? " <em>Watching</em>" : ""}${shown(seat)}</li>`,
    );
  return `<ul class="onslaught-life">${rows.join("")}</ul>${editButton(ui)}`;
}

// Draws the boxes; safe to call every second. `sides`: the seats on the near and the far side of the field.
export function drawRotatingHud(ui, sides) {
  const { room, seat } = ui;
  if (
    !ui.alive ||
    room.phase !== "duel" ||
    !ui.game ||
    !document.querySelector(".duel")
  )
    return removeOnslaughtHud();
  markSides(sides, watchingSeats(room.rotating).includes(seat));
  const changed = drawHudBoxes(ui, duelsMarkup(ui), winsMarkup(ui));
  // A first drawing of the notice: take it away on time, not at the next second.
  if (changed && ui.nextDuelNote && !ui.nextDuelNote.timed) {
    ui.nextDuelNote.timed = true;
    redrawAfter(ui, NOTICE_MS);
  }
}
