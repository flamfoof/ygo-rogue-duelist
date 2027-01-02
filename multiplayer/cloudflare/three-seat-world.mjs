// Simulated clients for the tests of three and four seat Draft rooms (draft-onslaught.test.mjs, draft-rotating.test.mjs): a
// real DraftRegistry and its real MatchHubs calling each other as the Workers do.
import assert from "node:assert/strict";
import { FakeContext } from "../../android/net_test_harness.mjs";
import { DraftRegistry } from "./collector.mjs";
import { MatchHub } from "./hub.mjs";
import cards from "./collector-cards.json" with { type: "json" };

const byId = new Map(cards.map((card) => [card.id, card]));

export function deckOf(pool, size) {
  const counts = new Map(),
    main = [];
  for (const id of pool) {
    const card = byId.get(id);
    // Hourfae cards (Draft Onslaught) are not in the card list and have rules of their own.
    if (!card || card.data.type & 64) continue;
    const copies = counts.get(card.name) || 0;
    if (copies < 3 && main.length < size) {
      counts.set(card.name, copies + 1);
      main.push(id);
    }
  }
  assert.equal(main.length, size);
  return { main, side: [], extra: [] };
}

const storageOf = () => {
  const values = new Map(),
    storage = {
      list: async () => values,
      put: async (key, value) => values.set(key, value),
      delete: async (key) => values.delete(key),
      setAlarm: async () => {},
    };
  storage.transaction = (job) => job(storage);
  return storage;
};

// A registry and its hubs, calling each other as the Workers do.
export async function world() {
  const hubs = new Map();
  let ready, registry;
  const env = {
    DRAFT: {
      idFromName: (name) => name,
      get: () => ({
        fetch: (url, init) => registry.fetch(new Request(url, init)),
      }),
    },
    MATCH_HUB: {
      idFromName: (name) => name,
      get: (name) => {
        if (!hubs.has(name))
          hubs.set(name, new MatchHub(new FakeContext(), env));
        const hub = hubs.get(name);
        return {
          fetch: (request, init) =>
            hub.fetch(
              typeof request === "string"
                ? new Request(request, init)
                : request,
            ),
        };
      },
    },
  };
  registry = new DraftRegistry(
    {
      storage: storageOf(),
      blockConcurrencyWhile: (job) => {
        ready = job();
      },
    },
    env,
  );
  await ready;

  const call = async (i, op, body = {}, status = 200) => {
    const response = await registry.fetch(
      new Request("https://test/v2/draft/" + op, {
        method: "POST",
        body: JSON.stringify({
          id: "p" + i,
          token: "token-" + i + "-".repeat(40),
          net: 3,
          draft: 11,
          version: "0.2.72",
          ...body,
        }),
      }),
    );
    const data = await response.json();
    assert.equal(
      response.status,
      status,
      op + " " + JSON.stringify(data).slice(0, 300),
    );
    return data;
  };

  // Opens seat i's socket on the room hub.
  const connect = async (i) => {
    const response = await registry.fetch(
      new Request("https://test/v3/draft/hub", {
        headers: {
          Upgrade: "websocket",
          "Sec-WebSocket-Protocol": `id.p${i}, auth.token-${i}${"-".repeat(40)}`,
        },
      }),
    );
    assert.equal(response.status, 101);
    const socket = response.webSocket,
      server = socket.server,
      inbox = [],
      hub = [...hubs.values()].find((h) => h.ctx.sockets.includes(server));
    socket.fake = {
      fromServer: (text) => inbox.push(JSON.parse(text)),
      closedByServer() {},
    };
    return {
      hub,
      inbox,
      say: (frame) => hub.webSocketMessage(server, JSON.stringify(frame)),
      last: (type) => inbox.findLast((message) => message.t === type),
      // The browser's keepalive: a silent socket is taken for gone.
      ping() {
        server.pongAt = Date.now();
      },
      async leave() {
        server.readyState = 3;
        await hub.webSocketClose(server);
      },
    };
  };
  return { registry, hubs, call, connect };
}

const CHARACTERS = [0, 2, 3, 1];

// Three players in a room of the first one's (four when settings.size says so), with the draft started. `protocol`: the
// draft protocol the clients announce when they host and join.
export async function openRoom(w, settings, protocol = 11) {
  const players = settings.size || 3;
  for (let i = 0; i < players; i++)
    await w.call(i, "register", {
      duelist: { id: "p" + i, name: "Player " + i, character: CHARACTERS[i] },
    });
  const host = await w.call(0, "host", { draft: protocol, ...settings });
  for (let i = 1; i < players; i++)
    await w.call(i, "join", { code: host.room.code, draft: protocol });
  const room = w.registry.data.rooms[host.room.code];
  for (let i = 0; i < players; i++) await w.call(i, "open-ready");
  return room;
}

export async function buildDecks(w, room, seats = [...room.players.keys()]) {
  for (const i of seats) {
    await w.call(i, "deck", {
      deck: deckOf(w.registry.data.players["p" + i].pool, room.minDeck),
    });
    await w.call(i, "ready");
  }
}

// Everyone picks a pack, and the relic beside it where relics are offered.
export async function pickAll(w, room) {
  for (const [pack, seat] of room.pickOrder.entries())
    await w.call(seat, "pick", { pack, relic: pack });
}

export const clientsOf = async (w, players = 3) => {
  const clients = [];
  for (let i = 0; i < players; i++) clients.push(await w.connect(i));
  return clients;
};
