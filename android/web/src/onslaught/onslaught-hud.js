// The strip over a three-player duel: who is fighting now and next, everyone's LP, who is sitting out, the coming
// turns on request, and the choice to continue without a player whose offline time is used up.
import { esc } from "../survey/survey-common.js";

const HUD_ID = "onslaught-hud";
const GAP = 4;
// Space over the LP bar, in pixels, from which the strip goes there (tall phones leave the card text panel above).
const ROOM_ABOVE_BAR = 220;

export function removeOnslaughtHud() {
  document.getElementById(HUD_ID)?.remove();
}

const roomSeat = (room, seat) => room.onslaught.order[seat];

// A player as the strip names them: character name in the player's color, "(P2)" when two share a character.
function playerTag(table, room, seat) {
  const name = table.names[seat],
    wire = roomSeat(room, seat),
    twin = table.names.filter((other) => other === name).length > 1,
    you = seat === table.seat ? " <b>You</b>" : "";
  return `<span class="onslaught-player p${wire + 1}">${esc(name)}${twin ? ` (P${wire + 1})` : ""}${you}</span>`;
}

const fightLine = (table, room, fight) =>
  fight.map((seat) => playerTag(table, room, seat)).join(" vs ");

function lifeLine(table, room) {
  return table.names
    .map((_, seat) => {
      const state = !table.alive[seat]
        ? "out"
        : seat === table.sittingOut
          ? "sitting out"
          : "";
      return `<li class="${state ? "is-away" : ""}">${playerTag(table, room, seat)} <span>${table.alive[seat] ? table.lifePoints[seat] + " LP" : "Out"}</span>${state === "sitting out" ? " <em>Sitting out</em>" : ""}</li>`;
    })
    .join("");
}

// The players whose offline time is used up: ask whether to go on without them.
function absentPrompts(ui, table, room) {
  const now = Date.now() + (ui.serverOffset || 0),
    votes = ui.hubInfo?.dropVotes || {};
  return table.names
    .map((_, seat) => {
      const wire = roomSeat(room, seat);
      if (
        wire === ui.seat ||
        !table.alive[seat] ||
        room.seen?.[wire] === Infinity ||
        now - room.seen?.[wire] <
          (room.disconnectLeft?.[wire] ?? Infinity) +
            (room.charged?.[wire] || 0)
      )
        return "";
      const chosen = votes[wire] || [],
        mine = chosen.includes(ui.seat);
      return `<div class="onslaught-absent" role="group">
        <p>${playerTag(table, room, seat)} has no offline time left.${chosen.length && !mine ? " The other player chose to continue." : ""}${mine ? " Waiting for the other player to agree." : ""}</p>
        <button type="button" data-onslaught-absent="${wire}" data-drop="">Keep waiting</button>
        <button type="button" data-onslaught-absent="${wire}" data-drop="1">Continue without them</button>
      </div>`;
    })
    .join("");
}

function markup(ui, table, room) {
  const next = table.next ? fightLine(table, room, table.next) : "Last turn";
  return `<button type="button" class="onslaught-turns" aria-expanded="${!!ui.showTurns}">
      <span>Turn ${table.turn}/${table.turnLimit}</span>
      <span class="now">Current: ${fightLine(table, room, table.current)}</span>
      <span class="next">Next: ${next}</span>
    </button>
    ${ui.showTurns ? `<ol class="onslaught-ahead">${table.ahead.map((fight, i) => `<li>Turn ${table.turn + i + 1}: ${fightLine(table, room, fight)}</li>`).join("")}</ol>` : ""}
    <ul class="onslaught-life">${lifeLine(table, room)}</ul>
    ${absentPrompts(ui, table, room)}`;
}

function onClick(ui, event) {
  const absent = event.target.closest("[data-onslaught-absent]");
  if (absent)
    ui.hubSend({
      t: "absent",
      game: ui.room.game,
      seat: +absent.dataset.onslaughtAbsent,
      drop: !!absent.dataset.drop,
    });
  else if (event.target.closest(".onslaught-turns")) {
    ui.showTurns = !ui.showTurns;
    drawOnslaughtHud(ui);
  }
}

// Beside the field, at the foot of the card text panel, where the screen has one. Else at the field's left edge
// against the game's own LP bar: above it where there is room, else under it.
function place(hud) {
  const bar = document.querySelector(".lpbar")?.getBoundingClientRect();
  if (!bar) return;
  const beside = bar.left >= hud.offsetWidth + 2 * GAP;
  let top = bar.bottom + GAP;
  if (beside) top = window.innerHeight - hud.offsetHeight - GAP;
  else if (bar.top > ROOM_ABOVE_BAR) top = bar.top - hud.offsetHeight - GAP;
  hud.style.top = top + "px";
  hud.style.left = (beside ? GAP : bar.left + GAP) + "px";
}

// Draws the strip from the duel; safe to call every second (the markup is replaced only when it changes).
export function drawOnslaughtHud(ui) {
  const room = ui.room;
  if (
    !ui.alive ||
    room?.phase !== "duel" ||
    !ui.game ||
    !document.querySelector(".duel")
  )
    return removeOnslaughtHud();
  const table = ui.game.table(room.onslaught.order.indexOf(ui.seat));
  let hud = document.getElementById(HUD_ID);
  if (!hud) {
    hud = document.createElement("aside");
    hud.id = HUD_ID;
    hud.addEventListener("click", (event) => onClick(ui, event));
    document.body.append(hud);
  }
  const html = markup(ui, table, room);
  if (hud.shownMarkup !== html) {
    const reordered = hud.turnOrder !== table.order && hud.shownMarkup;
    hud.innerHTML = html;
    hud.shownMarkup = html;
    hud.turnOrder = table.order;
    hud.classList.toggle("reordered", !!reordered);
  }
  place(hud);
}
