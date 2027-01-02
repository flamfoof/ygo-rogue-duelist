// Three- and four-player Tag rooms: the extra seats in the registry, and a hub where every guest talks to the host.
import test from "node:test";
import assert from "node:assert/strict";
import { FakeContext } from "../../android/net_test_harness.mjs";
import {
  QUAD_FULL,
  QUAD_UPDATE,
  Registry,
  TRIO_FULL,
  TRIO_UPDATE,
} from "./registry.mjs";
const { TagHub } = await import("./hub.mjs");

const MESSAGES = {
  3: { full: TRIO_FULL, update: TRIO_UPDATE },
  4: { full: QUAD_FULL, update: QUAD_UPDATE },
};
const guestsOf = (size) => Array.from({ length: size - 1 }, (_, i) => i + 1);

async function seatsGuests(PLAYERS) {
  let saved = {};
  const registry = new Registry({
    save: async (rooms) => {
      saved = rooms;
    },
  });
  const call = (action, body, auth = "") =>
    registry.request(action, body, auth, "a");
  const { code, players } = await call("create", { players: PLAYERS });
  assert.equal(players, PLAYERS);
  await assert.rejects(call("join", { code }), {
    message: MESSAGES[PLAYERS].update,
  });
  if (PLAYERS > 3)
    await assert.rejects(call("join", { code, players: PLAYERS - 1 }), {
      message: MESSAGES[PLAYERS].update,
    });
  const guests = [];
  for (const seat of guestsOf(PLAYERS))
    guests.push(
      await call("join", { code, joinId: "join" + seat, players: PLAYERS }),
    );
  assert.deepEqual(
    guests.map((guest) => guest.seat),
    guestsOf(PLAYERS),
  );
  await assert.rejects(call("join", { code, players: PLAYERS }), {
    message: MESSAGES[PLAYERS].full,
  });

  const restarted = new Registry({ saved: structuredClone(saved) });
  const again = await restarted.request(
    "join",
    { code, joinId: "join" + (PLAYERS - 1), players: PLAYERS },
    "",
    "b",
  );
  assert.equal(again.token, guests.at(-1).token);
  await restarted.request("leave", { code }, guests[0].token, "b");
  const next = await restarted.request(
    "join",
    { code, players: PLAYERS },
    "",
    "b",
  );
  assert.equal(next.seat, 1, "the seat that was left goes to the next player");
}

async function linksGuests(PLAYERS) {
  const hub = new TagHub(new FakeContext(), {});
  const join = async (seat) => {
    const { webSocket } = await hub.fetch(
        new Request("https://hub/", {
          headers: { "X-Seat": String(seat), "X-Players": String(PLAYERS) },
        }),
      ),
      inbox = [];
    webSocket.fake = {
      fromServer: (text) => inbox.push(JSON.parse(text)),
      closedByServer() {},
    };
    return {
      inbox,
      server: webSocket.server,
      say: (text) => hub.webSocketMessage(webSocket.server, text),
    };
  };
  const players = [await join(0)];
  for (const seat of guestsOf(PLAYERS)) players.push(await join(seat));
  const [host, one] = players,
    last = players.at(-1),
    others = players.slice(1, -1);
  assert.deepEqual(
    host.inbox.filter((frame) => frame.hub === "peer").map(({ seat }) => seat),
    guestsOf(PLAYERS),
  );
  for (const { inbox } of players) inbox.length = 0;

  await host.say(`{"to":${PLAYERS - 1},"q":1}`);
  assert.deepEqual(last.inbox, [{ q: 1 }]);
  for (const { inbox } of others) assert.deepEqual(inbox, []);
  // A seat the room does not have reaches nobody.
  if (PLAYERS < 4) await host.say('{"to":3,"q":2}');
  assert.deepEqual(last.inbox, [{ q: 1 }]);
  await last.say('{"q":5,"from":1}');
  assert.deepEqual(host.inbox, [{ q: 5, from: PLAYERS - 1 }]);
  assert.deepEqual(one.inbox, []);

  await hub.webSocketClose(one.server);
  assert.deepEqual(host.inbox.at(-1), { hub: "peer", online: false, seat: 1 });
}

for (const players of [3, 4]) {
  test(`a ${players}-player room seats its guests, who keep their seats`, () =>
    seatsGuests(players));
  test(`the hub of ${players} links each guest with the host only`, () =>
    linksGuests(players));
}
