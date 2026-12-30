// The rewards screen between the games of a three-player room (room setting "Draft picks"): the pick order at the top,
// one row of relics and one of packs, and a bar with your own choice. draft-ui.js draws it for rooms with
// room.onslaught; 1v1 and 2v2 keep DraftUI.pickingMarkup. Offers and players come from the room, so other sizes work.
import { RANDOM_PACK, RANDOM_PACK_TEXT } from "../cards/random-cards.js";
import { clockText } from "../collector/collector-clock.js";
import { relicArtwork, relicImage } from "../cosmetics/ui-art.js";
import { packSummary } from "../packs/experience-ui.js";
import { esc } from "../survey/survey-common.js";
import { seatName } from "./onslaught-lobby.js";
import { MATCH_TARGET, gamePoints } from "./onslaught-scoring.js";

const DETAIL_HINT = "Hold a tile to read more.";
const PLACES = ["1st", "2nd", "3rd"];
const KINDS = ["relic", "pack"];
const LOW_PICK_TIME = 10000;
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

// Picture, name and description of one offer.
function offerDetails(content, kind, value) {
  if (kind === "relic") {
    const [name = value, , text = ""] = content.artifacts[value] || [];
    return {
      name,
      text,
      art: relicArtwork(relicImage(content.artifactInfo[value]?.art)),
    };
  }
  const random = value === RANDOM_PACK.id;
  const pack = random
    ? RANDOM_PACK
    : content.packs.find(({ id }) => id === value);
  return {
    name: pack?.name || value,
    text: random ? RANDOM_PACK_TEXT : packSummary(content, value),
    art: `<img src="assets/packs/${esc(value)}.jpg" alt="">`,
  };
}

// A player's seat label: P1, P2 or P3 in their color.
export const seatBadge = (seat) =>
  `<span class="seat-badge p${seat + 1}">P${seat + 1}</span>`;

const portrait = (ui, seat) => {
  const character = ui.content.characters[ui.room.players[seat].character];
  return `<img class="seat-portrait" src="assets/${esc(character.sprite)}" alt="">`;
};

function orderMarkup(ui) {
  const { room, seat: me } = ui;
  const now = pickingSeat(room);
  const next = room.pickOrder.filter((seat) => !room.picks[seat])[1];
  const state = (seat) => {
    if (room.picks[seat]) return ["is-done", "Picked"];
    if (seat === now) return ["is-now", seat === me ? "Your turn" : "Picking"];
    return ["", seat === next ? "Next" : "Last"];
  };
  const seats = room.pickOrder.map((seat) => {
    const [status, label] = state(seat);
    const current = seat === now ? ' aria-current="step"' : "";
    const clock = seat === now ? "<time data-pick-clock></time>" : "";
    return `<li class="pick-seat p${seat + 1} ${status}"${current}>${portrait(ui, seat)}${seatBadge(seat)}<b>${esc(seatName(room, seat))}</b><small>${label}</small>${clock}</li>`;
  });
  return `<ol class="pick-order" aria-label="Pick order">${seats.join("")}</ol>`;
}

// Writes the time left for this pick next to the player who is picking (DraftUI.drawDeckClock).
export function drawRewardsClock(root, left) {
  const clock = root.querySelector("[data-pick-clock]");
  if (!clock) return;
  clock.textContent = clockText(left);
  clock.classList.toggle("low", left <= LOW_PICK_TIME);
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

// Everyone's points, last place and relics: the window behind the Standings button.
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
        `<tr><td>${seatBadge(seat)} ${esc(seatName(room, seat))}</td><td>${earned ? `+${earned[seat]}` : ""}</td><td><b>${points[seat]}</b> / ${MATCH_TARGET}</td><td>${matchesWon[seat]}</td><td><span class="draft-relic-set">${ui.relicIcons(seat)}</span></td></tr>`,
    );
  return `<table class="onslaught-table"><thead><tr><th>Player</th><th>Last game</th><th>Points</th><th>Matches won</th><th>Relics</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

function tileMarkup(ui, kind, value, index) {
  const { room, seat: me } = ui;
  const { name, art } = offerDetails(ui.content, kind, value);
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
  return `<section class="reward-row reward-${kind}s" style="--offers:${offers.length}"><h3>${title} <small>${help}</small></h3><div class="reward-tiles">${offers.map((value, index) => tileMarkup(ui, kind, value, index)).join("")}</div></section>`;
}

// One half of the bar: the chosen relic or pack, or an empty slot.
function choiceMarkup(ui, kind, choice) {
  const index = choice[kind];
  const label = kind === "relic" ? "Relic" : "Pack";
  if (index === undefined)
    return `<div class="choice-slot empty"><span class="offer-art"></span><span><small>${label}</small><b>Not chosen</b></span></div>`;
  const value = ui.room.offer[`${kind}s`][index];
  const { name, art } = offerDetails(ui.content, kind, value);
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
  return `<section class="onslaught-rewards ${kinds.length === 1 ? "packs-only" : ""}"><div class="reward-head"><h2>Draft ${room.round}</h2>${orderMarkup(ui)}<span class="reward-minimum">Deck ${deckMinimum(room.round)}+</span>${viewCards}</div>${resultMarkup(ui)}<div class="reward-rows">${kinds.map((kind) => rowMarkup(ui, kind)).join("")}</div>${barMarkup(ui, kinds)}</section>`;
}

// Shows what an offer does in the bar: the tile under the pointer or in focus, otherwise the last one chosen. Holding
// a tile opens the full window (DraftUI.installHold). Call after each draw.
export function wireRewards(ui) {
  const screen = ui.root.querySelector(".onslaught-rewards");
  const detail = screen?.querySelector("[data-offer-detail]");
  if (!detail) return;
  const show = (tile) => {
    if (!tile) return;
    const { kind, draftInspect } = tile.dataset;
    const { name, text } = offerDetails(ui.content, kind, draftInspect);
    detail.innerHTML = `<b>${esc(name)}</b> ${esc(text)}`;
  };
  const tileOf = (event) => event.target.closest?.("[data-draft-inspect]");
  for (const type of ["pointerover", "focusin"])
    screen.addEventListener(type, (event) => show(tileOf(event)));
  const { kind, index } = ui.lastChoice || {};
  show(
    screen.querySelector(
      `.reward-tile.selected[data-kind="${kind}"][data-index="${index}"]`,
    ),
  );
}
