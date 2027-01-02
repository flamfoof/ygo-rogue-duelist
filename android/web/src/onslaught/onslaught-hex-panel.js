// "Hex a rival" on screen: the window in which last place picks a rival and a curse, the line that tells everyone who
// was cursed, and the marks in the duel. The rewards screen, the shop and the lobby put hexMarkup(ui) in their page;
// DraftUI passes its "hex-" actions to hexAction.
import { t } from "../core/i18n.js";
import { esc } from "../survey/survey-common.js";
import { curseById } from "./onslaught-hex.js";
import { seatName } from "./onslaught-lobby.js";
import { seatBadge } from "./onslaught-screen.js";

// What this player has marked so far, forgotten after the next duel.
function marks(ui) {
  if (ui.hexMarks?.game !== ui.room.game) ui.hexMarks = { game: ui.room.game };
  return ui.hexMarks;
}

// Picking and shopping have their own timer: the window waits until this player is through.
function isBusy({ room, seat }) {
  if (room.phase === "picking") return !room.picks[seat];
  return room.phase === "shopping" && !room.onslaught.shop.done[seat];
}

// The names of the curses on `seat` in the duel being played.
export const activeCurses = (room, seat) =>
  (room.onslaught.hex?.active ?? [])
    .filter(({ target }) => target === seat)
    .map(({ curse }) => curseById(curse).name);

// The sentence is translated as a whole, so other languages can order its words their way.
const newsLine = (room, { by, target, curse }) => {
  const { name, text } = curseById(curse);
  return `<p class="hex-news" role="status">${seatBadge(by)} ${seatBadge(target)} ${esc(t(`${seatName(room, by)} hexed ${seatName(room, target)} with ${name}: ${text}`))}</p>`;
};

const newsMarkup = (room) =>
  room.onslaught.hex.chosen.map((hex) => newsLine(room, hex)).join("");

function windowMarkup(ui, offered) {
  const { room, seat: me } = ui;
  const { rival, curse } = marks(ui);
  const rivals = [...room.players.keys()]
    .filter((seat) => seat !== me)
    .map(
      (seat) =>
        `<button type="button" class="hex-choice p${seat + 1}" data-collector="hex-rival" data-seat="${seat}" aria-pressed="${seat === rival}">${seatBadge(seat)}<b>${esc(seatName(room, seat))}</b></button>`,
    );
  const curses = offered.map((id) => {
    const { name, text } = curseById(id);
    return `<button type="button" class="hex-choice hex-curse" data-collector="hex-curse" data-curse="${id}" aria-pressed="${id === curse}"><b>${name}</b><span>${text}</span></button>`;
  });
  const ready = rival !== undefined && curse !== undefined && ui.paired();
  return `<div class="onslaught-hex" role="dialog" aria-label="Hex a rival"><section><h2>Hex a rival</h2><p>You finished last. Curse a rival for the next duel, once per match.</p><div class="hex-row">${rivals.join("")}</div><div class="hex-row">${curses.join("")}</div><div class="hex-buttons"><button type="button" class="hex-cast" data-collector="hex-cast" ${ready ? "" : "disabled"}>Cast hex</button><button type="button" data-collector="hex-skip">No hex</button><button type="button" data-collector="hex-close">Later</button></div></section></div>`;
}

// Everything the hex adds to a screen between duels; "" in rooms without the setting.
export function hexMarkup(ui) {
  const { room, seat } = ui;
  if (!room.onslaught?.hex) return "";
  const offered = room.onslaught.hex.offers[seat];
  const open = offered && (marks(ui).open ?? !isBusy(ui));
  const button =
    offered && !open
      ? '<button type="button" class="hex-open" data-collector="hex-open">Hex a rival</button>'
      : "";
  return `${newsMarkup(room)}${button}${open ? windowMarkup(ui, offered) : ""}`;
}

export async function hexAction(ui, action, element) {
  const chosen = marks(ui);
  if (action === "hex-cast" || action === "hex-skip") {
    const body =
      action === "hex-cast"
        ? { target: chosen.rival, curse: chosen.curse }
        : { curse: null };
    await ui.accept(await ui.api("hex", body));
    ui.schedule();
    return;
  }
  if (action === "hex-rival") chosen.rival = +element.dataset.seat;
  else if (action === "hex-curse") chosen.curse = element.dataset.curse;
  else chosen.open = action === "hex-open";
  ui.render();
}
