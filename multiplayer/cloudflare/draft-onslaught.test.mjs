// Draft Onslaught rooms: three seats, the server's dice, last place picking first, 3/2/1 to 9 and play-on. Three
// simulated clients talk to a real DraftRegistry and its real MatchHub; onslaught-turns.js stands in for each
// client's engine, as the hub never runs one.
import test from "node:test";
import assert from "node:assert/strict";
import { TURN_TIME, DROP_GRACE, HANDOFF_GRACE } from "./hub.mjs";
import {
  DRAFT_PACKS,
  loadout,
  MIDNIGHT_PACKS,
  openBooster,
  packCards,
} from "./draft-pool.mjs";
import catalog from "./draft-catalog.json" with { type: "json" };
import { addHourfae, rollOrder } from "./onslaught-room.mjs";
import {
  buildDecks,
  clientsOf,
  deckOf,
  openRoom,
  pickAll,
  world,
} from "./three-seat-world.mjs";
import {
  createGame,
  eliminate,
  endTurn,
} from "../../android/web/src/onslaught/onslaught-turns.js";
import { ACTIONS } from "../../android/web/src/onslaught/onslaught-coins.js";
import { listErrors } from "../../android/web/src/onslaught/onslaught-lists.js";
import {
  buyItems,
  openShop,
  reroll,
  SHOP_TIME,
  SHOP_TIME_GRACE,
} from "./onslaught-shop.mjs";
import { createListRows, listedName } from "./onslaught-bans.mjs";
import hourfae from "../../assets/data/hourfae-cards.json" with { type: "json" };

const LP = [8000, 8000, 8000];
const HOST = { size: 3, noRelics: true };

const lobby = (w, settings = {}) => openRoom(w, { ...HOST, ...settings });

// One duel as the clients see it: the shared turn state, with `game` seats mapped to room seats by the dice.
function duelOf(room, clients) {
  const order = room.onslaught.order;
  const duel = {
    game: createGame({
      players: room.size,
      order: room.onslaught.turnOrder,
    }),
    n: 0,
    order,
    seatsOnline: [...room.players.keys()],
    actor: () => order[duel.game.fight[0]],
    board: () => duel.game.fight.map((slot) => order[slot]),
    frame: (extra) => ({ game: room.game, ...extra }),
    // The turn player passes the turn; every client then tells the hub where the clock and the board are.
    async pass() {
      const seat = duel.actor(),
        next = endTurn(
          duel.game,
          room.players.map(() => 8000),
        );
      await clients[seat].say(
        duel.frame({
          t: "r",
          n: duel.n,
          response: { type: 1 },
          nextActor: order[next.fight[0]],
          turn: next.turn,
        }),
      );
      assert.equal(clients[seat].last("ev")?.n, duel.n, "the pass was taken");
      duel.n++;
      duel.game = next;
      await duel.clock();
    },
    async clock() {
      for (const i of duel.seatsOnline)
        await clients[i].say(
          duel.frame({
            t: "clock",
            number: duel.n,
            turn: duel.game.turn,
            actor: duel.actor(),
            board: duel.board(),
          }),
        );
    },
    knockOut(seat) {
      duel.game = eliminate(duel.game, [order.indexOf(seat)]);
    },
    // Every online client reports the same finishing places (room seats).
    async finish(places, reason = "last-standing", actions) {
      for (const i of duel.seatsOnline)
        await clients[i].say(
          duel.frame({ t: "result", places, reason, actions, n: duel.n }),
        );
    },
  };
  return duel;
}

const places = (...seats) => seats.map((seat) => [seat]);

test("dice: the higher roll goes first and only tied players roll again", () => {
  const rolls = [3, 5, 3, 2, 6],
    log = [];
  const order = rollOrder([0, 1, 2], () => rolls.shift(), log);
  assert.deepEqual(order, [1, 2, 0]);
  assert.deepEqual(log, [
    { seats: [0, 1, 2], rolls: [3, 5, 3] },
    { seats: [0, 2], rolls: [2, 6] },
  ]);
});

test("a three-seat room seats three, needs protocol 10, and refuses starter relics", async () => {
  const w = await world();
  for (let i = 0; i < 4; i++)
    await w.call(i, "register", {
      duelist: { id: "p" + i, name: "Player " + i, character: i },
    });
  assert.match(
    (await w.call(0, "host", { size: 3, starterRelics: true }, 400)).error,
    /without starter relics/i,
  );
  assert.match(
    (await w.call(0, "host", { ...HOST, draft: 9 }, 400)).error,
    /Update or refresh/,
  );
  const code = (await w.call(0, "host", HOST)).room.code,
    room = w.registry.data.rooms[code];
  assert.equal(room.size, 3);
  assert.deepEqual(room.onslaught.turnOrder, "pairs");
  assert.equal(room.onslaught.turnLimit, 66);
  assert.equal(room.onslaught.turnTime, TURN_TIME);
  assert.match(
    (await w.call(1, "join", { code, draft: 9 }, 400)).error,
    /Update or refresh/,
  );
  assert.equal((await w.call(1, "join", { code })).seat, 1);
  assert.equal((await w.call(2, "join", { code })).seat, 2);
  assert.match(
    (await w.call(3, "join", { code }, 400)).error,
    /unavailable|three/i,
  );
  await w.call(0, "open-ready");
  await w.call(1, "open-ready");
  assert.equal(room.phase, "waiting");
  await w.call(2, "open-ready");
  assert.equal(room.phase, "drafting");
  assert.deepEqual(room.relics, [[], [], []]);
  assert.deepEqual(room.onslaught.match.points, [0, 0, 0]);
});

test("Hourfae cards come in three-seat boosters only, 1 copy of each and 3 that reverse per Deck", async () => {
  const ids = hourfae.cards.map((card) => card.id);
  const [reverser, ...others] = hourfae.cards
    .filter((card) => card.reverses)
    .map((card) => card.id);
  const owned = (pool) => pool.filter((id) => ids.includes(id));
  // Every booster takes one the player lacks; an empty Random Pack stays empty.
  assert.deepEqual(
    addHourfae([[1, 2], [], [3, 4]], ids.slice(2), { random: () => 0 }),
    [[1, ids[0]], [], [3, ids[1]]],
  );
  // The Midnight boosters hold theirs every time, as long as the player lacks some.
  const opened = [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
  ];
  assert.deepEqual(
    addHourfae(opened, ids.slice(5), {
      packIds: [hourfae.pack.id, "CUSTOM-MIDNIGHT-GAMES"],
      random: () => 0.9,
    }).map((booster) => booster.filter((id) => ids.includes(id)).length),
    [3, 1],
  );
  const booster = openBooster(hourfae.pack.id);
  assert.equal(booster.length, 9);
  assert.ok(!booster.some((id) => ids.includes(id)));

  const w = await world();
  const room = await lobby(w);
  const player = w.registry.data.players.p0;
  assert.deepEqual(
    player.pool.slice(-player.packs.flat().length),
    player.packs.flat(),
  );
  const { main } = deckOf(player.pool, room.minDeck);
  player.pool = [...player.pool, reverser, reverser, ...others];
  const errors = (extra, where = room) =>
    w.registry.deckErrors(
      { main: [...main, ...extra], side: [], extra: [] },
      player,
      where,
    );
  assert.deepEqual(errors([reverser, ...others.slice(0, 2)]), []);
  assert.equal(errors([reverser, reverser]).length, 1);
  assert.equal(errors([reverser, ...others.slice(0, 3)]).length, 1);
  assert.ok(errors([reverser], { ...room, onslaught: null }).length > 0);

  // A player who enters another room leaves them behind.
  await w.call(0, "leave");
  await w.call(0, "host", {});
  assert.deepEqual(owned(player.pool), []);
  assert.deepEqual(owned(player.packs.flat()), []);
});

test("the registry takes no result or choice for a three-seat duel outside its hub", async () => {
  const w = await world(),
    room = await lobby(w);
  await buildDecks(w, room);
  for (const op of ["result", "response", "surrender", "clock"])
    await w.call(0, op, { winner: 0, number: 0 }, 400);
  assert.equal(room.phase, "duel");
});

test("three clients play a whole match to 9, with a drop and a rejoin mid-duel, then play on and stop", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const w = await world(),
    room = await lobby(w);
  await buildDecks(w, room);
  assert.equal(room.phase, "duel");
  const order = room.onslaught.order;
  assert.deepEqual([...order].sort(), [0, 1, 2]);
  assert.ok(room.onslaught.dice.length, "the rolls are kept for the clients");
  let clients = await clientsOf(w);
  const hub = clients[0].hub;
  assert.equal(hub.meta.actor, order[0]);
  assert.deepEqual(hub.meta.board, [order[0], order[1]]);

  // Game 1. Pairs: turns 1 and 2 are A and B, so C sits out. C's drop costs nothing and does not stop the clock.
  let duel = duelOf(room, clients);
  const sittingOut = order[2];
  await duel.pass();
  await clients[sittingOut].leave();
  duel.seatsOnline = [order[0], order[1]];
  t.mock.timers.tick(DROP_GRACE + 60000);
  hub.settle();
  assert.equal(hub.meta.disconnectLeft[sittingOut], 300000);
  assert.ok(hub.meta.turnLeft[duel.actor()] < TURN_TIME, "the clock runs");
  // Turn 3 puts C on the board: now the drop is charged and the turn clock stops.
  await duel.pass();
  assert.ok(duel.board().includes(sittingOut));
  const clockBefore = hub.meta.turnLeft[duel.actor()];
  t.mock.timers.tick(HANDOFF_GRACE + 30000);
  hub.settle();
  assert.equal(
    hub.meta.disconnectLeft[sittingOut],
    300000 - HANDOFF_GRACE - 30000,
  );
  assert.equal(hub.meta.turnLeft[duel.actor()], clockBefore);
  // C comes back and catches up from the log.
  clients[sittingOut] = await w.connect(sittingOut);
  await clients[sittingOut].say(duel.frame({ t: "hello", after: 1 }));
  assert.equal(clients[sittingOut].last("sync").events.length, duel.n - 1);
  duel.seatsOnline = [0, 1, 2];
  await duel.pass();
  await duel.finish(places(0, 1, 2));
  assert.equal(room.phase, "picking");
  assert.deepEqual(room.onslaught.match.points, [3, 2, 1]);
  assert.deepEqual(room.pickOrder, [2, 1, 0], "last place picks first");
  assert.equal(room.offer.packs.length, 5);
  assert.deepEqual(room.offer.relics, []);

  // Game 2: seat 2 comes second.
  await pickAll(w, room);
  await buildDecks(w, room);
  duel = duelOf(room, clients);
  assert.equal(room.game, 2);
  await duel.pass();
  await duel.finish(places(0, 2, 1));
  assert.deepEqual(room.pickOrder, [1, 2, 0]);

  // Game 3: seat 0 reaches 9 and takes the match.
  await pickAll(w, room);
  await buildDecks(w, room);
  duel = duelOf(room, clients);
  await duel.finish(places(0, 1, 2));
  assert.equal(room.phase, "decided");
  assert.deepEqual(room.onslaught.match.points, [9, 5, 4]);
  assert.deepEqual(room.onslaught.match.winners, [0]);
  assert.deepEqual(room.score, [9, 5, 4]);
  assert.equal(w.registry.data.players.p0.wins, 1);
  assert.equal(w.registry.data.players.p1.history.at(-1).won, false);

  // Everyone agrees: points start again, cards and matches won stay.
  const pool = w.registry.data.players.p1.pool.length;
  for (let i = 0; i < 3; i++) await w.call(i, "continue", { value: true });
  assert.equal(room.phase, "picking");
  assert.deepEqual(room.onslaught.match.points, [0, 0, 0]);
  assert.deepEqual(room.onslaught.match.matchesWon, [1, 0, 0]);
  assert.equal(w.registry.data.players.p1.pool.length, pool);
  assert.deepEqual(room.pickOrder, [2, 1, 0]);

  // An instant win, then someone declines the next offer to play on.
  for (let game = 0; game < 3; game++) {
    await pickAll(w, room);
    await buildDecks(w, room);
    duel = duelOf(room, clients);
    await duel.finish([[1], [0, 2]], "instant-win");
  }
  assert.equal(room.phase, "decided");
  assert.deepEqual(room.onslaught.match.points, [3, 9, 3]);
  await w.call(2, "continue", { value: false });
  assert.equal(room.phase, "complete");
  assert.deepEqual(room.onslaught.match.matchesWon, [1, 1, 0]);
});

// A room of four.
const FOUR = { size: 4, onslaught: true, noRelics: true };

test("a room of four needs protocol 12 and is no 2v2 room", async () => {
  const w = await world();
  await w.call(0, "register", {
    duelist: { id: "p0", name: "Player 0", character: 0 },
  });
  assert.match(
    (await w.call(0, "host", { ...FOUR, draft: 11 }, 400)).error,
    /Update or refresh/,
  );
  const { code } = (await w.call(0, "host", { ...FOUR, draft: 12 })).room,
    room = w.registry.data.rooms[code];
  assert.equal(room.size, 4);
  assert.equal(room.teams, undefined);
  assert.equal(room.onslaught.turnLimit, 96);
  await w.call(1, "register", {
    duelist: { id: "p1", name: "Player 1", character: 1 },
  });
  assert.match(
    (await w.call(1, "join", { code, draft: 11 }, 400)).error,
    /Update or refresh/,
  );
});

test("four clients play a match to 12 with the shop, hexes, a surrender and a save", async () => {
  const w = await world(),
    room = await openRoom(w, { ...FOUR, between: "shop", hex: true }, 12);
  const clients = await clientsOf(w, 4),
    hub = clients[0].hub;
  await buildDecks(w, room);
  assert.equal(room.phase, "duel");
  assert.equal(hub.meta.board.length, 2);

  // Game 1: a whole round of turns, one of them with a surrender.
  let duel = duelOf(room, clients);
  for (let turn = 0; turn < 12; turn++) await duel.pass();
  await clients[3].say(duel.frame({ t: "surrender" }));
  duel.n++;
  duel.knockOut(3);
  await duel.clock();
  for (let turn = 0; turn < 4; turn++) await duel.pass();
  assert.deepEqual(hub.meta.board, duel.board());
  const actions = room.players.map(() =>
    Object.fromEntries(ACTIONS.map((key) => [key, 0])),
  );
  await duel.finish(places(0, 1, 2, 3), "last-standing", actions);
  assert.equal(room.phase, "shopping");
  assert.deepEqual(room.onslaught.match.points, [4, 3, 2, 1]);
  assert.deepEqual(
    room.games[0].coins.map(({ place }) => place),
    [160, 280, 400, 160],
    "giving up pays no more than winning",
  );

  // Last place may hex any of the three others.
  const [curse] = room.onslaught.hex.offers[3];
  await w.call(3, "hex", { target: 4, curse }, 400);
  await w.call(3, "hex", { target: 2, curse });

  // Everyone agrees to save, and the match goes on once all four are back.
  for (const client of clients) await client.say({ t: "save", agree: true });
  assert.equal(room.phase, "saved");
  for (const client of clients) await client.leave();
  for (const seat of room.players.keys()) {
    assert.equal(room.phase, "saved");
    await w.call(seat, "resume");
    clients[seat] = await w.connect(seat);
  }
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(room.phase, "shopping");

  for (let game = 2; game <= 3; game++) {
    for (const seat of room.players.keys()) await w.call(seat, "shop-done");
    await buildDecks(w, room);
    assert.equal(room.game, game);
    duel = duelOf(room, clients);
    await duel.finish(places(0, 1, 2, 3), "last-standing", actions);
  }
  assert.equal(room.games[2].coins[3].place, 540);
  assert.equal(room.phase, "decided");
  assert.deepEqual(room.onslaught.match.winners, [0]);
  for (const seat of room.players.keys())
    await w.call(seat, "continue", { value: true });
  assert.equal(room.phase, "shopping");
  assert.deepEqual(room.onslaught.match.points, [0, 0, 0, 0]);
});

test("running out of time or surrendering takes a player out of the duel, not the match", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const w = await world(),
    room = await lobby(w, { turnTime: 60000, turnOrder: "circle" });
  await buildDecks(w, room);
  const clients = await clientsOf(w),
    hub = clients[0].hub,
    duel = duelOf(room, clients),
    slow = duel.actor();
  assert.equal(hub.meta.turnLeft[slow], 60000);
  t.mock.timers.tick(HANDOFF_GRACE + 61000);
  await hub.alarm();
  const event = clients[0].last("ev");
  assert.deepEqual(
    { seat: event.seat, eliminate: event.eliminate, reason: event.reason },
    { seat: -1, eliminate: slow, reason: "time" },
  );
  assert.equal(room.phase, "duel");
  assert.equal(hub.meta.actor, null);
  duel.n++;
  duel.knockOut(slow);
  duel.game = endTurn(duel.game, LP);
  await duel.clock();
  assert.equal(hub.meta.actor, duel.actor());

  const quitter = duel.actor();
  const sent = duel.n;
  await clients[quitter].say(duel.frame({ t: "surrender" }));
  assert.equal(clients[0].last("ev").eliminate, quitter);
  assert.equal(clients[0].last("ev").reason, "surrender");
  // An answer already on its way when the removal was logged is refused, so no client ever applies it.
  await clients[quitter].say(
    duel.frame({
      t: "r",
      n: sent,
      response: { type: 1 },
      nextActor: quitter,
      turn: duel.game.turn,
    }),
  );
  assert.equal(hub.meta.count, sent + 1);
  await clients[quitter].say(duel.frame({ t: "surrender" }));
  duel.n++;
  assert.equal(hub.meta.count, duel.n, "a player goes out once");
  duel.knockOut(quitter);
  const winner = duel.order[duel.game.result.places[0][0]];
  await duel.finish(places(winner, quitter, slow));
  assert.equal(room.phase, "picking");
  assert.equal(room.onslaught.match.points[winner], 3);
  assert.deepEqual(room.pickOrder, [slow, quitter, winner]);
});

test("a disagreement or a made-up result changes nothing", async () => {
  const w = await world(),
    room = await lobby(w);
  await buildDecks(w, room);
  const clients = await clientsOf(w),
    duel = duelOf(room, clients);
  await duel.finish([[0], [1]]);
  await duel.finish([[0], [0], [1]]);
  assert.equal(room.phase, "duel");
  for (const [i, seats] of [
    [0, 1, 2],
    [1, 0, 2],
    [0, 1, 2],
  ].entries())
    await clients[i].say(
      duel.frame({
        t: "result",
        places: places(...seats),
        reason: "last-standing",
        n: duel.n,
      }),
    );
  assert.ok(clients[0].last("desync"));
  assert.equal(room.phase, "duel");
});

test("offline time used up pauses the duel instead of forfeiting anyone", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const w = await world(),
    room = await lobby(w);
  await buildDecks(w, room);
  const clients = await clientsOf(w),
    hub = clients[0].hub,
    duel = duelOf(room, clients),
    gone = duel.actor(),
    left = hub.meta.turnLeft[gone];
  await clients[gone].leave();
  t.mock.timers.tick(DROP_GRACE + 400000);
  await hub.alarm();
  assert.ok(hub.meta.disconnectLeft[gone] <= 0);
  assert.equal(hub.meta.turnLeft[gone], left);
  assert.equal(room.phase, "duel");
  assert.equal(hub.meta.count, 0);
});

test("a player leaving the lobby frees the seat; leaving a started match closes it with no winner", async () => {
  const w = await world(),
    room = await lobby(w);
  // The lobby helper has already started the draft, so start a second room's worth of checks from a fresh one.
  await w.call(0, "leave", { close: true });
  assert.equal(room.phase, "complete");
  const code = (await w.call(0, "host", HOST)).room.code,
    next = w.registry.data.rooms[code];
  await w.call(1, "join", { code });
  await w.call(2, "join", { code });
  await w.call(1, "open-ready");
  await w.call(1, "leave");
  assert.equal(next.players.length, 2);
  assert.deepEqual(next.ready, [false, false, false]);
  assert.equal((await w.call(1, "join", { code })).seat, 2);
  for (let i = 0; i < 3; i++) await w.call(i, "open-ready");
  await buildDecks(w, next);
  await w.call(2, "leave");
  assert.equal(next.phase, "complete");
  assert.equal(next.winner, null);
});

test("the two others can continue without a player whose offline time is used up", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const w = await world(),
    room = await lobby(w);
  await buildDecks(w, room);
  const clients = await clientsOf(w),
    hub = clients[0].hub,
    duel = duelOf(room, clients),
    gone = duel.actor(),
    others = [0, 1, 2].filter((seat) => seat !== gone);
  const choose = (seat, drop) =>
    clients[seat].say(duel.frame({ t: "absent", seat: gone, drop }));
  await clients[gone].leave();
  duel.seatsOnline = others;
  // Not before their time is used up.
  for (const seat of others) await choose(seat, true);
  assert.equal(hub.meta.count, 0);
  t.mock.timers.tick(DROP_GRACE + 400000);
  // Both have to choose it, and either may still take it back.
  await choose(others[0], true);
  await choose(others[0], false);
  await choose(others[1], true);
  assert.equal(hub.meta.count, 0);
  assert.deepEqual(clients[others[0]].last("presence").dropVotes, {
    [gone]: [others[1]],
  });
  await choose(others[0], true);
  const event = clients[others[0]].last("ev");
  assert.deepEqual(
    { seat: event.seat, eliminate: event.eliminate, reason: event.reason },
    { seat: -1, eliminate: gone, reason: "left" },
  );
  duel.n++;
  duel.knockOut(gone);
  duel.game = endTurn(duel.game, LP);
  await duel.clock();
  // The others' clock runs again.
  assert.equal(hub.meta.actor, duel.actor());
  t.mock.timers.tick(HANDOFF_GRACE + 10000);
  hub.settle();
  assert.ok(hub.meta.turnLeft[duel.actor()] < TURN_TIME);
  // Back again, they catch up from the log and play from the next duel.
  clients[gone] = await w.connect(gone);
  await clients[gone].say(duel.frame({ t: "hello", after: 0 }));
  assert.equal(clients[gone].last("sync").events[0].eliminate, gone);
  duel.seatsOnline = [0, 1, 2];
  duel.knockOut(others[0]);
  await duel.finish(places(others[1], others[0], gone));
  assert.equal(room.phase, "picking");
  await pickAll(w, room);
  await buildDecks(w, room);
  assert.equal(room.phase, "duel");
  assert.deepEqual(hub.meta.out, []);
});

// What a client's engine counted for one player (onslaught-actions.js).
const counted = (counts = {}) => ({
  ...Object.fromEntries(ACTIONS.map((action) => [action, 0])),
  ...counts,
});

test("the shop setting: coins by place and actions, own stocks, buying, rerolls and the time limit", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const w = await world(),
    room = await lobby(w, { between: "shop" }),
    wallet = (i) => w.registry.data.players["p" + i];
  await buildDecks(w, room);
  const clients = await clientsOf(w),
    duel = duelOf(room, clients);
  // Seat 0: summons 1 and 3 pay 2 + 4. Seat 2 reaches the limit of 40.
  await duel.finish(places(0, 1, 2), "last-standing", [
    counted({ summons: 3 }),
    counted(),
    counted({ summons: 20, spells: 20, damage: 9000 }),
  ]);
  assert.equal(room.phase, "shopping");
  assert.deepEqual(
    [0, 1, 2].map((i) => wallet(i).gold),
    [166, 280, 440],
  );

  const { record, room: seen } = await w.call(0, "poll");
  assert.equal(seen.onslaught.shop.done.length, 3);
  assert.ok(!JSON.stringify(seen).includes(record.shop.stockId), "own stock");
  const { stock, stockId } = record.shop;
  const single = stock.findIndex(({ kind }) => kind === "card"),
    pack = stock.findIndex(({ kind }) => kind === "pack"),
    price = stock[single].price + stock[pack].price;
  assert.ok(!stock.some(({ kind }) => kind === "relic"), "a room without them");
  const cardsBefore = wallet(0).pool.length;
  await w.call(0, "shop-buy", { stockId, items: [single, pack] });
  assert.equal(wallet(0).gold, 166 - price);
  assert.equal(wallet(0).pool.length, cardsBefore + 10);
  await w.call(0, "shop-buy", { stockId, items: [single] }, 400);
  await w.call(0, "shop-reroll");
  assert.equal(wallet(0).gold, 156 - price);
  assert.equal(wallet(0).shop.rerollPrice, 20);
  await w.call(0, "shop-buy", { stockId, items: [1] }, 400);
  await w.call(1, "shop-buy", { stockId: "", items: [0] }, 400);

  // Two are done; the clock closes the shop on the third.
  await w.call(0, "shop-done");
  await w.call(1, "shop-done");
  assert.equal(room.phase, "shopping");
  t.mock.timers.tick(SHOP_TIME + SHOP_TIME_GRACE);
  await w.registry.alarm();
  assert.equal(room.phase, "drafting");
  assert.equal(wallet(2).gold, 440, "unspent coins carry over");
  await buildDecks(w, room);
  assert.equal(room.phase, "duel");
});

test("a match with the shop: a ban and a limit apply to every Deck from the next game and can be lifted later", async () => {
  const w = await world(),
    room = await lobby(w, { between: "shop" }),
    wallet = (i) => w.registry.data.players["p" + i],
    shopAll = async (requests = {}) => {
      for (let i = 0; i < 3; i++) {
        if (requests[i])
          await w.call(i, "shop-buy", {
            stockId: wallet(i).shop.stockId,
            ...requests[i],
          });
        await w.call(i, "shop-done");
      }
    };
  await buildDecks(w, room);
  let clients = await clientsOf(w);
  await duelOf(room, clients).finish(places(0, 1, 2));

  // Seats 0 and 1 both hold a card seat 2 bans; seat 0 also wants it banned, after seat 2.
  const shared = 44519536,
    name = listedName(shared);
  for (const i of [0, 1])
    wallet(i).deck.main.splice(0, 3, shared, shared, shared);
  const offer = { id: shared, name, limits: [0] };
  for (const i of [2, 0]) wallet(i).shop.lists.ban.offers = [offer];
  wallet(1).shop.lists.limit.offers = [{ ...offer, limits: [2, 1] }];
  await w.call(
    1,
    "shop-buy",
    {
      stockId: wallet(1).shop.stockId,
      ban: { id: 1, limit: 0 },
    },
    400,
  );
  const [first, second, third] = [0, 1, 2].map((i) => wallet(i).gold);
  const ban = { ban: { id: shared, limit: 0 } };
  await w.call(2, "shop-reroll", { row: "limit" });
  await w.call(2, "shop-buy", { stockId: wallet(2).shop.stockId, ...ban });
  await w.call(2, "shop-buy", { stockId: wallet(2).shop.stockId, ...ban }, 400);
  const bought = () => room.onslaught.lists.filter(({ fixed }) => !fixed);
  assert.deepEqual(bought(), [], "nothing applies in the shop");
  await new Promise((resolve) => setTimeout(resolve, 2));
  await shopAll({ 0: ban, 1: { limit: { id: shared, limit: 1 } } });
  assert.equal(room.phase, "drafting");
  assert.deepEqual(
    bought().map(({ id, limit }) => ({ id, limit })),
    [{ id: shared, limit: 0 }],
  );
  assert.equal(wallet(0).gold, first + 30, "paid back, and owner's coins");
  assert.equal(wallet(1).gold, second + 30);
  assert.equal(wallet(2).gold, third - 120 - 10);

  // The old Deck is refused; one without the card is fine.
  wallet(0).pool.push(shared);
  const legal = (i) => ({
    deck: deckOf(
      wallet(i).pool.filter((id) => listedName(id) !== name),
      room.minDeck,
    ),
  });
  const illegal = legal(0);
  illegal.deck.main[0] = shared;
  assert.match((await w.call(0, "deck", illegal, 400)).error, /is banned/);
  const play = async (...order) => {
    for (let i = 0; i < 3; i++) {
      await w.call(i, "deck", legal(i));
      await w.call(i, "ready");
    }
    clients = await clientsOf(w);
    await duelOf(room, clients).finish(places(...order));
  };
  // Not removable in the next shop, but in the one after it; lists outlast the match.
  await play(0, 1, 2);
  for (const i of [0, 1, 2])
    assert.ok(!wallet(i).shop.lists.ban.offers.some(({ lift }) => lift));
  await shopAll();
  await play(0, 1, 2);
  assert.equal(room.phase, "decided");
  for (let i = 0; i < 3; i++) await w.call(i, "continue", { value: true });
  assert.equal(room.phase, "shopping");
  assert.equal(bought().length, 1);
  wallet(1).shop.lists.ban.offers = [{ ...offer, lift: true }];
  await shopAll({ 1: ban });
  assert.deepEqual(bought(), []);
  assert.deepEqual(room.onslaught.listNews, [
    { id: shared, name, limit: 0, lift: true },
  ]);
});

test("Different Dimension Gate is banned from the start, and no shop offers to lift that", async () => {
  const w = await world(),
    room = await openRoom(w, { size: 3 }),
    gate = 56460688,
    { pool } = w.registry.data.players.p0;
  assert.equal(listedName(gate), "Different Dimension Gate");
  pool.push(gate);
  const deck = deckOf(
    pool.filter((id) => id !== gate),
    room.minDeck,
  );
  deck.main[0] = gate;
  assert.match(
    (await w.call(0, "deck", { deck }, 400)).error,
    /Different Dimension Gate is banned/,
  );
  const { lists } = room.onslaught;
  for (let shop = 0; shop < 50; shop++)
    assert.deepEqual(
      createListRows({ decks: [], lists, round: 9 }).ban.offers,
      [],
    );
});

test("the shop and the Hourfae: boosters bring cards the player lacks, and their cards can be banned but not limited", () => {
  const ids = hourfae.cards.map(({ id }) => id),
    context = {
      relics: null,
      version: "0.2.72",
      lists: [],
      round: 2,
      decks: [{ main: ids.slice(0, 2), extra: [] }],
    },
    player = { character: 0, variant: 0, gold: 1000, pool: ids.slice(0, 5) };
  openShop(player, context);
  const { stock, stockId, lists } = player.shop;
  assert.ok(!stock.some(({ id }) => ids.includes(id)));
  assert.deepEqual(
    lists.ban.offers.map(({ id }) => id).sort(),
    ids.slice(0, 2).sort(),
  );
  assert.deepEqual(lists.limit.offers, []);
  // A Midnight booster is in stock only by chance.
  const packs = [...stock.keys()].filter((i) => stock[i].kind === "pack");
  stock[packs[0]].id = MIDNIGHT_PACKS[0];
  buyItems(player, { stockId, items: packs }, () => {});
  const owned = player.pool.filter((id) => ids.includes(id));
  assert.equal(new Set(owned).size, owned.length);
  const [{ id, name }] = hourfae.cards,
    deck = { main: [id], side: [], extra: [] },
    banned = [{ id, name, limit: 0, price: 120, round: 2 }];
  assert.deepEqual(listErrors(deck, banned, listedName), [
    `${name} is banned.`,
  ]);
});

test("a shop opens with the player's character pack, and its other packs are random", () => {
  const context = { relics: null, version: "0.2.72", lists: [], decks: [] },
    packsOf = ({ shop }) =>
      shop.stock.filter(({ kind }) => kind === "pack").map(({ id }) => id);
  for (const { id: character } of catalog.characters)
    for (const variant of [0, 1]) {
      const player = { character, variant, gold: 1000, pool: [] },
        { pack } = loadout(character, variant);
      openShop(player, context);
      for (let rerolls = 0; rerolls < 4; rerolls++) {
        const packs = packsOf(player);
        assert.equal(new Set(packs).size, 3);
        // Ryou Bakura and others have no character pack.
        if (DRAFT_PACKS.includes(pack)) {
          assert.equal(packs.indexOf(pack), rerolls ? -1 : 0);
          const featured = player.shop.stock.filter(
            ({ group }) => group === "featured",
          );
          assert.ok(featured.length);
          assert.ok(featured.every(({ id }) => packCards(pack).includes(id)));
        }
        reroll(player, undefined, context);
      }
    }
});

test("a player who surrenders gets no more coins than the winner", async () => {
  const w = await world(),
    room = await lobby(w, { between: "shop" });
  await buildDecks(w, room);
  const clients = await clientsOf(w),
    duel = duelOf(room, clients),
    quitter = duel.actor(),
    [winner, second] = [0, 1, 2].filter((seat) => seat !== quitter);
  await clients[quitter].say(duel.frame({ t: "surrender" }));
  duel.n++;
  await duel.finish(places(winner, second, quitter));
  const coins = (seat) => w.registry.data.players["p" + seat].gold;
  assert.deepEqual([winner, second, quitter].map(coins), [160, 280, 160]);
  assert.deepEqual(room.games.at(-1).surrendered, [quitter]);
});

test("the shop goes on without a player who is missing, and pays them nothing for the forfeited game", async (t) => {
  const { w, room, clients, hub } = await betweenDuels(t, { between: "shop" }),
    gone = 2,
    gold = w.registry.data.players["p" + gone].gold;
  assert.equal(room.phase, "shopping");
  await w.call(0, "shop-done");
  await w.call(1, "shop-done");
  assert.equal(room.phase, "shopping");
  await goAway(t, hub, clients, gone, DROP_GRACE + 400000);
  assert.equal(room.phase, "drafting");
  await playToDuel(w, room, [gone]);
  assertForfeit(room, clients, hub, gone);
  await finishForfeited(room, clients, gone);
  assert.equal(room.phase, "shopping");
  assert.equal(w.registry.data.players["p" + gone].gold, gold);
});

// A started match between duels (the Draft Screen open), with three connected clients.
async function betweenDuels(t, settings) {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const w = await world(),
    room = await lobby(w, settings);
  await buildDecks(w, room);
  const clients = await clientsOf(w),
    hub = clients[0].hub;
  const duel = duelOf(room, clients);
  duel.knockOut(duel.order[2]);
  duel.knockOut(duel.order[1]);
  await duel.finish(places(...duel.order));
  assert.equal(room.phase, settings ? "shopping" : "picking");
  return { w, room, clients, hub };
}

// Time passes while the clients that are still connected keep pinging.
async function later(t, hub, clients, ms) {
  t.mock.timers.tick(ms);
  for (const client of clients) client.ping();
  await hub.alarm();
}

// The player's connection goes and, unless `ms` says otherwise, their offline time runs out.
async function goAway(t, hub, clients, seat, ms = DROP_GRACE + 400000) {
  await clients[seat].leave();
  await hub.alarm();
  await later(t, hub, clients, ms);
}

// Back again: the page reload asks the registry for the room, then reconnects.
async function comeBack(w, clients, seat) {
  await w.call(seat, "status");
  clients[seat] = await w.connect(seat);
}

// Every present player takes their pick (skipped ones have none to take) and readies.
async function playToDuel(w, room, away) {
  let pack = 0;
  while (room.phase === "picking") {
    const seat = room.pickOrder.find((s) => !room.picks[s]);
    assert.ok(!away.includes(seat), "an absent player is not waited for");
    await w.call(seat, "pick", { pack: pack++ });
  }
  for (const i of [0, 1, 2].filter((seat) => !away.includes(seat))) {
    await w.call(i, "deck", {
      deck: deckOf(w.registry.data.players["p" + i].pool, room.minDeck),
    });
    await w.call(i, "ready");
  }
}

// The forfeited duel starts with its seat already out; the two present players are the first fight.
function assertForfeit(room, clients, hub, gone) {
  const present = [0, 1, 2].filter((seat) => seat !== gone);
  assert.equal(room.phase, "duel");
  assert.equal(room.onslaught.forfeit, gone);
  assert.equal(room.onslaught.order[2], gone);
  assert.deepEqual([...hub.meta.board].sort(), present);
  assert.ok(present.includes(hub.meta.actor));
  assert.deepEqual(hub.meta.out, [gone]);
  return present;
}

// Every connected client reports; a player who came back computes the same result as the others.
async function finishForfeited(room, clients, gone, online) {
  const present = [0, 1, 2].filter((seat) => seat !== gone),
    duel = duelOf(room, clients);
  duel.seatsOnline = online ?? present;
  // The log already holds the forfeit.
  duel.n = 1;
  await duel.finish(places(present[0], present[1], gone));
}

test("missing through the picks: they are skipped, the duel starts without them and scores 0", async (t) => {
  const { w, room, clients, hub } = await betweenDuels(t),
    gone = room.pickOrder[0],
    present = [0, 1, 2].filter((seat) => seat !== gone),
    poolBefore = w.registry.data.players["p" + gone].pool.length,
    before = [...room.score];
  await goAway(t, hub, clients, gone);
  assert.deepEqual(room.missing, [gone]);
  await playToDuel(w, room, [gone]);
  assert.deepEqual(room.picks[gone], { skipped: true });
  assert.equal(w.registry.data.players["p" + gone].pool.length, poolBefore);
  assertForfeit(room, clients, hub, gone);
  clients[present[0]].say({ t: "hello", game: room.game, after: 0 });
  await finishForfeited(room, clients, gone);
  assert.equal(room.phase, "picking");
  assert.deepEqual(
    room.score.map((total, seat) => total - before[seat]),
    [0, 1, 2].map((seat) => (seat === gone ? 0 : seat === present[0] ? 3 : 2)),
  );
});

test("missing at Ready: the others wait until the offline time is used up", async (t) => {
  const { w, room, clients, hub } = await betweenDuels(t);
  await pickAll(w, room);
  const gone = 2;
  await clients[gone].leave();
  await hub.alarm();
  for (const i of [0, 1]) {
    await w.call(i, "deck", {
      deck: deckOf(w.registry.data.players["p" + i].pool, room.minDeck),
    });
    await w.call(i, "ready");
  }
  assert.equal(room.phase, "drafting", "no vote and no early start");
  await later(t, hub, clients, DROP_GRACE + 400000);
  assertForfeit(room, clients, hub, gone);
});

test("ready and then gone: the duel still waits for them, and forfeits them", async (t) => {
  const { w, room, clients, hub } = await betweenDuels(t);
  await pickAll(w, room);
  await w.call(2, "deck", {
    deck: deckOf(w.registry.data.players.p2.pool, room.minDeck),
  });
  await w.call(2, "ready");
  await clients[2].leave();
  await hub.alarm();
  for (const i of [0, 1]) {
    await w.call(i, "deck", {
      deck: deckOf(w.registry.data.players["p" + i].pool, room.minDeck),
    });
    await w.call(i, "ready");
  }
  assert.equal(room.phase, "drafting");
  await later(t, hub, clients, DROP_GRACE + 400000);
  assertForfeit(room, clients, hub, 2);
});

test("back during the forfeited duel: they watch it and play the next one", async (t) => {
  const { w, room, clients, hub } = await betweenDuels(t),
    gone = 1;
  await goAway(t, hub, clients, gone);
  await playToDuel(w, room, [gone]);
  assertForfeit(room, clients, hub, gone);
  await comeBack(w, clients, gone);
  await clients[gone].say({ t: "hello", game: room.game, after: 0 });
  assert.equal(clients[gone].last("sync").events[0].eliminate, gone);
  assert.equal(room.phase, "duel");
  await finishForfeited(room, clients, gone, [0, 1, 2]);
  assert.equal(room.phase, "picking");
  await playToDuel(w, room, []);
  assert.equal(room.phase, "duel");
  assert.equal(room.onslaught.forfeit, null);
  assert.deepEqual(hub.meta.out, []);
});

test("missing two duels in a row: the second starts without a new wait", async (t) => {
  const { w, room, clients, hub } = await betweenDuels(t),
    gone = 0;
  await goAway(t, hub, clients, gone);
  await playToDuel(w, room, [gone]);
  assertForfeit(room, clients, hub, gone);
  await finishForfeited(room, clients, gone);
  await hub.alarm();
  await playToDuel(w, room, [gone]);
  assertForfeit(room, clients, hub, gone);
});

test("a player at 8 points who stays away gains nothing", async (t) => {
  const { w, room, clients, hub } = await betweenDuels(t),
    gone = 2;
  room.onslaught.match.points = [0, 0, 8];
  room.score = [0, 0, 8];
  await goAway(t, hub, clients, gone);
  await playToDuel(w, room, [gone]);
  await finishForfeited(room, clients, gone);
  assert.equal(room.phase, "picking");
  assert.deepEqual(room.score, [3, 2, 8]);
});

test("two players missing: no duel starts", async (t) => {
  const { w, room, clients, hub } = await betweenDuels(t);
  await pickAll(w, room);
  await goAway(t, hub, clients, 1);
  await goAway(t, hub, clients, 2);
  await w.call(0, "deck", {
    deck: deckOf(w.registry.data.players.p0.pool, room.minDeck),
  });
  await w.call(0, "ready");
  assert.equal(room.phase, "drafting");
  assert.deepEqual([...room.missing].sort(), [1, 2]);
});

test("the Pairs setting's order of 18 turns is a turn order of its own", async () => {
  const room = await lobby(await world(), { turnOrder: "evenPairs" });
  assert.equal(room.onslaught.turnOrder, "evenPairs");
});
