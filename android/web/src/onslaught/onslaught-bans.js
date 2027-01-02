// The Ban list tab of the shop between three-player games, the marks on banned and limited cards, and the notice of
// what changed when the shop closed. Offers and prices come from the Worker (onslaught-bans.mjs).
import { esc } from "../survey/survey-common.js";
import { LIST_PRICES, MAX_COPIES, copyLimit } from "./onslaught-lists.js";
import { incompatibleButton } from "./onslaught-incompatible.js";
import { coins, offerDetails } from "./onslaught-screen.js";

const LIMIT_NAMES = {
  0: "Banned",
  1: "Limited to 1 copy",
  2: "Limited to 2 copies",
};
const ROWS = {
  ban: {
    title: "Ban a card",
    help: "No Deck may hold it from the next game on, yours included.",
    empty: "No card to ban this time.",
  },
  limit: {
    title: "Limit a card",
    help: "Every Deck may hold only this many copies from the next game on.",
    empty: "No card to limit: nobody else plays 2 or more copies.",
  },
};

export const roomLists = (ui) => ui.room?.onslaught?.lists || [];

// The round mark on a listed card, as on official card lists: a ring with a bar, 1 or 2. Nothing for other cards.
export const limitMark = (limit) =>
  limit < MAX_COPIES
    ? `<i class="limit-mark limit-mark-${limit}" role="img" aria-label="${LIMIT_NAMES[limit]}" title="${LIMIT_NAMES[limit]}">${limit || ""}</i>`
    : "";

export const cardLimitMark = (ui, name) =>
  limitMark(copyLimit(roomLists(ui), name));

const cardArt = (ui, id) => offerDetails(ui, "card", id).art;

// What buying this change does, in a few words.
const changeLabel = ({ limit, lift }) => {
  if (lift) return limit ? "Lift limit" : "Lift ban";
  return limit ? LIMIT_NAMES[limit] : "Ban";
};

// "Ban Pot of Greed" and so on.
const changeSummary = (change) => `${changeLabel(change)}: ${change.name}`;

function choiceButton(ui, row, offer, limit, closed) {
  const price = LIST_PRICES[limit];
  const mark = ui.shopMarks[row];
  const marked = mark?.id === offer.id && mark.limit === limit;
  const { lift = false, limits } = offer;
  const label =
    lift || row === "ban"
      ? changeLabel({ limit, lift })
      : `${limit} ${limit === 1 ? "copy" : "copies"}`;
  const tooDear = !marked && price > ui.shopCoinsLeft + (mark?.price || 0);
  return `<button class="list-choice ${marked ? "selected" : ""} ${tooDear ? "too-dear" : ""}" data-collector="shop-list-mark" data-row="${row}" data-id="${offer.id}" data-limit="${limit}" aria-pressed="${marked}" aria-label="${esc(`${label}, ${offer.name}, ${price} coins`)}" ${closed || tooDear ? "disabled" : ""}><span>${row === "limit" && !lift ? limitMark(limit) : ""}<em>${label}</em></span><span class="list-price">${coins(price)}</span></button>`;
}

function offerTile(ui, row, offer, closed) {
  const { id, name, limits, lift } = offer;
  const marked = ui.shopMarks[row]?.id === id;
  const listed = cardLimitMark(ui, name);
  return `<div class="list-offer ${marked ? "selected" : ""} ${lift ? "is-lift" : ""}"><button class="list-card" data-collector="shop-list-card" data-row="${row}" data-id="${id}" data-kind="card" data-draft-inspect="${id}" aria-label="${esc(name)}"><span class="offer-art">${cardArt(ui, id)}</span>${listed}${lift ? '<span class="lift-ribbon">On the list</span>' : ""}</button><div class="list-choices">${limits.map((limit) => choiceButton(ui, row, offer, limit, closed)).join("")}</div></div>`;
}

function boughtMarkup(ui, bought) {
  return `<div class="list-bought"><span class="offer-art">${cardArt(ui, bought.id)}${bought.lift ? "" : limitMark(bought.limit)}</span><p><b>${esc(changeSummary(bought))}</b><span>Starts with the next game. This row opens again in the next shop.</span></p></div>`;
}

function rowMarkup(ui, row, closed) {
  const { offers, bought, rerollPrice } = ui.duelist.shop.lists[row];
  const { title, help, empty } = ROWS[row];
  const reroll = `<button class="list-reroll" data-collector="shop-reroll" data-row="${row}" ${closed || bought || rerollPrice > ui.duelist.gold ? "disabled" : ""}>Reroll <span class="list-price">${coins(rerollPrice)}</span></button>`;
  const tiles = offers.map((offer) => offerTile(ui, row, offer, closed));
  const body = bought
    ? boughtMarkup(ui, bought)
    : tiles.length
      ? `<div class="list-offers" data-keep-scroll="${row}">${tiles.join("")}</div>`
      : `<p class="list-empty">${empty}</p>`;
  return `<section class="list-row list-row-${row}"><header><h3>${title}</h3><p>${help}</p>${bought ? "" : reroll}</header>${body}</section>`;
}

function currentLists(ui) {
  const lists = roomLists(ui)
    .filter(({ fixed }) => !fixed)
    .toSorted((a, b) => a.limit - b.limit);
  const entries = lists.map(
    ({ id, name, limit }) =>
      `<li><button data-kind="card" data-draft-inspect="${id}" data-collector="shop-list-card" data-id="${id}" aria-label="${esc(`${name}: ${LIMIT_NAMES[limit]}`)}">${cardArt(ui, id)}${limitMark(limit)}</button></li>`,
  );
  return `<section class="list-now"><h3>On the list now</h3>${entries.length ? `<ul data-keep-scroll="lists">${entries.join("")}</ul>` : '<p class="list-empty">No card is banned or limited yet.</p>'}${incompatibleButton()}</section>`;
}

// `closed`: the player is done shopping.
export const bansMarkup = (ui, closed) =>
  `<div class="shop-lists" data-keep-scroll="goods">${rowMarkup(ui, "ban", closed)}${rowMarkup(ui, "limit", closed)}${currentLists(ui)}</div>`;

// True while the tab has something this player can still buy.
export const canBuyChange = ({ duelist: { shop, gold } }) =>
  Object.values(shop.lists).some(
    ({ offers, bought }) =>
      !bought &&
      offers.some(({ limits }) =>
        limits.some((limit) => LIST_PRICES[limit] <= gold),
      ),
  );

// The offer behind a mark ({ id, limit }) as the change it buys, or null once it is gone.
export function markedChange(ui, row) {
  const mark = ui.shopMarks[row];
  const { offers, bought } = ui.duelist.shop.lists[row];
  const offer = !bought && offers.find(({ id }) => id === mark?.id);
  if (!offer || !offer.limits.includes(mark.limit)) return null;
  const { id, name, lift = false } = offer;
  return { id, name, lift, limit: mark.limit, price: LIST_PRICES[mark.limit] };
}

// What the shop changed on the lists, and the coins that brought this player; "" when nothing happened.
export function listNewsMarkup(ui) {
  const news = ui.room.onslaught.listNews || [];
  const { owner = 0, refund = 0 } = ui.duelist.listCoins || {};
  if (!news.length) return "";
  const rows = news.map(
    (change) =>
      `<li>${cardArt(ui, change.id)}${change.lift ? "" : limitMark(change.limit)}<span><b>${esc(change.name)}</b>${change.lift ? "Off the list" : LIMIT_NAMES[change.limit]}</span></li>`,
  );
  const paid = [
    owner && `<p>+${owner} coins: a card of your Deck was banned.</p>`,
    refund && `<p>+${refund} coins back: someone else bought it too.</p>`,
  ];
  return `<ul class="list-news">${rows.join("")}</ul>${paid.filter(Boolean).join("")}<p>Copies over the limit were taken out of your Deck. They stay in your collection.</p>`;
}
