// What a Rotating 1v1v1 duel adds to the screen: the current duel and the next one at the top of the card text column,
// and everyone's wins and who is watching at its foot. It uses the boxes, styles and player colors of the other
// three-player mode (onslaught/onslaught-hud.js).
import {
  drawHudBoxes,
  markSides,
  removeOnslaughtHud,
} from "../onslaught/onslaught-hud.js";
import { seatName } from "../onslaught/onslaught-lobby.js";
import { esc } from "../survey/survey-common.js";
import {
  PAIRS,
  currentPair,
  followingPair,
  watchingSeat,
} from "./rotating-rules.js";

function playerTag(room, seat, me) {
  return `<span class="onslaught-player p${seat + 1}">${esc(seatName(room, seat))}${seat === me ? " <b>You</b>" : ""}</span>`;
}

const pairLine = (room, pair, me) =>
  pair.map((seat) => playerTag(room, seat, me)).join(" vs ");

function duelsMarkup(room, me) {
  const { rotating } = room,
    lastOfCycle = rotating.duel === PAIRS.length - 1;
  return `<div class="onslaught-now">
      <span>Duel ${rotating.duel + 1}/${PAIRS.length} · Cycle ${rotating.cycle}</span>
      <span>Current: ${pairLine(room, currentPair(rotating), me)}</span>
      <span class="next">${lastOfCycle ? "Next cycle" : "Next"}: ${pairLine(room, followingPair(rotating), me)}</span>
    </div>`;
}

function winsMarkup(room, me) {
  const watching = watchingSeat(room.rotating),
    rows = room.score.map(
      (wins, seat) =>
        `<li class="${seat === watching ? "is-away" : ""}">${playerTag(room, seat, me)} <span>${wins} ${wins === 1 ? "win" : "wins"}</span>${seat === watching ? " <em>Watching</em>" : ""}</li>`,
    );
  return `<ul class="onslaught-life">${rows.join("")}</ul>`;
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
  markSides(sides, seat === watchingSeat(room.rotating));
  drawHudBoxes(ui, duelsMarkup(room, seat), winsMarkup(room, seat));
}
