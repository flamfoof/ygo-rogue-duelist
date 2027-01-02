// Cards and relics a duel of three or four cannot play, and the window that lists them. The rooms Worker bans the cards
// in every Draft Onslaught room (onslaught-bans.mjs) and never offers the relics (onslaught-room.mjs). The lists also
// name what mods add, whether or not a player has the mod.
import { esc } from "../survey/survey-common.js";
import { offerDetails } from "./onslaught-screen.js";
import {
  INCOMPATIBLE_CARDS,
  INCOMPATIBLE_RELICS,
} from "./onslaught-incompatible-list.js";

export const INCOMPATIBLE_TITLE = "Banned in Draft Onslaught";

// One row. Something from a mod that is off has no picture: the mod's name stands there.
function row(ui, kind, { id, name, reason, mod }, known) {
  const art = known
    ? `<span class="offer-art">${offerDetails(ui, kind, id).art}</span>`
    : '<span class="offer-art incompatible-unknown">?</span>';
  const details = known
    ? `<button class="incompatible-name" data-collector="incompatible-inspect" data-kind="${kind}" data-id="${esc(id)}">${esc(name)}</button>`
    : `<b class="incompatible-name">${esc(name)}</b>`;
  return `<li>${art}<div>${details}${mod ? `<small>${esc(mod)}</small>` : ""}<p>${esc(reason)}</p></div></li>`;
}

function group(title, rows) {
  return `<section><h3>${title} (${rows.length})</h3><ul>${rows.join("")}</ul></section>`;
}

export function incompatibleMarkup(ui) {
  const cards = INCOMPATIBLE_CARDS.map((entry) =>
    row(ui, "card", entry, !!ui.cardById(entry.id)),
  );
  const relics = INCOMPATIBLE_RELICS.map((entry) =>
    row(ui, "relic", entry, !!ui.content.artifacts[entry.id]),
  );
  return `<div class="incompatible-list"><p>These do not work with three or four players. No Deck may hold the cards, and the relics are never offered.</p>${group("Relics", relics)}${group("Cards", cards)}</div>`;
}

// The button that opens the window (draft-ui.js).
export const incompatibleButton = () =>
  `<button class="incompatible-open" data-collector="incompatible-list">${INCOMPATIBLE_TITLE} (${INCOMPATIBLE_CARDS.length + INCOMPATIBLE_RELICS.length})</button>`;
