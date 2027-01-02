// The shop between the games of a Draft Onslaught room (host setting "Shop"; docs/online-ideas/draft-onslaught.md on
// the online-ideas branch). Each player has a wallet (player.gold) and their own stock (player.shop), which only they
// are sent. The Worker draws the stock, sets the prices and does the buying. collector.mjs DraftRegistry keeps the
// room: room.onslaught.shop = { until, done } while a shop is open.
import {
  BOOSTER_SIZE,
  buildable,
  BASE_WORLD,
  drawWeighted,
  draftRelicsFor,
  loadout,
  openBooster,
  packCards,
  relicWeight,
  secureRandom,
} from "./draft-pool.mjs";
import {
  chosenChanges,
  createListRows,
  listedName,
  rerollRow,
} from "./onslaught-bans.mjs";
import { addHourfae } from "./onslaught-room.mjs";
import {
  copyLimit,
  withinLists,
} from "../../android/web/src/onslaught/onslaught-lists.js";
import { EXCLUDED_RELICS } from "./onslaught-room.mjs";
import { cardsById } from "./draft-cards.mjs";
import prices from "./shop-prices.json" with { type: "json" };

export const SHOP_TIME = 180000;
// How long after the clock ran out the shop closes, for a purchase already on its way.
export const SHOP_TIME_GRACE = 3000;
// A stock as in solo and Tag runs: singles from the player's own duelist pack, singles from everywhere (one of them
// removes Spells or Traps), packs and relics.
const FEATURED_SINGLES = 5;
const GENERAL_SINGLES = 4;
const PACK_COUNT = 3;
const RELIC_COUNT = 3;
const DEFAULT_TIER = 2;
const REROLL_PRICES = [10, 20, 40, 60, 100, 150];
const REROLL_PRICE_STEP = 50;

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

// `count` cards from `draw()`, skipping names in `used` and names the player already holds every allowed copy of.
function drawSingles(count, group, draw, { used, owned, lists }) {
  const singles = [];
  const mayStock = (id) => {
    const name = cardsById.get(id)?.name;
    return (
      name && !used.has(name) && (owned.get(name) || 0) < copyLimit(lists, name)
    );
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

// The player's character pack, or a random duelist's for a loadout without one.
function duelistPack({ character, variant }, world) {
  const { pack } = loadout(character, variant, world);
  return world.draftPacks.includes(pack) ? pack : randomOf(world.draftPacks);
}

const relicPrice = (key, world) =>
  prices.relics[key] ?? world.relics.find((relic) => relic.key === key).price;

function drawRelics(owned, version, world) {
  const relics = [];
  while (relics.length < RELIC_COUNT) {
    const free = draftRelicsFor(version, world).filter(
      (key) =>
        !EXCLUDED_RELICS.includes(key) &&
        !owned.includes(key) &&
        !relics.some(({ id }) => id === key),
    );
    if (!free.length) break;
    const id = drawWeighted(free, secureRandom, (key) =>
      relicWeight(key, world),
    );
    relics.push({ kind: "relic", id, price: relicPrice(id, world) });
  }
  return relics;
}

// `context` in this file: { relics, version, world, lists, round, decks } for one player: their relics (null in rooms
// without relics), the room's version, ban and limit lists and round, and the other players' Decks.
// The boosters in a stock. A shop opens with the player's character pack in the first place; every other booster is a
// random one, in rerolls too (user, 2027-01-02).
function drawPacks(ownPack, rerolls, world) {
  const packs = rerolls ? [] : [ownPack],
    others = [...world.setPacks, ...world.draftPacks];
  while (packs.length < PACK_COUNT)
    packs.push(
      randomOf(others.filter((id) => id !== ownPack && !packs.includes(id))),
    );
  return packs;
}

// The featured singles always come from the player's character pack, in rerolls too (user, 2027-01-02).
function drawStock(player, { relics, version, lists, world = BASE_WORLD }) {
  const skip = { used: new Set(), owned: ownedCopies(player.pool), lists };
  const ownPack = duelistPack(player, world);
  const packs = drawPacks(ownPack, player.shop.rerolls, world);
  const otherPacks = [...world.setPacks, ...world.draftPacks];
  const featured = packCards(ownPack);
  const stock = [
    ...drawSingles(
      FEATURED_SINGLES,
      "featured",
      (mayStock) => drawFrom(featured, mayStock),
      skip,
    ),
    ...drawSingles(
      1,
      "general",
      (mayStock) => drawFrom(prices.backrowRemoval, mayStock),
      skip,
    ),
    ...drawSingles(
      GENERAL_SINGLES,
      "general",
      (mayStock) => drawFrom(packCards(randomOf(otherPacks)), mayStock),
      skip,
    ),
    ...packs.map((id) => ({ kind: "pack", id, price: packPrice(id) })),
    ...(relics ? drawRelics(relics, version, world) : []),
  ];
  return stock.map((item) => ({ ...item, sold: false }));
}

// The largest Main Deck a player can build under the lists. A ban must not leave anyone without a legal Deck.
export function largestDeck({ pool, randomBoosters = [] }, lists) {
  const allowed = withinLists(pool, lists, listedName);
  return buildable(allowed) + BOOSTER_SIZE * randomBoosters.length;
}

const setStock = (shop, stock) =>
  Object.assign(shop, {
    // Tells a purchase made from an older stock apart.
    stockId: crypto.randomUUID(),
    stock,
    rerollPrice: rerollPrice(shop.rerolls),
  });

// Stocks a player's shop for a new round.
export function openShop(player, context) {
  player.packs = [];
  player.packIds = [];
  player.shop = { rerolls: 0, gained: 0, lists: createListRows(context) };
  setStock(player.shop, drawStock(player, context));
}

function pay(player, price) {
  if (price > player.gold) throw Error("Not enough coins.");
  player.gold -= price;
}

// Rerolls the stock, or with `row` "ban" or "limit" only that row's offers.
export function reroll(player, row, context) {
  const { shop } = player;
  if (row === "ban" || row === "limit") {
    const price = shop.lists[row].rerollPrice;
    if (price <= player.gold) rerollRow(shop.lists, row, context);
    pay(player, price);
    return;
  }
  pay(player, shop.rerollPrice);
  shop.rerolls++;
  setStock(shop, drawStock(player, context));
}

// The items a purchase names, as [{ kind, id, price, sold }].
function chosenItems({ stock, stockId }, body) {
  if (body.stockId !== stockId) throw Error("The stock has changed.");
  const items = Array.isArray(body.items) ? [...new Set(body.items)] : [];
  if (items.some((index) => !stock[index] || stock[index].sold))
    throw Error("That item is no longer for sale.");
  return items.map((index) => stock[index]);
}

// Buys everything in `body.items` (positions in the stock), body.ban and body.limit, or nothing. player.packs holds the
// boosters of this purchase, for the opening screen; `addRelic(key)` gives the player a relic.
export function buyItems(player, body, addRelic) {
  const { shop } = player;
  const items = chosenItems(shop, body);
  const changes = chosenChanges(shop.lists, body);
  if (!items.length && !changes.length) throw Error("Choose something to buy.");
  const bought = [...items, ...changes.map(({ change }) => change)];
  pay(
    player,
    bought.reduce((total, { price }) => total + price, 0),
  );
  for (const { row, change } of changes)
    shop.lists[row].bought = { ...change, at: Date.now() };
  const ids = (wanted) =>
    items.filter(({ kind }) => kind === wanted).map(({ id }) => id);
  const cardsBefore = player.pool.length;
  ids("relic").forEach(addRelic);
  player.packIds = ids("pack");
  player.packs = addHourfae(
    player.packIds.map((id) => openBooster(id)),
    player.pool,
    { packIds: player.packIds },
  );
  player.pool.push(...ids("card"), ...player.packs.flat());
  // The last cards of the pool are the new ones (draft-ui.js deckRun).
  shop.gained += player.pool.length - cardsBefore;
  for (const item of items) item.sold = true;
}
