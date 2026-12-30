// Rotating 1v1v1 Draft: three simulated clients play a whole match on a real DraftRegistry and MatchHub
// (three-seat-world.mjs). The hub never runs a duel engine, so the test only sends what the clients would.
import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as nextTick } from "node:timers/promises";
import { DROP_GRACE } from "./hub.mjs";
import {
  buildDecks,
  clientsOf,
  openRoom,
  pickAll,
  world,
} from "./three-seat-world.mjs";

const HOST = { size: 3, rotating: true };
const RECONNECT_TIME = 300000;

// Both duelists report the winner: a place in the pair, or 2 for a draw.
async function endDuel(room, clients, winner) {
  const { game } = room;
  for (const seat of clients[0].hub.meta.rotating.duelists)
    await clients[seat].say({ t: "result", game, n: 0, winner });
  // The registry's word to the hub is not waited for.
  await nextTick();
}
const duelists = (clients) => clients[0].hub.meta.rotating.duelists;

test("three clients play a rotating match: a full cycle, drafts for all, an absent player, the win and play on", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const w = await world(),
    room = await openRoom(w, HOST);
  await buildDecks(w, room);
  const clients = await clientsOf(w),
    { hub } = clients[0];

  // Duel 1 is A v B and A goes first. C watches: their votes and answers count for nothing.
  assert.equal(room.phase, "duel");
  assert.deepEqual(duelists(clients), [0, 1]);
  assert.equal(hub.meta.actor, 0);
  await clients[2].say({ t: "result", game: 1, n: 0, winner: 1 });
  await clients[2].say({ t: "clock", game: 1, number: 0, turn: 5, actor: 1 });
  assert.equal(hub.meta.turn, 1);
  await w.call(2, "surrender", { game: 1 }, 400);
  const answer = { response: { type: 1 }, nextActor: 1, turn: 2 };
  await clients[0].say({ t: "r", game: 1, n: 0, ...answer });
  assert.equal(clients[2].last("ev").n, 0, "the third player sees the duel");
  await w.call(1, "surrender", { game: 1 });
  assert.deepEqual(room.score, [1, 0, 0]);

  // Duels 2 and 3 follow at once. One win each, so the cycle ends in a draft for all three.
  assert.deepEqual(duelists(clients), [1, 2]);
  assert.equal(hub.meta.actor, 1);
  await endDuel(room, clients, 0);
  assert.deepEqual(duelists(clients), [0, 2]);
  assert.equal(hub.meta.actor, 2);
  await endDuel(room, clients, 1);
  assert.equal(room.phase, "picking");
  assert.deepEqual(room.score, [1, 1, 1]);
  assert.deepEqual([...room.pickOrder].sort(), [0, 1, 2]);
  await pickAll(w, room);
  assert.deepEqual(
    room.relics.map((relics) => relics.length >= 1),
    [true, true, true],
  );
  await buildDecks(w, room);

  // Cycle 2: a draw is a win for nobody. B left during it as a watcher would, and is missing when their duel starts.
  assert.equal(room.rotating.cycle, 2);
  assert.deepEqual(room.score, [0, 0, 0]);
  await endDuel(room, clients, 2);
  assert.deepEqual(room.score, [0, 0, 0]);
  await endDuel(room, clients, 1);
  await clients[1].leave();
  await endDuel(room, clients, 0);
  assert.equal(room.phase, "picking");
  assert.deepEqual(room.score, [1, 0, 1]);

  // B's reconnect time runs out at the Draft Screen: they are picked for, and the other two go on.
  assert.equal(room.pickOrder[0], 1, "fewest wins picks first");
  t.mock.timers.tick(DROP_GRACE + RECONNECT_TIME + 1000);
  for (const seat of [0, 2]) clients[seat].ping();
  await hub.alarm();
  await nextTick();
  assert.deepEqual(room.absent, [1]);
  assert.ok(room.picks[1].auto);
  assert.equal(hub.deadline(), null, "nothing left to wake up for");
  for (const seat of room.pickOrder.slice(1)) {
    const pack = room.offer.packs.findIndex(
      (_, i) => !room.picks.some((pick) => pick?.pack === i),
    );
    const relic = room.offer.relics.findIndex(
      (_, i) => !room.picks.some((pick) => pick?.relic === i),
    );
    await w.call(seat, "pick", { pack, relic });
  }
  assert.deepEqual(room.ready, [false, true, false]);
  await buildDecks(w, room, [0, 2]);

  // Cycle 3: B forfeits both of their duels as they start.
  assert.equal(room.game, 7);
  await hub.alarm();
  await nextTick();
  assert.deepEqual(room.score, [1, 0, 0]);
  assert.equal(room.games.at(-1).reason, "Player away");
  assert.deepEqual(duelists(clients), [1, 2]);
  await hub.alarm();
  await nextTick();
  assert.deepEqual(room.score, [1, 0, 1]);
  clients[1] = await w.connect(1);
  assert.deepEqual(room.absent, []);
  await endDuel(room, clients, 0);
  assert.equal(room.phase, "decided");
  assert.equal(room.winner, 0);
  assert.equal(w.registry.data.players.p0.wins, 1);
  assert.equal(w.registry.data.players.p1.history.at(-1).won, false);

  // Everyone plays on: a draft, then a new cycle. Then someone ends the match.
  for (let seat = 0; seat < 3; seat++)
    await w.call(seat, "continue", { value: true });
  assert.equal(room.phase, "picking");
  await pickAll(w, room);
  await buildDecks(w, room);
  assert.deepEqual(duelists(clients), [0, 1]);
  assert.deepEqual(room.rotating.matchesWon, [1, 0, 0]);
  await endDuel(room, clients, 1);
  await endDuel(room, clients, 0);
  assert.equal(room.winner, 1, "two wins take the match before the third duel");
  await w.call(2, "continue", { value: false });
  assert.equal(room.phase, "complete");
});
