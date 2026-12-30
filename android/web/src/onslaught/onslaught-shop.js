// The shop between the games of a three-player room (room setting "Shop"): a player's own stock on the left, their
// coins and the buttons on the right. The Worker decides stock, prices and purchases (onslaught-shop.mjs); this file
// draws the player's record (gold, shop) and marks what they want. draft-ui.js sends the requests.
import { ownedBadge } from "../shop/shop-badges.js";
import { esc } from "../survey/survey-common.js";
import { seatName } from "./onslaught-lobby.js";
import {
  offerDetails,
  seatBadge,
  wireOfferDetail,
} from "./onslaught-screen.js";

const MAX_COPIES = 3;
const DETAIL_HINT = "Tap an item to choose it. Hold it to read more.";
const STOCK_ROWS = [
  ["featured", "Featured stock"],
  ["general", "General stock"],
  ["pack", "Booster packs"],
  ["relic", "Relics"],
];

const coins = (amount) =>
  `<img class="price-coin" src="assets/ui/coins.png" alt=""><strong>${amount}</strong>`;

// The marked positions in the current stock. A new stock starts with none.
export function shopMarks(ui) {
  const { stockId } = ui.duelist.shop;
  if (ui.shopMarks?.stockId !== stockId)
    ui.shopMarks = { stockId, items: new Set() };
  return ui.shopMarks;
}

export function toggleMark(ui, index) {
  const { items } = shopMarks(ui);
  if (!items.delete(index)) items.add(index);
}

const markedItems = (ui) =>
  [...shopMarks(ui).items]
    .map((index) => ui.duelist.shop.stock[index])
    .filter((item) => item && !item.sold);

const totalPrice = (ui) =>
  markedItems(ui).reduce((total, { price }) => total + price, 0);

// The request body for buying what is marked.
export const purchase = (ui) => {
  const { stockId, items } = shopMarks(ui);
  return { stockId, items: [...items] };
};

const isDone = ({ room, seat }) => room.onslaught.shop.done[seat];

function ownedCopies(ui, id) {
  const { name } = ui.cardById(id) || {};
  return ui.duelist.pool.filter((other) => ui.cardById(other)?.name === name)
    .length;
}

function stockTile(ui, item, index) {
  const { kind, id, price, sold } = item;
  const { name, art } = offerDetails(ui, kind, id);
  const marked = !sold && shopMarks(ui).items.has(index);
  const left = ui.duelist.gold - totalPrice(ui);
  const tooDear = !sold && !marked && price > left;
  const status = [
    sold && "sold",
    marked && "selected",
    tooDear && "too-dear",
  ].filter(Boolean);
  const owned = kind === "card" ? ownedCopies(ui, id) : 0;
  const disabled = sold || tooDear || isDone(ui);
  const label = sold
    ? `${name}, sold`
    : `${name}, ${price} coins${tooDear ? ", not enough coins" : ""}`;
  return `<button class="shop-tile is-${kind} ${status.join(" ")}" data-collector="shop-mark" data-index="${index}" data-kind="${kind}" data-draft-inspect="${esc(id)}" aria-pressed="${marked}" aria-label="${esc(label)}" ${disabled ? 'aria-disabled="true"' : ""}><span class="offer-art">${art}</span><span class="price-badge">${sold ? "SOLD" : coins(price)}</span>${owned ? ownedBadge(owned, MAX_COPIES) : ""}<span class="offer-check" aria-hidden="true"></span>${kind === "card" ? "" : `<b>${esc(name)}</b>`}</button>`;
}

function stockMarkup(ui) {
  const items = ui.duelist.shop.stock.map((item, index) => ({ item, index }));
  return STOCK_ROWS.map(([row, title]) => {
    const tiles = items.filter(({ item }) => (item.group || item.kind) === row);
    if (!tiles.length) return "";
    return `<section class="shop-row shop-row-${row}" style="--offers:${tiles.length}"><h3>${title}</h3><div class="shop-tiles" data-keep-scroll="${row}">${tiles.map(({ item, index }) => stockTile(ui, item, index)).join("")}</div></section>`;
  }).join("");
}

function playersMarkup(ui) {
  const { room } = ui;
  return `<ul class="shop-players">${room.onslaught.shop.done
    .map(
      (done, seat) =>
        `<li class="${done ? "is-done" : ""}">${seatBadge(seat)}<b>${esc(seatName(room, seat))}</b><small>${done ? "Done" : "Shopping"}</small></li>`,
    )
    .join("")}</ul>`;
}

// What the last game paid this player.
function earnedMarkup({ room, seat }) {
  const earned = room.games?.at(-1)?.coins?.[seat];
  if (!earned) return "";
  return `<p class="shop-earned">Last game: <b>+${earned.place}</b> for your place, <b>+${earned.actions}</b> for actions</p>`;
}

function counterMarkup(ui) {
  const { gold, shop } = ui.duelist;
  const total = totalPrice(ui);
  const done = isDone(ui);
  const online = ui.paired();
  const buy = `<button class="shop-buy-marked ${total ? "gold-action" : ""}" data-collector="shop-buy" ${total && !done && online ? "" : "disabled"}><b>Buy</b><span>${coins(total)}</span></button>`;
  const next = done
    ? '<button class="shop-finish" data-collector="shop-back">Keep shopping</button>'
    : `<button class="shop-finish ${total ? "" : "gold-action"}" data-collector="shop-done" ${online ? "" : "disabled"}>Next</button>`;
  return `<aside class="shop-side"><div class="shop-wallet"><span class="shop-coins" aria-label="${gold} coins">${coins(gold)}</span><time data-screen-clock></time></div>${earnedMarkup(ui)}<p class="shop-left" role="status">${done ? "Waiting for the other players…" : total ? `${gold - total} coins left after this` : ""}</p>${buy}${next}<div class="shop-tools"><button data-collector="shop-reroll" ${shop.rerollPrice > gold || done ? "disabled" : ""}><b>Reroll stock</b><span>${coins(shop.rerollPrice)}</span></button><button data-collector="edit">Edit deck</button></div>${playersMarkup(ui)}</aside>`;
}

export function shopMarkup(ui) {
  return `<section class="onslaught-shop"><div class="shop-goods" data-keep-scroll="goods">${stockMarkup(ui)}</div>${counterMarkup(ui)}<p class="offer-detail" data-offer-detail>${DETAIL_HINT}</p></section>`;
}

// Starts the description with the item marked last. Call after each draw.
export function wireShop(ui) {
  const last = [...shopMarks(ui).items].at(-1);
  wireOfferDetail(
    ui,
    ui.root.querySelector(`.shop-tile.selected[data-index="${last}"]`),
  );
}
