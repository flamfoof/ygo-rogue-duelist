// The midpoint reward screen of a three-player room: your three shadow relics, and Skip for last place
// (multiplayer/cloudflare/onslaught-midpoint.mjs decides what each choice does).
import { esc } from "../survey/survey-common.js";
import { seatName } from "./onslaught-lobby.js";
import { offerDetails } from "./onslaught-screen.js";

const SKIP = -1;

function tile(ui, key, index) {
  const { room, seat } = ui;
  const { picks, texts } = room.onslaught.midpoint;
  const { name, art, text } = offerDetails(ui, "relic", key);
  const changed = texts[seat][index];
  const shown = esc(changed.text ?? text);
  const body = changed.changed
    ? `<small class="onslaught-changed" title="Changed for Draft Onslaught">${shown}</small>`
    : `<small>${shown}</small>`;
  const chosen = picks[seat] === index;
  return `<button data-collector="midpoint" data-index="${index}" class="reward-tile ${chosen ? "selected" : ""}" ${picks[seat] === null ? "" : "disabled"}><span class="offer-art">${art}</span><b>${esc(name)}</b>${body}</button>`;
}

export function midpointMarkup(ui) {
  const { room, seat: me } = ui;
  const { offers, last, picks } = room.onslaught.midpoint;
  const free = last.includes(me);
  const help = free
    ? "You are in last place: take one without its drawback, or skip."
    : "Take one. Its drawback comes with it.";
  const waiting = [0, 1, 2]
    .filter((seat) => seat !== me && picks[seat] === null)
    .map((seat) => esc(seatName(room, seat)));
  const status = waiting.length
    ? `Still choosing: ${waiting.join(" and ")}.`
    : "";
  const skip = free
    ? `<button data-collector="midpoint" data-index="${SKIP}" ${picks[me] === null ? "" : "disabled"}>Skip</button>`
    : "";
  return `<section class="onslaught-rewards onslaught-midpoint"><div class="reward-head"><h2>Shadow relic</h2></div><div class="reward-status"><p>${help} ${status}</p></div><div class="reward-rows"><section class="reward-row" style="--offers:${offers[me].length}"><div class="reward-tiles">${offers[me].map((key, index) => tile(ui, key, index)).join("")}</div></section></div>${skip}</section>`;
}
