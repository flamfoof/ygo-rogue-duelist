// The ban and limit offers of the shop between Draft Onslaught games (onslaught-shop.mjs; the rules both sides share
// are in onslaught-lists.js). A player's rows are player.shop.lists: { ban, limit }, each { offers, bought, rerolls,
// rerollPrice }. What everyone bought takes effect together when the shop closes (settleLists).
import { secureRandom } from "./draft-pool.mjs";
import { LIST_PRICES } from "../../android/web/src/onslaught/onslaught-lists.js";
import cards from "./collector-cards.json" with { type: "json" };
import hourfae from "../../assets/data/hourfae-cards.json" with { type: "json" };

const OFFERS = 3;
// Chance that one of the offers takes a listed card off its list, if there is one that may go.
const LIFT_CHANCE = 0.5;
// Shops a card stays listed before it can be offered again: not in the first one after it was added.
const SHOPS_BEFORE_LIFT = 2;
const REROLL_PRICES = [10, 20, 40];
// Coins for a player whose Deck held a card someone else banned.
export const OWNER_COINS = 30;

// The Hourfae can be banned like any card. They are never limited: a Deck holds 1 copy of each anyway.
const cardNames = new Map(
  [...cards, ...hourfae.cards].map(({ id, name }) => [id, name]),
);
// The name the lists know a card by. Random Pack cards, which only the clients know, have none and stay off the lists.
export const listedName = (id) => cardNames.get(id);

// Banned in every three-player room, and never offered to be lifted. Different Dimension Gate returns a monster to a
// player who may be sitting out, which the engine cannot do: the duel would stop for good.
const ALWAYS_BANNED = [56460688];

// The lists a new room starts with.
export const startingLists = () =>
  ALWAYS_BANNED.map((id) => ({
    id,
    name: listedName(id),
    limit: 0,
    round: 0,
    fixed: true,
  }));

function shuffled(items) {
  return items
    .map((item) => ({ item, order: secureRandom() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

const deckIds = ({ main = [], extra = [] }) => [...main, ...extra];

// The most copies any of `decks` holds, per card name: Map name -> { id, copies }.
function mostCopies(decks) {
  const most = new Map();
  for (const deck of decks) {
    const copies = new Map();
    for (const id of deckIds(deck)) {
      const name = listedName(id);
      if (!name) continue;
      const count = (copies.get(name) || 0) + 1;
      copies.set(name, count);
      if (count > (most.get(name)?.copies || 0))
        most.set(name, { id, copies: count });
    }
  }
  return most;
}

// Cards the other players' Decks hold that `row` could still list.
function candidates(row, { decks, lists }) {
  const listed = new Map(lists.map(({ name, limit }) => [name, limit]));
  return [...mostCopies(decks)]
    .filter(([name, { copies }]) =>
      row === "ban" ? listed.get(name) !== 0 : !listed.has(name) && copies >= 2,
    )
    .map(([name, { id, copies }]) => ({
      id,
      name,
      // Only limits that would change that Deck.
      limits: row === "ban" ? [0] : [2, 1].filter((limit) => limit < copies),
    }));
}

const removable = (row, { lists, round }) =>
  lists.filter(
    ({ limit, round: added, fixed }) =>
      !fixed &&
      (row === "ban") === (limit === 0) &&
      round >= added + SHOPS_BEFORE_LIFT,
  );

function drawOffers(row, room) {
  const offers = shuffled(candidates(row, room)).slice(0, OFFERS);
  const lifts = removable(row, room);
  if (lifts.length && secureRandom() < LIFT_CHANCE) {
    const [{ id, name, limit }] = shuffled(lifts);
    offers.splice(OFFERS - 1, 1, { id, name, limits: [limit], lift: true });
  }
  return offers;
}

const rowPrice = (rerolls) =>
  REROLL_PRICES[Math.min(rerolls, REROLL_PRICES.length - 1)];

const createRow = (row, room, rerolls) => ({
  offers: drawOffers(row, room),
  rerolls,
  rerollPrice: rowPrice(rerolls),
  bought: null,
});

// `room`: { decks (the other players'), lists, round }.
export const createListRows = (room) => ({
  ban: createRow("ban", room, 0),
  limit: createRow("limit", room, 0),
});

export function rerollRow(rows, row, room) {
  if (rows[row].bought) throw Error("You already bought from this row.");
  rows[row] = createRow(row, room, rows[row].rerolls + 1);
}

// The row and change a purchase names in body.ban or body.limit ({ id, limit }): [{ row, change }].
export function chosenChanges(rows, body) {
  return ["ban", "limit"].flatMap((row) => {
    const wanted = body[row];
    if (!wanted) return [];
    const { offers, bought } = rows[row];
    if (bought) throw Error("You already bought from this row.");
    const offer = offers.find(({ id }) => id === wanted.id);
    if (!offer?.limits.includes(wanted.limit))
      throw Error("That offer is no longer there.");
    const { id, name, lift = false } = offer;
    const price = LIST_PRICES[wanted.limit];
    return [{ row, change: { id, name, limit: wanted.limit, lift, price } }];
  });
}

// True when the change does something to `lists`, which it updates.
function applyChange(lists, { id, name, limit, lift, price }, round) {
  const at = lists.findIndex((entry) => entry.name === name);
  if (lift) {
    if (at < 0) return false;
    lists.splice(at, 1);
    return true;
  }
  if (at >= 0 && lists[at].limit <= limit) return false;
  if (at >= 0) lists.splice(at, 1);
  lists.push({ id, name, limit, price, round });
  return true;
}

// Applies everyone's bans and limits. A change that another player's made pointless is paid back; owners of a banned
// card get OWNER_COINS. player.listCoins tells each player what they got. Returns the changes, without who paid.
export function settleLists(lists, players, round) {
  const changes = players.flatMap((player) =>
    Object.values(player.shop.lists)
      .filter(({ bought }) => bought)
      .map(({ bought }) => ({ ...bought, player })),
  );
  // Lifts first, then the strictest, so that a limit never replaces a ban; the earlier purchase wins a tie.
  const rank = ({ lift, limit }) => (lift ? -1 : limit);
  changes.sort((a, b) => rank(a) - rank(b) || a.at - b.at);
  for (const player of players) player.listCoins = { owner: 0, refund: 0 };
  const applied = [];
  for (const { player, ...change } of changes) {
    if (!applyChange(lists, change, round)) {
      player.listCoins.refund += change.price;
      continue;
    }
    const { id, name, limit, lift } = change;
    applied.push({ id, name, limit, lift });
    if (lift || limit > 0) continue;
    for (const other of players)
      if (other !== player && mostCopies([other.deck]).has(name))
        other.listCoins.owner += OWNER_COINS;
  }
  for (const player of players)
    player.gold += player.listCoins.owner + player.listCoins.refund;
  return applied;
}
