// The shop between the games of a three-player room (room setting "Shop"): the solo shop's page, shopkeeper and all, with
// this player's own stock. The header holds the players and the clock; the Ban list button swaps the shelves for the
// bans and limits (onslaught-bans.js), which are paid with the same BUY button. The Worker decides stock, prices and
// purchases (onslaught-shop.mjs); this file draws the player's record (gold, shop) and marks what they want.
// draft-ui.js sends the requests.
import { purchaseCoins } from "../audio/counter-audio.js";
import { playRerollSound } from "../audio/ui-sounds.js";
import { hourglassIcon, swordsIcon } from "../campaign/encounter-reveal.js";
import { t } from "../core/i18n.js";
import * as juice from "../duel/juice.js";
import { polishShop } from "../duel/presentation-polish.js";
import { chatSlot } from "../multiplayer/online-chat.js";
import { coinLabel } from "../shop/coin-label.js";
import { ownedBadge } from "../shop/shop-badges.js";
import { isShopUltra } from "../shop/shop-ultra.js";
import * as keeperTalk from "../shop/shopkeeper-talk.js";
import { esc } from "../survey/survey-common.js";
import {
  bansMarkup,
  canBuyChange,
  cardLimitMark,
  markedChange,
  roomLists,
} from "./onslaught-bans.js";
import { copyLimit } from "./onslaught-lists.js";
import { hexMarkup } from "./onslaught-hex-panel.js";
import { onslaughtAwayMarkup, seatName } from "./onslaught-lobby.js";
import { saveButton, seatRequest } from "./onslaught-save-controls.js";
import { coins, offerDetails, seatBadge } from "./onslaught-screen.js";

const LIST_ROWS = ["ban", "limit"];
// What the solo shop calls the kinds of this stock.
const SOLO_KINDS = { card: "single", relic: "artifact", pack: "pack" };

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

// The stock item of a tile as the solo shop's hover details (mobile.js) know it; nothing for a tile of the solo shop.
export function onslaughtShopItem({ dataset: { kind, draftInspect } }) {
  return draftInspect && { kind: SOLO_KINDS[kind], id: draftInspect };
}

// The item as the solo shop's helpers know it.
function soloItem({ content }, item) {
  const solo = { ...item, kind: SOLO_KINDS[item.kind] };
  return { ...solo, ultra: isShopUltra(solo, content.cards) };
}

function product(ui, { item, index }) {
  const { kind, id, price, sold } = item;
  const { name, art } = offerDetails(ui, kind, id);
  const chosen = !sold && shopMarks(ui).items.has(index);
  const tooDear = !sold && !chosen && price > ui.shopCoinsLeft;
  const disabled = sold || tooDear || isDone(ui);
  const { ultra } = soloItem(ui, item);
  const classes = [
    "shop-product",
    sold && "sold",
    chosen && "chosen",
    tooDear && "fx-cant-afford",
    ultra && "shop-ultra",
  ].filter(Boolean);
  const label = sold ? `${name}, sold` : `Select ${name}`;
  return `<div class="${classes.join(" ")}"><div class="product-art" data-collector="shop-mark" data-index="${index}" data-kind="${kind}" data-draft-inspect="${esc(id)}" ${disabled ? 'aria-disabled="true"' : ""}>${art}<span class="price-badge">${sold ? "SOLD" : coins(price)}</span>${kind === "card" ? cardBadges(ui, id, name) : ""}<button class="purchase-check" role="checkbox" aria-checked="${chosen}" aria-label="${esc(label)}" data-collector="shop-mark" data-index="${index}" ${disabled ? "disabled" : ""}><span class="purchase-tick" aria-hidden="true"></span></button></div>${kind === "relic" ? `<small>${esc(name)}</small>` : ""}</div>`;
}

// The stock's items of one group or kind, each with its position in the stock.
const stockOf = (ui, row) =>
  ui.duelist.shop.stock
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => (item.group || item.kind) === row);

function shelvesMarkup(ui) {
  const products = (row) =>
    stockOf(ui, row)
      .map((entry) => product(ui, entry))
      .join("");
  return `<div class="shop-stock"><h3>Featured stock</h3><div class="shelf singles-featured">${products("featured")}</div><h3 class="general-stock-heading">General stock</h3><div class="shelf singles-general" style="--single-columns:${Math.max(1, stockOf(ui, "general").length)}">${products("general")}</div><h3 class="booster-heading">Booster packs</h3><div class="packs" style="--pack-columns:${stockOf(ui, "pack").length}">${products("pack")}</div></div>`;
}

// Who is still shopping, as badges beside the clock.
function playersMarkup({ room }) {
  const status = (done, seat) => {
    if (room.missing?.includes(seat)) return "Skipped";
    return done ? "Done" : "Shopping";
  };
  return `<ul class="shop-players">${room.onslaught.shop.done
    .map((done, seat) => {
      const state = status(done, seat);
      const label = esc(`${seatName(room, seat)}: ${t(state)}`);
      return `<li class="is-${state.toLowerCase()}" title="${label}" aria-label="${label}">${seatBadge(seat)}</li>`;
    })
    .join("")}</ul>`;
}

// What the last game paid this player, under their coins.
function earnedMarkup({ room, seat }) {
  const earned = room.games?.at(-1)?.coins?.[seat];
  if (!earned) return "";
  return `<p class="shop-earned">Last game: <b>+${earned.place}</b> for your place, <b>+${earned.actions}</b> for actions</p>`;
}

function nextButton(ui, total) {
  const done = isDone(ui);
  const label = done ? "Keep shopping" : "Done shopping";
  // Marked things are not bought yet, so leaving is not the main action then.
  return `<button class="shop-next ${done ? "is-waiting" : ""} ${total ? "has-basket" : ""}" data-collector="${done ? "shop-back" : "shop-done"}" aria-label="${label}" title="${label}" ${done || ui.paired() ? "" : "disabled"}>${done ? hourglassIcon("shop-next-swords") : swordsIcon("shop-next-swords")}</button>`;
}

const rerollButton = (price, gold, done, className) =>
  `<button class="${className}" data-collector="shop-reroll" aria-label="Reroll entire shop for ${price} coins" title="Rerolls the entire shop" ${price > gold || done ? "disabled" : ""}><b>REROLL</b><span>${coins(price)}</span></button>`;

function counterMarkup(ui) {
  const { gold, shop } = ui.duelist;
  const total = totalPrice(ui);
  const done = isDone(ui);
  const canBuy = total && !done && ui.paired();
  const balance = coinLabel(gold);
  return `<div class="shop-counter"><button class="keeper secret-shopkeeper" data-collector="shop-poke" aria-label="Shopkeeper"><img src="assets/shopkeeper.png" alt="Shopkeeper"><span class="keeper-hit" data-collector="shop-poke" aria-hidden="true"></span></button><div class="shop-balance" aria-label="${balance} coins"><img src="assets/ui/coins.png" alt=""><strong>${balance}</strong></div>${earnedMarkup(ui)}<button class="primary shop-buy" data-collector="shop-buy" ${canBuy ? "" : "disabled"}><b>BUY</b><span>${coins(total)}</span></button>${rerollButton(shop.rerollPrice, gold, done, "shop-reroll-counter")}<button class="shop-edit-deck" data-collector="edit"><span>Edit deck</span></button>${nextButton(ui, total)}</div>`;
}

// The button that swaps the shelves and the ban list. It says when a change is marked or can be paid for.
function bansButton(ui, bans) {
  if (bans)
    return '<button class="shop-bans-button" data-collector="shop-tab" data-tab="stock">Back to stock</button>';
  const marked = markedChanges(ui).length;
  const hint = marked
    ? `<i class="bans-marked">${marked}</i>`
    : canBuyChange(ui)
      ? '<i class="bans-dot" role="img" aria-label="Something to buy"></i>'
      : "";
  return `<button class="shop-bans-button" data-collector="shop-tab" data-tab="bans">Ban list${hint}</button>`;
}

function sideMarkup(ui, bans) {
  const { gold, shop } = ui.duelist;
  const relics = stockOf(ui, "relic");
  const shelf = relics.length
    ? `<h3>Relics</h3><div class="relics">${relics.map((entry) => product(ui, entry)).join("")}</div>`
    : "";
  return `<aside>${counterMarkup(ui)}${shelf}<div class="shop-reference-buttons">${bansButton(ui, bans)}${saveButton(ui.room)}${rerollButton(shop.rerollPrice, gold, isDone(ui), "shop-reroll-landscape")}</div></aside>`;
}

export function shopMarkup(ui) {
  const bans = ui.shopTab === "bans";
  // Coins not yet spoken for by what is marked: things dearer than this cannot be marked.
  ui.shopCoinsLeft = ui.duelist.gold - totalPrice(ui);
  const classes = [
    "page shop shop-compact onslaught-shop",
    bans && "is-bans",
    !stockOf(ui, "relic").length && "relicless-shop",
  ].filter(Boolean);
  const notes = `${ui.status ? `<p role="status">${esc(ui.status)}</p>` : ""}${onslaughtAwayMarkup(ui.room, seatRequest(ui.room))}${hexMarkup(ui)}`;
  return `<div class="${classes.join(" ")}"><header><h2></h2><div class="tools">${playersMarkup(ui)}<time data-screen-clock></time><button data-collector="standings">Standings</button>${chatSlot()}<button data-collector="back">Back</button></div></header>${notes ? `<div class="shop-notes">${notes}</div>` : ""}<div class="shop-layout">${bans ? bansMarkup(ui, isDone(ui)) : shelvesMarkup(ui)}${sideMarkup(ui, bans)}</div></div>`;
}

// Counts the coins and places the shopkeeper, who greets each visit. Call after each draw.
export function wireShop(ui) {
  const visit = `onslaught:${ui.room.code}:${ui.room.game}`;
  polishShop(ui.root, visit, ui.duelist.gold);
  requestAnimationFrame(() => {
    keeperTalk.placeHitArea(ui.root.querySelector(".secret-shopkeeper"));
    keeperTalk.place();
  });
  if (visit === ui.shopVisit) return;
  ui.shopVisit = visit;
  keeperTalk.say("welcome");
}

// Coins, tiles and a word from the shopkeeper for a purchase. Call it before buying; run the result once the shop is
// drawn again and any boosters are open.
export function purchaseShow(ui) {
  const indexes = [...shopMarks(ui).items];
  const items = markedItems(ui).map((item) => soloItem(ui, item));
  return () => {
    purchaseCoins();
    if (!items.length) return;
    juice.buy(
      indexes.map((index) =>
        ui.root
          .querySelector(`.product-art[data-index="${index}"]`)
          ?.closest(".shop-product"),
      ),
      ui.root.querySelector(".shop-balance"),
      items.map(({ price }) => price),
    );
    keeperTalk.say(keeperTalk.purchaseLine(items));
  };
}

// The same for a reroll: the new stock spins in like a slot machine.
export function rerollShow(ui) {
  const previous = juice.shopArt(ui.root);
  return () => {
    if (!juice.reroll(ui.root, previous)) playRerollSound();
    keeperTalk.say("reroll");
  };
}

export const pokeShopkeeper = () => keeperTalk.say("poke");
export const leaveShopkeeper = () => keeperTalk.hush();
