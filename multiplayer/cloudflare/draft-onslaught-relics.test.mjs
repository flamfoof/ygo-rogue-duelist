// Relics in three-player rooms: what is offered, and the midpoint reward after game 2 ("Cursed relics setting" in
// draft-onslaught.md).
import test from "node:test";
import assert from "node:assert/strict";
import { EXCLUDED_RELICS, seatDuel } from "./onslaught-room.mjs";
import { lastPlaces, SHADOW_RELICS } from "./onslaught-midpoint.mjs";
import { takeSaveReport } from "./onslaught-save.mjs";
import { PICK_TIME_GRACE } from "../../android/web/src/collector/collector-rules.js";
import {
  buildDecks,
  clientsOf,
  openRoom,
  pickAll,
  world,
} from "./three-seat-world.mjs";

const BANNED = ["cursed_zombies_bargain"];
const separable = (key) => SHADOW_RELICS[key].drop !== undefined;

// Plays one duel in which seats finish in `places`.
async function play(w, room, places) {
  await buildDecks(w, room);
  const clients = await clientsOf(w);
  for (const client of clients)
    await client.say({
      t: "result",
      game: room.game,
      places: places.map((seat) => [seat]),
      reason: "last-standing",
      n: 0,
    });
}

async function twoGames(settings) {
  const w = await world(),
    room = await openRoom(w, { size: 3, ...settings });
  await play(w, room, [0, 1, 2]);
  assert.equal(room.phase, "picking", "no midpoint after game 1");
  await pickAll(w, room);
  await play(w, room, [0, 1, 2]);
  return { w, room };
}

test("Draft Screens offer five relics, none of them shadow, banned or left out", async () => {
  const w = await world(),
    room = await openRoom(w, { size: 3, shadow: true });
  await play(w, room, [0, 1, 2]);
  assert.equal(room.offer.relics.length, 5);
  for (const key of room.offer.relics) {
    assert.ok(!key.startsWith("cursed_"), key);
    assert.ok(!EXCLUDED_RELICS.includes(key), key);
  }
});

test("shadow relics are off unless the host turns them on", async () => {
  const { room } = await twoGames({});
  assert.equal(room.phase, "picking");
  assert.equal(room.onslaught.midpoint, undefined);
});

test("last place is the fewest points, then the lower finish in game 2, then both", () => {
  assert.deepEqual(lastPlaces([6, 4, 2], [3, 2, 1]), [2]);
  assert.deepEqual(lastPlaces([5, 4, 3], [2, 1, 3]), [2]);
  assert.deepEqual(lastPlaces([5, 3, 3], [3, 2, 1]), [2]);
  assert.deepEqual(lastPlaces([6, 3, 3], [2, 2, 2]), [1, 2]);
});

test("the pool has no banned relic", () => {
  for (const key of BANNED) assert.ok(!(key in SHADOW_RELICS), key);
});

test("after game 2 last place takes a relic without its drawback or skips, the others must take one", async () => {
  const { w, room } = await twoGames({ shadow: true });
  assert.equal(room.phase, "midpoint");
  const { offers, last } = room.onslaught.midpoint;
  assert.deepEqual(last, [2]);
  for (const offer of offers) {
    assert.equal(new Set(offer).size, 3);
    for (const key of offer) assert.ok(key in SHADOW_RELICS, key);
  }
  assert.ok(offers[2].every(separable), "only separable drawbacks");

  await w.call(0, "midpoint", { index: -1 }, 400);
  await w.call(0, "midpoint", { index: 1 });
  await w.call(0, "midpoint", { index: 0 }, 400);
  await w.call(2, "midpoint", { index: 0 });
  assert.equal(room.phase, "midpoint");
  await w.call(1, "midpoint", { index: 2 });

  assert.equal(room.phase, "picking", "the usual picks follow");
  assert.ok(room.relics[0].includes(offers[0][1]));
  assert.ok(room.relics[2].includes(offers[2][0]));
  assert.deepEqual(room.onslaught.clean, [[], [], [offers[2][0]]]);

  // Once per match: game 3 goes straight to the picks.
  await pickAll(w, room);
  await play(w, room, [0, 1, 2]);
  assert.notEqual(room.phase, "midpoint");
});

test("last place may skip", async () => {
  const { w, room } = await twoGames({ shadow: true });
  const before = room.relics[2].length;
  await w.call(2, "midpoint", { index: -1 });
  await w.call(0, "midpoint", { index: 0 });
  await w.call(1, "midpoint", { index: 0 });
  assert.equal(room.phase, "picking");
  assert.equal(room.relics[2].length, before);
});

const PICK_TIME = 30000;

// Two games in a room whose pick timer is running on the midpoint screen.
async function timedMidpoint() {
  const w = await world(),
    room = await openRoom(w, { size: 3, shadow: true });
  room.pickTime = PICK_TIME;
  await play(w, room, [0, 1, 2]);
  await pickAll(w, room);
  await play(w, room, [0, 1, 2]);
  assert.equal(room.phase, "midpoint");
  return { w, room };
}

test("when the midpoint timer runs out, last place skips and the others get one with its drawback", async () => {
  const { w, room } = await timedMidpoint();
  const { offers } = room.onslaught.midpoint;
  const before = room.relics.map((list) => list.length);
  assert.ok(room.pickUntil);
  assert.equal(w.registry.pickTimeUp(room, room.pickUntil), false);
  assert.ok(w.registry.pickTimeUp(room, room.pickUntil + PICK_TIME_GRACE));
  assert.equal(room.phase, "picking");
  assert.equal(room.relics[2].length, before[2]);
  for (const seat of [0, 1])
    assert.ok(offers[seat].includes(room.relics[seat].at(-1)));
  assert.deepEqual(room.onslaught.clean, [[], [], []]);
});

test("a player missing on the midpoint screen is chosen for by the same rule", async () => {
  const { w, room } = await timedMidpoint();
  const before = room.relics[2].length;
  room.missing = [2];
  w.registry.advanceOnslaught(room);
  await w.call(0, "midpoint", { index: 0 });
  await w.call(1, "midpoint", { index: 0 });
  assert.notEqual(room.phase, "midpoint");
  assert.equal(room.relics[2].length, before);
});

test("a match saved on the midpoint screen goes on there, with the timer started again", async () => {
  const { w, room } = await timedMidpoint();
  const { midpoint } = room.onslaught;
  await takeSaveReport(w.registry, room, { type: "save" });
  assert.equal(room.phase, "saved");
  assert.equal(room.pickUntil, undefined);
  room.saved.back = [true, true, true];
  room.saved.versions = Array(3).fill(room.version);
  await takeSaveReport(w.registry, room, { type: "resume" });
  assert.equal(room.phase, "midpoint");
  assert.ok(room.pickUntil);
  assert.deepEqual(room.onslaught.midpoint, midpoint);
});

test("a three-player room carries the texts of the changed relics", async () => {
  const w = await world(),
    room = await openRoom(w, { size: 3 });
  const { cursed_hollow_chalice: chalice } = room.onslaught.relicTexts;
  assert.match(chalice.text, /Gain 300 LP/);
  assert.match(chalice.clean, /Gain 300 LP\.$/);
});

test("Parasite Infestation is offered again", () => {
  assert.ok(!EXCLUDED_RELICS.includes("parasite_infestation"));
});

test("Premature Triumph takes the first seat; two owners roll for it", () => {
  const TRIUMPH = "cursed_premature_triumph";
  const seated = (...owners) => {
    const room = {
      size: 3,
      relics: [0, 1, 2].map((seat) => (owners.includes(seat) ? [TRIUMPH] : [])),
      onslaught: {},
    };
    seatDuel(room);
    return room.onslaught.order;
  };
  for (let game = 0; game < 30; game++) {
    assert.equal(seated(2)[0], 2);
    assert.equal(seated(1)[0], 1);
    const two = seated(0, 2);
    assert.deepEqual(two.slice(0, 2).sort(), [0, 2]);
    assert.equal(two[2], 1);
  }
});
