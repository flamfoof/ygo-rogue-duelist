// "Hex a rival" in a room: three simulated clients on a real DraftRegistry and MatchHub. Who may hex and what the
// hex does to the next duel; the duel effects are in tests/js/onslaught-curses.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDecks,
  clientsOf,
  openRoom,
  pickAll,
  world,
} from "./three-seat-world.mjs";
import {
  afterGame,
  createHex,
} from "../../android/web/src/onslaught/onslaught-hex.js";
import catalog from "./draft-catalog.json" with { type: "json" };

const stinkers = catalog.packs.find(({ id }) => id === "CUSTOM-STINKERS");
const junk = new Set([...stinkers.common, ...stinkers.rare]);

// Every client reports the same places, which ends the duel.
async function finish(room, clients, ...seats) {
  for (const client of clients)
    await client.say({
      t: "result",
      game: room.game,
      n: 0,
      places: seats.map((seat) => [seat]),
      reason: "last-standing",
    });
}

async function nextDuel(w, room) {
  await pickAll(w, room);
  await buildDecks(w, room);
  assert.equal(room.phase, "duel");
}

test("last place hexes a rival for one duel, once per match, and not after game 2", async () => {
  const w = await world();
  const room = await openRoom(w, { size: 3, hex: true, shadow: true });
  await buildDecks(w, room);
  const clients = await clientsOf(w);

  await finish(room, clients, 0, 1, 2);
  assert.deepEqual(Object.keys(room.onslaught.hex.offers), ["2"]);
  assert.equal(room.onslaught.hex.offers[2].length, 3);
  await w.call(0, "hex", { target: 1, curse: "junk" }, 400);
  room.onslaught.hex.offers[2] = ["junk", "tax", "frailty"];
  await w.call(2, "hex", { target: 2, curse: "junk" }, 400);
  await w.call(2, "hex", { target: 0, curse: "junk" });
  await w.call(2, "hex", { target: 1, curse: "tax" }, 400);

  await nextDuel(w, room);
  assert.deepEqual(room.onslaught.hex.active, [
    { by: 2, target: 0, curse: "junk" },
  ]);
  const extra = (seat) =>
    room.decks[seat].main.length - room.startDecks[seat].main.length;
  assert.deepEqual([extra(0), extra(1), extra(2)], [5, 0, 0]);
  assert.equal(
    room.decks[0].main.filter((id) => junk.has(id)).length >= 5,
    true,
  );
  // A request during the duel changes nothing.
  await w.call(2, "hex", { target: 0, curse: null });
  assert.equal(room.onslaught.hex.active.length, 1);

  // Game 2: gone, and nobody is offered one.
  await finish(room, clients, 0, 1, 2);
  assert.deepEqual(room.onslaught.hex.active, []);
  assert.deepEqual(room.onslaught.hex.offers, {});

  // The midpoint reward comes first.
  for (const seat of [0, 1, 2]) await w.call(seat, "midpoint", { index: 0 });
  // Game 3: seat 2 has used theirs.
  await nextDuel(w, room);
  assert.equal(room.decks[0].main.length, room.startDecks[0].main.length);
  await finish(room, clients, 0, 1, 2);
  assert.deepEqual(room.onslaught.hex.offers, {});
});

test("a room without the setting has no hex", async () => {
  const w = await world();
  const room = await openRoom(w, { size: 3, noRelics: true });
  await buildDecks(w, room);
  const clients = await clientsOf(w);
  await finish(room, clients, 0, 1, 2);
  assert.equal(room.onslaught.hex, undefined);
  await w.call(2, "hex", { target: 0, curse: "tax" }, 400);
});

for (const [name, settings, hexes] of [
  ["with shadow relics brings no hex", { shadow: true }, []],
  ["without shadow relics brings a hex", {}, ["2"]],
  ["without any relics brings a hex", { noRelics: true, shadow: true }, ["2"]],
])
  test(`game 2 ${name}`, () => {
    const hex = afterGame(
      { ...createHex(), game: 1 },
      {
        places: [[0], [1], [2]],
        midpoint: !!settings.shadow && !settings.noRelics,
      },
    );
    assert.deepEqual(Object.keys(hex.offers), hexes);
  });
