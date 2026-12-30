// The shop between the games of a Draft Onslaught room (host setting "Shop"; docs/online-ideas/draft-onslaught.md on
// the online-ideas branch). Each player has a wallet (player.gold) and their own stock (player.shop), which only they
// are sent. The Worker draws the stock, sets the prices and does the buying. collector.mjs DraftRegistry keeps the
// room: room.onslaught.shop = { until, done } while a shop is open.
import {
  DRAFT_PACKS,
  DRAFT_RELIC_WEIGHTS,
  drawWeighted,
  draftRelicsFor,
  loadout,
  openBooster,
  packCards,
  secureRandom,
  SET_PACKS,
} from "./draft-pool.mjs";
import cards from "./collector-cards.json" with { type: "json" };
import prices from "./shop-prices.json" with { type: "json" };

export const SHOP_TIME = 180000;
// How long after the clock ran out the shop closes, for a purchase already on its way.
export const SHOP_TIME_GRACE = 3000;
// A stock as in solo and Tag runs: singles from the player's own duelist pack, singles from everywhere (one of them
// removes Spells or Traps), packs and relics.
const FEATURED_SINGLES = 5;
const GENERAL_SINGLES = 4;
const SET_PACK_COUNT = 2;
const RELIC_COUNT = 3;
const MAX_COPIES = 3;
const DEFAULT_TIER = 2;
const REROLL_PRICES = [10, 20, 40, 60, 100, 150];
const REROLL_PRICE_STEP = 50;

const cardsById = new Map(cards.map((card) => [card.id, card]));
const randomInt = (low, high) =>
  low + Math.floor(secureRandom() * (high - low + 1));
const randomOf = (items) => items[randomInt(0, items.length - 1)];

// Coins for the next reroll of the stock after `count` rerolls.
export const rerollPrice = (count) =>
  REROLL_PRICES[count] ??
  REROLL_PRICES.at(-1) + REROLL_PRICE_STEP * (count - REROLL_PRICES.length + 1);

const cardPrice = (id) =>
  randomInt(...prices.tierRanges[prices.cardTiers[id] ?? DEFAULT_TIER]);

const packPrice = (id) =>
  prices.weakPacks.includes(id)
    ? randomInt(...prices.weakPackPrice)
    : prices.packPrice;

// Copies the player owns per card name.
function ownedCopies(pool) {
  const copies = new Map();
  for (const id of pool) {
    const name = cardsById.get(id)?.name;
    if (name) copies.set(name, (copies.get(name) || 0) + 1);
  }
  return copies;
}

// `count` cards from `draw()`, skipping names in `used` and names the player already holds three of.
function drawSingles(count, group, draw, used, owned) {
  const singles = [];
  const mayStock = (id) => {
    const name = cardsById.get(id)?.name;
    return name && !used.has(name) && (owned.get(name) || 0) < MAX_COPIES;
  };
  for (let i = 0; i < count; i++) {
    const id = draw(mayStock);
    if (id === undefined) continue;
    used.add(cardsById.get(id).name);
    singles.push({ kind: "card", id, group, price: cardPrice(id) });
  }
  return singles;
}

const drawFrom = (ids, mayStock) => {
  const free = ids.filter(mayStock);
  return free.length ? drawWeighted(free, secureRandom) : undefined;
};

// The pack a loadout's featured singles come from; loadouts without one get a random duelist's.
function duelistPack({ character, variant }) {
  const { pack } = loadout(character, variant);
  return DRAFT_PACKS.includes(pack) ? pack : randomOf(DRAFT_PACKS);
}

function drawRelics(owned, version) {
  const relics = [];
  while (relics.length < RELIC_COUNT) {
    const free = draftRelicsFor(version).filter(
      (key) => !owned.includes(key) && !relics.some(({ id }) => id === key),
    );
    if (!free.length) break;
    const id = drawWeighted(
      free,
      secureRandom,
      (key) => DRAFT_RELIC_WEIGHTS[key],
    );
    relics.push({ kind: "relic", id, price: prices.relics[id] });
  }
  return relics;
}

// `relics`: the player's relics, or null in rooms without relics.
function drawStock(player, relics, version) {
  const used = new Set();
  const owned = ownedCopies(player.pool);
  const featured = packCards(duelistPack(player));
  const packs = [randomOf(DRAFT_PACKS)];
  while (packs.length <= SET_PACK_COUNT)
    packs.push(randomOf(SET_PACKS.filter((id) => !packs.includes(id))));
  const stock = [
    ...drawSingles(
      FEATURED_SINGLES,
      "featured",
      (mayStock) => drawFrom(featured, mayStock),
      used,
      owned,
    ),
    ...drawSingles(
      1,
      "general",
      (mayStock) => drawFrom(prices.backrowRemoval, mayStock),
      used,
      owned,
    ),
    ...drawSingles(
      GENERAL_SINGLES,
      "general",
      (mayStock) =>
        drawFrom(packCards(randomOf([...SET_PACKS, ...DRAFT_PACKS])), mayStock),
      used,
      owned,
    ),
    ...packs.map((id) => ({ kind: "pack", id, price: packPrice(id) })),
    ...(relics ? drawRelics(relics, version) : []),
  ];
  return stock.map((item) => ({ ...item, sold: false }));
}

const setStock = (shop, stock) =>
  Object.assign(shop, {
    // Tells a purchase made from an older stock apart.
    stockId: crypto.randomUUID(),
    stock,
    rerollPrice: rerollPrice(shop.rerolls),
  });

// Stocks a player's shop for a new round.
export function openShop(player, relics, version) {
  player.packs = [];
  player.packIds = [];
  player.shop = { rerolls: 0, gained: 0 };
  setStock(player.shop, drawStock(player, relics, version));
}

function pay(player, price) {
  if (price > player.gold) throw Error("Not enough coins.");
  player.gold -= price;
}

export function rerollStock(player, relics, version) {
  const { shop } = player;
  pay(player, shop.rerollPrice);
  shop.rerolls++;
  setStock(shop, drawStock(player, relics, version));
}

// The items a purchase names, as [{ kind, id, price, sold }].
function chosenItems({ stock, stockId }, body) {
  if (body.stockId !== stockId) throw Error("The stock has changed.");
  const items = Array.isArray(body.items) ? [...new Set(body.items)] : [];
  if (items.some((index) => !stock[index] || stock[index].sold))
    throw Error("That item is no longer for sale.");
  return items.map((index) => stock[index]);
}

// Buys everything in `body.items` (positions in the stock) or nothing. player.packs holds the boosters of this
// purchase, for the opening screen; `addRelic(key)` gives the player a relic.
export function buyItems(player, body, addRelic) {
  const { shop } = player;
  const items = chosenItems(shop, body);
  if (!items.length) throw Error("Choose something to buy.");
  pay(
    player,
    items.reduce((total, { price }) => total + price, 0),
  );
  const ids = (wanted) =>
    items.filter(({ kind }) => kind === wanted).map(({ id }) => id);
  const cardsBefore = player.pool.length;
  ids("relic").forEach(addRelic);
  player.packIds = ids("pack");
  player.packs = player.packIds.map((id) => openBooster(id));
  player.pool.push(...ids("card"), ...player.packs.flat());
  // The last cards of the pool are the new ones (draft-ui.js deckRun).
  shop.gained += player.pool.length - cardsBefore;
  for (const item of items) item.sold = true;
}
