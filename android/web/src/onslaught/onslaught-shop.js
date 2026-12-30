// The shop between the games of a three-player room (room setting "Shop"): a player's own stock, or the Ban list tab
// (onslaught-bans.js), on the left, their coins and the buttons on the right. The Worker decides stock, prices and
// purchases (onslaught-shop.mjs); this file draws the player's record (gold, shop) and marks what they want.
// draft-ui.js sends the requests.
import { ownedBadge } from "../shop/shop-badges.js";
import { esc } from "../survey/survey-common.js";
import {
  bansMarkup,
  canBuyChange,
  cardLimitMark,
  changeSummary,
  markedChange,
  roomLists,
} from "./onslaught-bans.js";
import { copyLimit } from "./onslaught-lists.js";
import { hexMarkup } from "./onslaught-hex-panel.js";
import { onslaughtAwayMarkup, seatName } from "./onslaught-lobby.js";
import {
  coins,
  offerDetails,
  seatBadge,
  wireOfferDetail,
} from "./onslaught-screen.js";

const DETAIL_HINTS = {
  stock: "Tap an item to choose it. Hold it to read more.",
  bans: "Bans and limits apply to every Deck from the next game on, yours too. Tap a card to read it.",
};
const LIST_ROWS = ["ban", "limit"];
const STOCK_ROWS = [
  ["featured", "Featured stock"],
  ["general", "General stock"],
  ["pack", "Booster packs"],
  ["relic", "Relics"],
];

// What the player marked: positions in the current stock, and one change per row of the Ban list tab. Marks on things
// that are gone are dropped.
function shopMarks(ui) {
  const { stockId } = ui.duelist.shop;
  ui.shopMarks ??= {};
  if (ui.shopMarks.stockId !== stockId)
    Object.assign(ui.shopMarks, { stockId, items: new Set() });
  for (const row of LIST_ROWS) ui.shopMarks[row] = markedChange(ui, row);
  return ui.shopMarks;
}

export function toggleMark(ui, index) {
  const { items } = shopMarks(ui);
  if (!items.delete(index)) items.add(index);
}

// Marks a ban or limit ({ row, id, limit } as strings), or takes the same mark off again.
export function markChange(ui, { row, id, limit }) {
  const marks = shopMarks(ui);
  const wanted = { id: Number(id), limit: Number(limit) };
  const same =
    marks[row]?.id === wanted.id && marks[row].limit === wanted.limit;
  marks[row] = same ? null : wanted;
}

const markedItems = (ui) =>
  [...shopMarks(ui).items]
    .map((index) => ui.duelist.shop.stock[index])
    .filter((item) => item && !item.sold);

const markedChanges = (ui) => {
  const marks = shopMarks(ui);
  return LIST_ROWS.map((row) => marks[row]).filter(Boolean);
};

const totalPrice = (ui) =>
  [...markedItems(ui), ...markedChanges(ui)].reduce(
    (total, { price }) => total + price,
    0,
  );

// The request body for buying what is marked.
export function purchase(ui) {
  const { stockId, ban, limit } = shopMarks(ui);
  const { stock } = ui.duelist.shop;
  const items = [...ui.shopMarks.items].filter((index) => !stock[index]?.sold);
  return { stockId, items, ban, limit };
}

const isDone = ({ room, seat }) => room.onslaught.shop.done[seat];

function ownedCopies(ui, id) {
  const { name } = ui.cardById(id) || {};
  return ui.duelist.pool.filter((other) => ui.cardById(other)?.name === name)
    .length;
}

// What a card tile shows on top of the picture: copies owned, and its mark if it is limited.
function cardBadges(ui, id, name) {
  const owned = ownedCopies(ui, id);
  return `${owned ? ownedBadge(owned, copyLimit(roomLists(ui), name)) : ""}${cardLimitMark(ui, name)}`;
}

function stockTile(ui, item, index) {
  const { kind, id, price, sold } = item;
  const { name, art } = offerDetails(ui, kind, id);
  const marked = !sold && shopMarks(ui).items.has(index);
  const tooDear = !sold && !marked && price > ui.shopCoinsLeft;
  const status = [
    sold && "sold",
    marked && "selected",
    tooDear && "too-dear",
  ].filter(Boolean);
  const disabled = sold || tooDear || isDone(ui);
  const label = sold
    ? `${name}, sold`
    : `${name}, ${price} coins${tooDear ? ", not enough coins" : ""}`;
  return `<button class="shop-tile is-${kind} ${status.join(" ")}" data-collector="shop-mark" data-index="${index}" data-kind="${kind}" data-draft-inspect="${esc(id)}" aria-pressed="${marked}" aria-label="${esc(label)}" ${disabled ? 'aria-disabled="true"' : ""}><span class="offer-art">${art}</span><span class="price-badge">${sold ? "SOLD" : coins(price)}</span>${kind === "card" ? cardBadges(ui, id, name) : `<b>${esc(name)}</b>`}<span class="offer-check" aria-hidden="true"></span></button>`;
}

function stockMarkup(ui) {
  const items = ui.duelist.shop.stock.map((item, index) => ({ item, index }));
  const rows = STOCK_ROWS.map(([row, title]) => {
    const tiles = items.filter(({ item }) => (item.group || item.kind) === row);
    if (!tiles.length) return "";
    return `<section class="shop-row shop-row-${row}" style="--offers:${tiles.length}"><h3>${title}</h3><div class="shop-tiles" data-keep-scroll="${row}">${tiles.map(({ item, index }) => stockTile(ui, item, index)).join("")}</div></section>`;
  });
  return `<div class="shop-goods" data-keep-scroll="goods">${rows.join("")}</div>`;
}

function playersMarkup(ui) {
  const { room } = ui;
  const status = (done, seat) => {
    if (room.missing?.includes(seat)) return "Skipped";
    return done ? "Done" : "Shopping";
  };
  return `<ul class="shop-players">${room.onslaught.shop.done
    .map(
      (done, seat) =>
        `<li class="${done ? "is-done" : ""}">${seatBadge(seat)}<b>${esc(seatName(room, seat))}</b><small>${status(done, seat)}</small></li>`,
    )
    .join("")}</ul>`;
}

// What the last game paid this player.
function earnedMarkup({ room, seat }) {
  const earned = room.games?.at(-1)?.coins?.[seat];
  if (!earned) return "";
  return `<p class="shop-earned">Last game: <b>+${earned.place}</b> for your place, <b>+${earned.actions}</b> for actions</p>`;
}

function basketMarkup(ui) {
  const names = [
    ...markedItems(ui).map(({ kind, id }) => offerDetails(ui, kind, id).name),
    ...markedChanges(ui).map(changeSummary),
  ];
  return `<ul class="shop-basket">${names.map((name) => `<li>${esc(name)}</li>`).join("")}</ul>`;
}

function counterMarkup(ui) {
  const { gold, shop } = ui.duelist;
  const total = totalPrice(ui);
  const done = isDone(ui);
  const online = ui.paired();
  const status = done
    ? "Waiting for the other players…"
    : total
      ? `${gold - total} coins left after this`
      : "";
  const buy = `<button class="shop-buy-marked ${total ? "gold-action" : ""}" data-collector="shop-buy" ${total && !done && online ? "" : "disabled"}><b>Buy</b><span>${coins(total)}</span></button>`;
  const next = done
    ? '<button class="shop-finish" data-collector="shop-back">Keep shopping</button>'
    : `<button class="shop-finish ${total ? "" : "gold-action"}" data-collector="shop-done" ${online ? "" : "disabled"}>Done shopping</button>`;
  // On the Ban list tab each row has its own reroll.
  const reroll =
    ui.shopTab === "bans"
      ? ""
      : `<button data-collector="shop-reroll" ${shop.rerollPrice > gold || done ? "disabled" : ""}><b>Reroll stock</b><span>${coins(shop.rerollPrice)}</span></button>`;
  return `<aside class="shop-side"><div class="shop-wallet"><span class="shop-coins" role="img" aria-label="${gold} coins">${coins(gold)}</span><time data-screen-clock></time></div>${earnedMarkup(ui)}${basketMarkup(ui)}<p class="shop-left" role="status">${status}</p>${buy}${next}<div class="shop-tools">${reroll}<button data-collector="edit">Edit deck</button></div>${onslaughtAwayMarkup(ui.room)}${hexMarkup(ui)}${playersMarkup(ui)}</aside>`;
}

function tabsMarkup(ui, bans) {
  const tab = (name, label, selected, dot) =>
    `<button role="tab" data-collector="shop-tab" data-tab="${name}" aria-selected="${selected}">${label}${dot ? '<i class="tab-dot" role="img" aria-label="Something to buy"></i>' : ""}</button>`;
  return `<div class="shop-tabs" role="tablist">${tab("stock", "Stock", !bans, false)}${tab("bans", "Ban list", bans, canBuyChange(ui))}</div>`;
}

export function shopMarkup(ui) {
  const bans = ui.shopTab === "bans";
  // Coins not yet spoken for by what is marked: tiles dearer than this cannot be marked.
  ui.shopCoinsLeft = ui.duelist.gold - totalPrice(ui);
  return `<section class="onslaught-shop ${bans ? "is-bans" : ""}">${tabsMarkup(ui, bans)}${bans ? bansMarkup(ui, isDone(ui)) : stockMarkup(ui)}${counterMarkup(ui)}<p class="offer-detail" data-offer-detail>${DETAIL_HINTS[bans ? "bans" : "stock"]}</p></section>`;
}

// Starts the description with the item marked last. Call after each draw.
export function wireShop(ui) {
  const last = [...shopMarks(ui).items].at(-1);
  wireOfferDetail(
    ui,
    ui.root.querySelector(`.shop-tile.selected[data-index="${last}"]`),
  );
}
