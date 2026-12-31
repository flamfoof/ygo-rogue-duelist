// Pausing and saving Draft Onslaught (docs/online-ideas/draft-onslaught.md). Three simulated clients talk to a real
// DraftRegistry and its real MatchHub.
import test from "node:test";
import assert from "node:assert/strict";
import { DROP_GRACE } from "./hub.mjs";
import {
  buildDecks,
  clientsOf,
  openRoom,
  pickAll,
  world,
} from "./three-seat-world.mjs";

const DAY = 86400000;
const UPDATED = "0.2.73";

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// A match in its first duel, with three connected clients.
async function duel() {
  const w = await world(),
    room = await openRoom(w, { size: 3, noRelics: true });
  await buildDecks(w, room);
  assert.equal(room.phase, "duel");
  const clients = await clientsOf(w);
  return { w, room, clients, hub: clients[0].hub };
}

const voteSave = (client, agree = true) => client.say({ t: "save", agree });

async function saveBy(clients, room, seats = [0, 1, 2]) {
  for (const seat of seats) await voteSave(clients[seat]);
  assert.equal(room.phase, "saved");
}

const leaveAll = async (clients) => {
  for (const client of clients) await client.leave();
};

// Presses Continue for each seat and connects it, as the client does.
async function comeBack(w, seats = [0, 1, 2], body = {}) {
  const clients = [];
  for (const seat of seats) {
    await w.call(seat, "resume", body);
    clients[seat] = await w.connect(seat);
  }
  await settle();
  return clients;
}

async function useUpOfflineTime(client, hub, seat) {
  await client.leave();
  hub.meta.offlineAt[seat] -= DROP_GRACE + 1;
  hub.meta.disconnectLeft[seat] = 0;
}

// The turn player passes and every client reports the new clock.
async function pass(room, clients) {
  const [turnPlayer, opponent] = [
    room.onslaught.order[0],
    room.onslaught.order[1],
  ];
  await clients[turnPlayer].say({
    t: "r",
    game: room.game,
    n: 0,
    response: { type: 1 },
    nextActor: opponent,
    turn: 2,
  });
}

// What a match is worth to its players.
const belongings = (w, room) => ({
  points: [...room.onslaught.match.points],
  relics: structuredClone(room.relics),
  players: room.players.map((id) => {
    const { pool, deck, gold } = w.registry.data.players[id];
    return structuredClone({ pool, deck, gold });
  }),
});

function give(w, room) {
  room.onslaught.match.points = [3, 2, 1];
  room.relics[1].push("relic_of_the_test");
  room.players.forEach(
    (id, seat) => (w.registry.data.players[id].gold = 10 + seat),
  );
}

test("saving needs everyone who is connected to agree", async () => {
  const { room, clients } = await duel();
  await voteSave(clients[0]);
  await voteSave(clients[1]);
  assert.equal(room.phase, "duel", "the third player has not agreed");
  assert.deepEqual(clients[2].last("presence").saveVotes, [0, 1]);
  await voteSave(clients[1], false);
  await voteSave(clients[2]);
  assert.equal(room.phase, "duel", "a vote can be taken back");
  await voteSave(clients[1]);
  assert.equal(room.phase, "saved");
  assert.equal(room.saved.from, "duel");
});

test("a player who is offline is not asked, and one player alone cannot save while another may return", async () => {
  const { room, clients } = await duel();
  await clients[2].leave();
  await voteSave(clients[0]);
  assert.equal(room.phase, "duel");
  await clients[1].leave();
  await voteSave(clients[0]);
  assert.equal(room.phase, "duel");
});

test("a saved match continues with the same points, cards, relics, coins and duel, once all three are back", async () => {
  const { w, room, clients } = await duel();
  give(w, room);
  await pass(room, clients);
  const before = belongings(w, room),
    game = room.game;
  await saveBy(clients, room);
  await leaveAll(clients);

  const two = await comeBack(w, [0, 1]);
  assert.equal(room.phase, "saved", "one player is still away");
  const third = await comeBack(w, [2]);
  assert.equal(room.phase, "duel");
  assert.equal(room.game, game);
  assert.deepEqual(belongings(w, room), before);
  assert.equal(third[2].hub.meta.count, 1, "the duel's log is kept");
  assert.deepEqual(third[2].hub.meta.offlineAt, [null, null, null]);
  assert.ok(two[0].last("room"));
});

test("after a player's offline time is used up: keep waiting", async () => {
  const { room, clients, hub } = await duel();
  await useUpOfflineTime(clients[2], hub, 2);
  await clients[0].say({ t: "absent", game: room.game, seat: 2, drop: false });
  await clients[1].say({ t: "absent", game: room.game, seat: 2, drop: true });
  assert.equal(room.phase, "duel");
  assert.deepEqual(hub.meta.out, []);
});

test("after a player's offline time is used up: save and close", async () => {
  const { room, clients, hub } = await duel();
  await useUpOfflineTime(clients[2], hub, 2);
  await saveBy(clients, room, [0, 1]);
});

test("after a player's offline time is used up: continue without them", async () => {
  const { room, clients, hub } = await duel();
  await useUpOfflineTime(clients[2], hub, 2);
  for (const seat of [0, 1])
    await clients[seat].say({
      t: "absent",
      game: room.game,
      seat: 2,
      drop: true,
    });
  assert.equal(room.phase, "duel");
  assert.deepEqual(hub.meta.out, [2]);
});

test("a player who joins with the room code takes an empty seat once the two others agree", async () => {
  const { w, room, clients } = await duel();
  give(w, room);
  const before = belongings(w, room);
  await saveBy(clients, room);
  await leaveAll(clients);
  await comeBack(w, [0, 1]);

  await w.call(3, "register", {
    duelist: { id: "p3", name: "Player 3", character: 4 },
  });
  const asked = await w.call(3, "join", { code: room.code });
  assert.deepEqual(asked.claim, { code: room.code });
  await w.call(0, "seat-vote", { seat: 2, agree: true });
  assert.equal(room.players[2], "p2", "one of the two is not enough");
  await w.call(1, "seat-vote", { seat: 2, agree: true });
  assert.equal(room.players[2], "p3");
  assert.deepEqual(belongings(w, room), before);
  assert.equal((await w.call(2, "resume")).room, null);

  assert.equal((await w.call(3, "poll")).seat, 2);
  await w.connect(3);
  await settle();
  assert.equal(room.phase, "duel");
});

test("a request for a seat can be refused", async () => {
  const { w, room, clients } = await duel();
  await saveBy(clients, room);
  await w.call(3, "register", {
    duelist: { id: "p3", name: "Player 3", character: 4 },
  });
  await w.call(3, "join", { code: room.code });
  await w.call(0, "seat-vote", { seat: 2, agree: false });
  assert.equal(room.claim, undefined);
  assert.equal((await w.call(3, "poll")).claim, undefined);
});

test("a save is kept for 30 days after the last activity", async () => {
  const { w, room, clients } = await duel();
  await saveBy(clients, room);
  const saved = Date.now();
  w.registry.prune(saved + 29 * DAY);
  assert.ok(w.registry.data.rooms[room.code]);
  assert.ok(w.registry.data.players.p0);
  w.registry.prune(saved + 31 * DAY);
  assert.equal(w.registry.data.rooms[room.code], undefined);
});

test("after a game update a half-played duel starts again from turn 1 with the same Decks", async () => {
  const { w, room, clients } = await duel();
  give(w, room);
  await pass(room, clients);
  const before = belongings(w, room),
    decks = room.decks.map((deck) => [...deck.main].sort()),
    game = room.game;
  await saveBy(clients, room);
  await leaveAll(clients);

  const back = await comeBack(w, [0, 1, 2], { version: UPDATED });
  assert.equal(room.phase, "duel");
  assert.equal(room.version, UPDATED);
  assert.equal(room.game, game + 1);
  assert.deepEqual(
    room.decks.map((deck) => [...deck.main].sort()),
    decks,
  );
  assert.deepEqual(belongings(w, room), before);
  assert.equal(back[0].hub.meta.count, 0);
  assert.equal(back[0].hub.meta.turn, 1);
});

test("players on different game versions do not continue", async () => {
  const { w, room, clients } = await duel();
  await saveBy(clients, room);
  await leaveAll(clients);
  await comeBack(w, [0, 1], { version: UPDATED });
  await comeBack(w, [2]);
  assert.equal(room.phase, "saved");
});

// The first duel finished with seat 0 first: the room is at the draft picks or the shop, clients still connected.
async function betweenGames(settings) {
  const w = await world(),
    room = await openRoom(w, { size: 3, noRelics: true, ...settings });
  await buildDecks(w, room);
  const clients = await clientsOf(w);
  for (const client of clients)
    await client.say({
      t: "result",
      game: room.game,
      n: 0,
      places: [[0], [1], [2]],
      reason: "last-standing",
    });
  return { w, room, clients, hub: clients[0].hub };
}

const playerOf = (w, seat) => w.registry.data.players["p" + seat];

async function saveAndContinue(w, room, clients) {
  const from = room.phase;
  await saveBy(clients, room);
  assert.equal(room.saved.from, from);
  await leaveAll(clients);
  const back = await comeBack(w);
  assert.equal(room.phase, from);
  return back;
}

test("saved during the draft picks: the same offers, picks made and turn to pick, with a fresh pick timer", async () => {
  const { w, room, clients } = await betweenGames({ pickTime: 60000 });
  assert.equal(room.phase, "picking");
  const [first, ...rest] = room.pickOrder;
  await w.call(first, "pick", { pack: 0 });
  const picking = () =>
      structuredClone([room.round, room.pickOrder, room.picks, room.offer]),
    before = picking(),
    until = room.pickUntil;
  await saveBy(clients, room);
  assert.equal(room.pickUntil, undefined, "no clock runs while saved");
  await w.call(rest[0], "pick", { pack: 1 }, 400);
  await leaveAll(clients);
  await comeBack(w);
  assert.equal(room.phase, "picking");
  assert.deepEqual(picking(), before);
  assert.ok(room.pickUntil >= until);
  for (const [i, seat] of rest.entries())
    await w.call(seat, "pick", { pack: i + 1 });
  assert.equal(room.phase, "drafting");
});

test("saved in the shop: coins, stock, what was bought, marked bans and who is done all stay", async () => {
  const { w, room, clients } = await betweenGames({ between: "shop" });
  assert.equal(room.phase, "shopping");
  playerOf(w, 0).gold = 5000;
  const { shop } = playerOf(w, 0),
    single = shop.stock.findIndex(({ kind }) => kind === "card"),
    [offer] = shop.lists.ban.offers;
  await w.call(0, "shop-buy", {
    stockId: shop.stockId,
    items: [single],
    ban: { id: offer.id, limit: offer.limits[0] },
  });
  await w.call(0, "shop-done");
  const state = () =>
      structuredClone([
        [0, 1, 2].map((seat) => {
          const { gold, pool, shop } = playerOf(w, seat);
          return { gold, pool, shop };
        }),
        room.onslaught.lists,
        room.onslaught.shop.done,
      ]),
    before = state();
  assert.equal(before[0][0].shop.stock[single].sold, true);
  assert.ok(before[0][0].shop.lists.ban.bought);
  await saveAndContinue(w, room, clients);
  assert.deepEqual(state(), before);
  assert.ok(room.onslaught.shop.until > Date.now(), "the shop clock restarts");
  await w.call(1, "shop-done");
  await w.call(2, "shop-done");
  assert.equal(room.phase, "drafting");
  assert.equal(
    room.onslaught.lists.filter(({ fixed }) => !fixed).length,
    1,
    "the ban takes effect",
  );
});

test("saved while building Decks: ready players stay ready and the duel starts once the others are", async () => {
  const { w, room, clients } = await betweenGames();
  for (const [pack, seat] of room.pickOrder.entries())
    await w.call(seat, "pick", { pack });
  await buildDecks(w, room, [0]);
  const before = structuredClone([room.ready, playerOf(w, 0).deck]);
  await saveAndContinue(w, room, clients);
  assert.deepEqual([room.ready, playerOf(w, 0).deck], before);
  await buildDecks(w, room, [1, 2]);
  assert.equal(room.phase, "duel");
  assert.equal(room.game, 2);
});

test("the hub of a saved match drops its storage after 30 days", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { room, clients, hub } = await duel();
  await saveBy(clients, room);
  await leaveAll(clients);
  t.mock.timers.tick(29 * DAY);
  await hub.alarm();
  assert.equal(hub.meta.phase, "saved");
  t.mock.timers.tick(2 * DAY);
  await hub.alarm();
  assert.equal(hub.meta, null);
  assert.equal(await hub.ctx.storage.get("meta"), undefined);
});

test("relics: the offer, what each player holds and their added cards survive a save and a restart after an update", async () => {
  const { w, room, clients } = await betweenGames({ noRelics: false });
  const offered = structuredClone(room.offer.relics);
  assert.ok(offered.length >= 3);
  await saveAndContinue(w, room, clients);
  assert.deepEqual(room.offer.relics, offered);
  await pickAll(w, room);
  assert.ok(room.relics.every((held) => held.length > 0));
  await buildDecks(w, room);
  assert.equal(room.phase, "duel");
  const before = belongings(w, room),
    back = await clientsOf(w);
  await saveBy(back, room);
  await leaveAll(back);
  await comeBack(w, [0, 1, 2], { version: UPDATED });
  assert.equal(room.phase, "duel");
  assert.equal(room.game, 3, "the half-played duel starts again");
  assert.deepEqual(belongings(w, room), before);
});

test("relics bought in the shop stay, and a new player in a seat takes them over", async () => {
  const { w, room, clients } = await betweenGames({
    between: "shop",
    noRelics: false,
  });
  playerOf(w, 2).gold = 5000;
  const { shop } = playerOf(w, 2),
    relic = shop.stock.findIndex(({ kind }) => kind === "relic");
  await w.call(2, "shop-buy", { stockId: shop.stockId, items: [relic] });
  const before = belongings(w, room);
  assert.ok(before.relics[2].includes(shop.stock[relic].id));
  await saveBy(clients, room);
  await leaveAll(clients);
  await comeBack(w, [0, 1]);
  await w.call(3, "register", {
    duelist: { id: "p3", name: "Player 3", character: 4 },
  });
  await w.call(3, "join", { code: room.code });
  for (const seat of [0, 1])
    await w.call(seat, "seat-vote", { seat: 2, agree: true });
  assert.equal(room.players[2], "p3");
  assert.deepEqual(belongings(w, room), before);
});
