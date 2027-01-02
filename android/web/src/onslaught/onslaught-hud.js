// What a Draft Onslaught duel adds to the screen. At the top of the card text column: who is fighting now and next, with
// the coming turns on request. At its foot: everyone's LP, who is sitting out, and the choice to continue without a
// player whose offline time is used up. The column shrinks to make room (_53-onslaught.scss), so no text runs under.
// Rotating 1v1v1 rooms fill the same two boxes with their own text (draft/rotating-hud.js).
import { esc } from "../survey/survey-common.js";
import { activeCurses } from "./onslaught-hex-panel.js";
import { canEditWhileOut, openOutEditor } from "./onslaught-out-editor.js";
import { saveControlsMarkup } from "./onslaught-save-controls.js";

const TURNS_ID = "onslaught-turns";
const PLAYERS_ID = "onslaught-players";
const GAP = 4;

export function removeOnslaughtHud() {
  document.getElementById(TURNS_ID)?.remove();
  document.getElementById(PLAYERS_ID)?.remove();
  delete document.body.dataset.onslaughtNear;
  delete document.body.dataset.onslaughtFar;
  document.body.classList.remove("onslaught-duel", "onslaught-watching");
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

function lifeLine(ui, table, room) {
  return table.names
    .map((_, seat) => {
      const state = !table.alive[seat]
        ? "out"
        : table.sittingOut.includes(seat)
          ? "sitting out"
          : "";
      const curses = activeCurses(room, roomSeat(room, seat))
        .map((name) => ` <em class="onslaught-curse">${esc(name)}</em>`)
        .join("");
      // The relics of the players on the board.
      const relics =
        !state && ui.relicIcons
          ? ` <span class="onslaught-hud-relics draft-relic-set">${ui.relicIcons(roomSeat(room, seat))}</span>`
          : "";
      return `<li class="${state ? "is-away" : ""}">${playerTag(table, room, seat)} <span>${table.alive[seat] ? table.lifePoints[seat] + " LP" : room.onslaught.forfeit === room.onslaught.order[seat] ? "Forfeited" : "Out"}</span>${state === "sitting out" ? " <em>Sitting out</em>" : ""}${curses}${relics}</li>`;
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
        <p>${playerTag(table, room, seat)} has no offline time left.${chosen.length && !mine ? " Someone chose to continue." : ""}${mine ? " Waiting for the others to agree." : ""}</p>
        <button type="button" data-onslaught-absent="${wire}" data-drop="">Keep waiting</button>
        <button type="button" data-onslaught-absent="${wire}" data-drop="1">Continue without them</button>
      </div>`;
    })
    .join("");
}

// For the player sitting out: when their own turn comes.
function upLine({ seat, sittingOut, upIn }) {
  if (!sittingOut.includes(seat) || !upIn) return "";
  const when = upIn === 1 ? "next turn" : `in ${upIn} turns`;
  return `<span class="onslaught-up">You're up ${when}</span>`;
}

function turnsMarkup(ui, table, room) {
  const next = table.next ? fightLine(table, room, table.next) : "Last turn";
  return `<button type="button" class="onslaught-now" aria-expanded="${!!ui.showTurns}">
      <span>Turn ${table.turn}/${table.turnLimit}</span>
      <span>Current: ${fightLine(table, room, table.current)}</span>
      <span class="next">Next: ${next}</span>
      ${upLine(table)}
    </button>
    ${ui.showTurns ? `<ol class="onslaught-ahead">${table.ahead.map((fight, i) => `<li>Turn ${table.turn + i + 1}: ${fightLine(table, room, fight)}</li>`).join("")}</ol>` : ""}`;
}

// For a player who is out: something to do until the next game.
const editButton = (ui) =>
  canEditWhileOut(ui)
    ? '<button type="button" class="primary" data-onslaught-edit>Edit deck</button>'
    : "";

const playersMarkup = (ui, table, room) =>
  `<ul class="onslaught-life">${lifeLine(ui, table, room)}</ul>${editButton(ui)}${absentPrompts(ui, table, room)}${saveControlsMarkup(room)}`;

function onClick(ui, event) {
  const relic = event.target.closest("[data-relic]");
  if (relic) {
    ui.inspectRelic(relic.dataset.relic, Number(relic.dataset.seat));
    return;
  }
  if (event.target.closest("[data-onslaught-edit]")) {
    openOutEditor(ui);
    return;
  }
  const absent = event.target.closest("[data-onslaught-absent]");
  if (absent)
    ui.hubSend({
      t: "absent",
      game: ui.room.game,
      seat: +absent.dataset.onslaughtAbsent,
      drop: !!absent.dataset.drop,
    });
  else if (event.target.closest("button.onslaught-now")) {
    ui.showTurns = !ui.showTurns;
    drawOnslaughtHud(ui);
  }
}

// One of the two boxes, created on first use.
function box(ui, id) {
  let element = document.getElementById(id);
  if (element) return element;
  element = document.createElement("aside");
  element.id = id;
  element.addEventListener("click", (event) => onClick(ui, event));
  document.body.append(element);
  return element;
}

// Replaces a box's content only when it changes, so a button is not swapped under a finger.
export function fill(element, html) {
  if (element.shownMarkup === html) return false;
  element.innerHTML = html;
  element.shownMarkup = html;
  return true;
}

// Fits the two boxes to the top and foot of the card text column and tells the column how much it gives up.
export function place(turns, players) {
  const column = document.querySelector(".duel .inspection");
  if (!column) return;
  const { left, width, top } = column.getBoundingClientRect();
  for (const element of [turns, players]) {
    element.style.left = left + "px";
    element.style.width = width + "px";
  }
  // Tall phones have the connection badge over the column: the turn line goes under it.
  const badge = document.getElementById("net-status")?.getBoundingClientRect();
  const columnTop = top - parseFloat(getComputedStyle(column).marginTop);
  const under =
    badge && badge.left < left + width && badge.right > left
      ? Math.max(0, badge.bottom + GAP - columnTop)
      : 0;
  const style = document.documentElement.style;
  style.setProperty("--onslaught-top", under + turns.offsetHeight + GAP + "px");
  style.setProperty("--onslaught-foot", players.offsetHeight + GAP + "px");
  const shrunk = column.getBoundingClientRect();
  turns.style.top = shrunk.top - turns.offsetHeight - GAP + "px";
  players.style.top = shrunk.bottom + GAP + "px";
}

// The life bars take their players' colors, and a player who is not in the turn loses the chain button.
function markBody(table, room, view) {
  const seat = table.seat,
    side = view.boardSide(seat) ?? view.watchSide[seat];
  markSides(
    [side, 1 - side].map((s) => roomSeat(room, table.sides[s])),
    view.boardSide(seat) === null,
  );
}

// `sides`: the room seats on the near and the far side of the field.
export function markSides(sides, watching) {
  const { body } = document;
  body.classList.add("onslaught-duel");
  body.classList.toggle("onslaught-watching", watching);
  [body.dataset.onslaughtNear, body.dataset.onslaughtFar] = sides.map(
    (seat) => seat + 1,
  );
}

// Fills and places the two boxes; the turns box when its text changed, else null.
export function drawHudBoxes(ui, turnsHtml, playersHtml) {
  const turns = box(ui, TURNS_ID),
    players = box(ui, PLAYERS_ID),
    changed = fill(turns, turnsHtml);
  fill(players, playersHtml);
  place(turns, players);
  return changed ? turns : null;
}

// Draws the boxes from the duel; safe to call every second.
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
  markBody(table, room, ui.game);
  const reordered = ui.turnOrder && ui.turnOrder !== table.order;
  ui.turnOrder = table.order;
  drawHudBoxes(
    ui,
    turnsMarkup(ui, table, room),
    playersMarkup(ui, table, room),
  )?.classList.toggle("reordered", !!reordered);
}
