// Three-player Tag rooms: a third seat in the registry, and a hub where both guests talk to the host.
import test from "node:test";
import assert from "node:assert/strict";
import { FakeContext } from "../../android/net_test_harness.mjs";
import { Registry, TRIO_FULL, TRIO_UPDATE } from "./registry.mjs";
const { TagHub } = await import("./hub.mjs");

const PLAYERS = 3;

test("a three-player room seats two guests, who keep their seats", async () => {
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
  await assert.rejects(call("join", { code }), { message: TRIO_UPDATE });
  const guests = [];
  for (const joinId of ["one", "two"])
    guests.push(await call("join", { code, joinId, players: PLAYERS }));
  assert.deepEqual(
    guests.map((guest) => guest.seat),
    [1, 2],
  );
  await assert.rejects(call("join", { code, players: PLAYERS }), {
    message: TRIO_FULL,
  });

  const restarted = new Registry({ saved: structuredClone(saved) });
  const again = await restarted.request(
    "join",
    { code, joinId: "two", players: PLAYERS },
    "",
    "b",
  );
  assert.equal(again.token, guests[1].token);
  await restarted.request("leave", { code }, guests[0].token, "b");
  const next = await restarted.request(
    "join",
    { code, players: PLAYERS },
    "",
    "b",
  );
  assert.equal(next.seat, 1, "the seat that was left goes to the next player");
});

test("the hub links each guest with the host only", async () => {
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
  const [host, one, two] = [await join(0), await join(1), await join(2)];
  assert.deepEqual(
    host.inbox.filter((frame) => frame.hub === "peer").map(({ seat }) => seat),
    [1, 2],
  );
  for (const { inbox } of [host, one, two]) inbox.length = 0;

  await host.say('{"to":2,"q":1}');
  assert.deepEqual([one.inbox, two.inbox], [[], [{ q: 1 }]]);
  await two.say('{"q":5,"from":1}');
  assert.deepEqual(host.inbox, [{ q: 5, from: 2 }]);
  assert.deepEqual(one.inbox, []);

  await hub.webSocketClose(one.server);
  assert.deepEqual(host.inbox.at(-1), { hub: "peer", online: false, seat: 1 });
});
