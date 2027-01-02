// The rewards screen between the games of a Draft Onslaught room (room setting "Draft picks"): the pick order at the top,
// one row of relics and one of packs, and a bar with your own choice. draft-ui.js draws it for rooms with
// room.onslaught; 1v1 and 2v2 keep DraftUI.pickingMarkup. Offers and players come from the room, so other sizes work.
import { esc } from "../survey/survey-common.js";
import { hexMarkup } from "./onslaught-hex-panel.js";
import { onslaughtAwayMarkup, seatName } from "./onslaught-lobby.js";
import { gamePoints, matchTarget } from "./onslaught-scoring.js";
import {
  offerDetails,
  seatBadge,
  wireOfferDetail,
} from "./onslaught-screen.js";

const DETAIL_HINT = "Hold a tile to read more.";
const PLACES = ["1st", "2nd", "3rd", "4th"];
const KINDS = ["relic", "pack"];
// The Main Deck minimum of a round (draft-pool.mjs minDeckFor).
const deckMinimum = (round) => Math.min(40, 20 + 10 * round);

// The seat that picks now, or undefined once everyone has.
export const pickingSeat = ({ pickOrder, picks }) =>
  pickOrder.find((seat) => !picks[seat]);

// The kinds this Draft Screen offers: a room without relics shows only packs.
export const offeredKinds = ({ offer }) =>
  KINDS.filter((kind) => offer[`${kind}s`]?.length);

const ownerOf = (room, kind, index) =>
  room.picks.findIndex((pick) => pick?.[kind] === index);

// Removes what someone else took since from the choices marked while waiting.
export function keepFreeChoices(room, choice, me) {
  return Object.fromEntries(
    Object.entries(choice || {}).filter(
      ([kind, index]) => [-1, me].includes(ownerOf(room, kind, index)), // -1 = nobody has it
    ),
  );
}

const portrait = (ui, seat) => {
  const character = ui.content.characters[ui.room.players[seat].character];
  return `<img class="seat-portrait" src="assets/${esc(character.sprite)}" alt="">`;
};

function orderMarkup(ui) {
  const { room, seat: me } = ui;
  const now = pickingSeat(room);
  const next = room.pickOrder.filter((seat) => !room.picks[seat])[1];
  const last = room.pickOrder.at(-1);
  const state = (seat) => {
    if (room.picks[seat]?.skipped) return ["is-done is-skipped", "Skipped"];
    if (room.picks[seat]) return ["is-done", "Picked"];
    if (seat === now) return ["is-now", seat === me ? "Your turn" : "Picking"];
    return ["", seat === next ? "Up next" : seat === last ? "Last" : "Waiting"];
  };
  const seats = room.pickOrder.map((seat) => {
    const [status, label] = state(seat);
    const current = seat === now ? ' aria-current="step"' : "";
    const clock = seat === now ? "<time data-screen-clock></time>" : "";
    return `<li class="pick-seat p${seat + 1} ${status}"${current}>${portrait(ui, seat)}${seatBadge(seat)}<b>${esc(seatName(room, seat))}</b><small>${label}</small>${clock}</li>`;
  });
  return `<ol class="pick-order" aria-label="Pick order">${seats.join("")}</ol>`;
}

// Places and points of the last game in one line; the button opens the full table.
function resultMarkup({ room }) {
  const last = room.games?.at(-1);
  if (!last?.places) return "";
  const earned = gamePoints(last);
  let position = 0;
  const groups = last.places.map((group) => {
    const place = PLACES[position];
    position += group.length;
    return `<li><b>${place}</b>${group.map((seat) => `<span>${seatBadge(seat)}<i>+${earned[seat]}</i></span>`).join("")}</li>`;
  });
  return `<div class="last-result"><span class="last-result-title">Last game</span><ol>${groups.join("")}</ol><button data-collector="standings">Standings</button></div>`;
}

// Everyone's points, last place and relics, and the games so far: the window behind the Standings button.
export function standingsMarkup(ui) {
  const { room } = ui;
  const { points, matchesWon } = room.onslaught.match;
  const last = room.games?.at(-1);
  const earned = last?.places ? gamePoints(last) : null;
  const rows = room.players
    .map((_, seat) => seat)
    .sort((a, b) => points[b] - points[a])
    .map(
      (seat) =>
        `<tr><td>${seatBadge(seat)} ${esc(seatName(room, seat))}</td><td>${earned ? `+${earned[seat]}` : ""}</td><td><b>${points[seat]}</b> / ${matchTarget(room.size)}</td><td>${matchesWon[seat]}</td><td><span class="draft-relic-set">${ui.relicIcons(seat)}</span></td></tr>`,
    );
  return `<table class="onslaught-table"><thead><tr><th>Player</th><th>Last game</th><th>Points</th><th>Matches won</th><th>Relics</th></tr></thead><tbody>${rows.join("")}</tbody></table>${pastGamesMarkup(ui)}`;
}

// One player's place, points and coins in a past game.
function pastResult(game, seat) {
  const before = game.places.findIndex((group) => group.includes(seat));
  const place = PLACES[game.places.slice(0, before).flat().length];
  const paid = game.coins?.[seat];
  const coins = paid
    ? `<span class="past-coins"><img src="assets/ui/coins.png" alt="Coins">+${paid.place + paid.actions}</span>`
    : "";
  const gaveUp = game.surrendered?.includes(seat)
    ? "<small>Surrendered</small>"
    : "";
  return `<td><b>${place}</b> <span>+${gamePoints(game)[seat]}</span>${coins}${gaveUp}</td>`;
}

// Every game of the room, newest first: what each player scored and was paid.
function pastGamesMarkup({ room }) {
  const games = (room.games || []).filter(({ places }) => places);
  if (!games.length) return "";
  const seats = [...room.players.keys()];
  const rows = games
    .map(
      (game, i) =>
        `<tr><td>${i + 1}</td>${seats.map((seat) => pastResult(game, seat)).join("")}</tr>`,
    )
    .reverse();
  return `<h3>Past games</h3><table class="onslaught-table past-games"><thead><tr><th>Game</th>${seats.map((seat) => `<th>${seatBadge(seat)} ${esc(seatName(room, seat))}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

function tileMarkup(ui, kind, value, index) {
  const { room, seat: me } = ui;
  const { name, art } = offerDetails(ui, kind, value);
  const owner = ownerOf(room, kind, index);
  const taken = owner >= 0;
  const chosen = !taken && ui.choice?.[kind] === index;
  const status = [
    chosen && "selected",
    taken && `taken p${owner + 1}`,
    owner === me && "mine",
  ];
  const by = taken
    ? `<span class="offer-owner">${seatBadge(owner)}<em>${owner === me ? "Your pick" : esc(seatName(room, owner))}${room.picks[owner].auto ? " · Timer" : ""}</em></span>`
    : "";
  return `<button data-collector="choose-${kind}" data-index="${index}" data-kind="${kind}" data-draft-inspect="${esc(value)}" class="reward-tile ${status.filter(Boolean).join(" ")}" aria-pressed="${chosen}" ${taken || room.picks[me] ? 'aria-disabled="true"' : ""}><span class="offer-art">${art}</span><b>${esc(name)}</b>${by}<span class="offer-check" aria-hidden="true"></span></button>`;
}

function rowMarkup(ui, kind) {
  const offers = ui.room.offer[`${kind}s`];
  const [title, help] =
    kind === "relic"
      ? ["Relics", "Choose one"]
      : ["Character packs", "Choose one · 3 boosters"];
  return `<section class="reward-row reward-${kind}s" style="--offers:${offers.length}"><h3>${title} <small>${help}</small></h3><div class="reward-tiles" data-keep-scroll="${kind}">${offers.map((value, index) => tileMarkup(ui, kind, value, index)).join("")}</div></section>`;
}

// One half of the bar: the chosen relic or pack, or an empty slot.
function choiceMarkup(ui, kind, choice) {
  const index = choice[kind];
  const label = kind === "relic" ? "Relic" : "Pack";
  if (index === undefined)
    return `<div class="choice-slot empty"><span class="offer-art"></span><span><small>${label}</small><b>Not chosen</b></span></div>`;
  const value = ui.room.offer[`${kind}s`][index];
  const { name, art } = offerDetails(ui, kind, value);
  return `<div class="choice-slot"><span class="offer-art">${art}</span><span><small>${label}</small><b>${esc(name)}</b></span></div>`;
}

function barMarkup(ui, kinds) {
  const { room, seat: me } = ui;
  const now = pickingSeat(room);
  const picked = room.picks[me];
  const choice = picked || ui.choice || {};
  const complete = kinds.every((kind) => choice[kind] !== undefined);
  const mine = now === me;
  const waitingFor = now === undefined ? "" : esc(seatName(room, now));
  const title = mine ? "Your pick" : picked ? "You picked" : "Marked for later";
  const label =
    mine || now === undefined ? "Confirm" : `${waitingFor} is picking…`;
  return `<footer class="reward-bar ${mine ? "is-mine" : ""}"><strong class="reward-bar-title">${title}</strong>${kinds.map((kind) => choiceMarkup(ui, kind, choice)).join("")}<p class="offer-detail" data-offer-detail>${picked ? "" : DETAIL_HINT}</p><button data-collector="confirm-pick" class="reward-confirm" ${mine && complete && ui.paired() ? "" : "disabled"}>${label}</button></footer>`;
}

export function rewardsMarkup(ui) {
  const { room } = ui;
  const kinds = offeredKinds(room);
  const viewCards = ui.hasDeck()
    ? '<button data-collector="view-deck">View cards</button>'
    : "";
  return `<section class="onslaught-rewards ${kinds.length === 1 ? "packs-only" : ""}"><div class="reward-head"><h2>Draft ${room.round}</h2>${orderMarkup(ui)}<span class="reward-minimum">Deck ${deckMinimum(room.round)}+</span>${viewCards}</div><div class="reward-status">${resultMarkup(ui)}${onslaughtAwayMarkup(room)}${hexMarkup(ui)}</div><div class="reward-rows">${kinds.map((kind) => rowMarkup(ui, kind)).join("")}</div>${barMarkup(ui, kinds)}</section>`;
}

// Starts the bar's description with the offer chosen last. Call after each draw.
export function wireRewards(ui) {
  const { kind, index } = ui.lastChoice || {};
  wireOfferDetail(
    ui,
    ui.root.querySelector(
      `.reward-tile.selected[data-kind="${kind}"][data-index="${index}"]`,
    ),
  );
}
