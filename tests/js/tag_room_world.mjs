// Simulated clients of a three- or four-player Tag room, for tag_trio_room.test.mjs: the real rooms Worker and TagHub
// behind a fake network, one real TagSession each with their own engines, and the host's campaign in a Python process
// (tests/python/tag_room_backend.py). Each test file must mock the screen-only modules (sounds, emotes, replays).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { FakeContext, FakeNet } from "../../android/net_test_harness.mjs";
import { RoomRegistry } from "../../multiplayer/cloudflare/worker.mjs";
import { TagHub } from "../../multiplayer/cloudflare/hub.mjs";
import { TagSession } from "../../android/web/src/multiplayer/tag-session.js";
import { TagDuel } from "../../android/web/src/engine/tag-duel.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
export const content = json("android/web/public/content.json");
let resources = null;
const loadResources = () =>
  (resources ??= [
    json("android/web/public/engine-data.json"),
    json("android/web/public/scripts.json"),
  ]);

const CHARACTERS = [0, 1, 2, 3]; // Yugi, Kaiba, Joey, Mai
const WAIT_MS = 30_000; // the longest one step of the room may take
const MAX_ANSWERS = 6000;
const PROLONGED_LP = 1_000_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export async function until(what, check) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) throw Error("Timed out: " + what);
    await sleep(2);
  }
}

// The host's campaign process.
function campaignProcess(folder) {
  const bundled = path.join(ROOT, "python/python.exe"),
    child = spawn(
      fs.existsSync(bundled) ? bundled : "python",
      [path.join(ROOT, "tests/python/tag_room_backend.py"), folder],
      { stdio: ["pipe", "pipe", "inherit"] },
    ),
    waiting = [];
  // A closed session's last timer may still call the stopped process.
  child.stdin.on("error", () => {});
  createInterface({ input: child.stdout }).on("line", (line) => {
    const { resolve, reject } = waiting.shift(),
      reply = JSON.parse(line);
    if (reply.error) reject(Error(reply.error));
    else resolve(reply.result);
  });
  return {
    call: (action, value) =>
      new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
        child.stdin.write(JSON.stringify({ action, value }) + "\n");
      }),
    stop: () => child.kill(),
  };
}

// The rooms Worker with one TagHub per room, and the browser globals the clients need.
function rooms() {
  const hubs = new Map(),
    hubOf = (code) => {
      if (!hubs.has(code))
        hubs.set(code, new TagHub(new FakeContext(), { ROOMS: null }));
      return hubs.get(code);
    };
  const registry = new RoomRegistry(new FakeContext(), {
    TAG_HUB: {
      idFromName: (name) => name,
      get: (code) => ({
        fetch: (request, init) =>
          hubOf(code).fetch(
            typeof request === "string" ? new Request(request, init) : request,
          ),
      }),
    },
  });
  globalThis.fetch = (url, init) => registry.fetch(new Request(url, init));
  const net = new FakeNet(async (url, protocols) => {
    const code = protocols.find((p) => p.startsWith("room.")).slice(5),
      response = await registry.fetch(
        new Request(url.replace(/^ws/, "http"), {
          headers: { "Sec-WebSocket-Protocol": protocols.join(", ") },
        }),
      );
    return {
      status: response.status,
      webSocket: response.webSocket,
      hub: hubOf(code),
    };
  });
  const stored = new Map();
  globalThis.localStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  };
  globalThis.shadowCpuDelay = () => -120; // the CPU does not wait for animations
  return { net };
}

// A whole room: `clients[seat]` is that player's {session, chat, errors}; a device keeps its address when it joins a
// resumed run in another seat.
export async function teamRoom(size) {
  const SEATS = Array.from({ length: size }, (_, seat) => seat),
    guests = SEATS.slice(1),
    characters = CHARACTERS.slice(0, size);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "tag-room-")),
    { net } = rooms(),
    clients = [];
  const world = {
    net,
    clients,
    seats: SEATS,
    code: null,
    campaign: campaignProcess(folder),
  };
  const profile = await world.campaign.call("test-profile", characters);

  // A new game on a player's device. The same seat keeps its address, and so its saved seat token.
  world.open = (seat, options = {}) => {
    const client = { seat, chat: [], errors: [], name: "p" + seat };
    client.session = new TagSession({
      endpoint: `https://${client.name}.test`,
      character: characters[seat],
      profile,
      content,
      backend: (action, value) =>
        seat === 0
          ? world.campaign.call(action, value)
          : Promise.resolve(
              action === "draft-random-cards" ? { cards: [] } : 0,
            ),
      duelFactory: () =>
        new TagDuel([...content.cards, ...content.tokenCards]).init(
          loadResources(),
        ),
      onStatus: (state, detail) => {
        if (state === "error") client.errors.push(String(detail));
      },
      ...options,
    });
    client.session.onChat = (line) => client.chat.push(line);
    return (clients[seat] = client);
  };
  // The host opens a room and the others join, in the given order of devices.
  world.room = async (options, devices = guests) => {
    world.open(0, options);
    ({ code: world.code } = await clients[0].session.host({
      players: SEATS.length,
    }));
    const joined = [];
    for (const device of devices) {
      joined.push(world.open(device));
      await joined.at(-1).session.join(world.code);
    }
    for (const client of joined) {
      client.seat = client.session.seat;
      clients[client.seat] = client;
    }
  };
  // A full team in a new room, and the run started: everyone is at the first opponent choice.
  world.start = async () => {
    await world.room({ slot: 1 });
    await world.viewing("lobby", (view) => view.phase === "lobby");
    await world.send(0, "start");
    await world.viewing("first draft", (view) => view.phase === "draft");
  };
  // Waits until every listed player's screen satisfies `check`.
  world.viewing = (what, check, seats = SEATS) =>
    until(what, () =>
      seats.every((seat) => {
        const { view } = clients[seat].session;
        return view && check(view, seat);
      }),
    );
  // One player's command, as the screen sends it, then waits for everyone to have the answer.
  world.send = async (seat, action, value, seats = SEATS) => {
    const result = await clients[seat].session.request(action, value);
    await world.current(seats);
    return result;
  };
  world.current = (seats = SEATS) =>
    world.viewing(
      "revision",
      (view) => view.revision >= clients[0].session.view.revision,
      seats,
    );
  // The host's device is closed: the run is paused and saved, then the app starts over.
  world.closeRoom = async () => {
    for (const seat of guests) world.drop(seat);
    await clients[0].session.exit();
    world.campaign.stop();
    world.campaign = campaignProcess(folder);
  };
  // Leaves a player's game: their link closes without saying goodbye, as when a phone loses the app.
  world.drop = (seat) => {
    const { session } = clients[seat];
    session.peer.suspend();
    session.crew?.stop();
    session.engine?.destroy();
    session.engine = null;
  };
  world.rejoin = async (seat) => {
    world.open(seat);
    await clients[seat].session.join(world.code);
    await world.viewing("rejoin", () => true, [seat]);
  };

  // Every player locks in on an opponent nobody has, with a ready deck; the duel starts on all screens.
  world.lockIn = async (seats = SEATS) => {
    for (const seat of seats) {
      await world.send(seat, "auto", undefined, seats);
      const { view } = clients[seat].session,
        taken = view.opponents.filter((id, other) => view.ready[other]),
        opponent = view.run.routes.find((id) => !taken.includes(id));
      await world.send(
        seat,
        "ready",
        { selected: clients[seat].session.view.run.selected, opponent },
        seats,
      );
    }
    await world.dueling(seats);
  };
  world.dueling = (seats = SEATS) =>
    until("duel start", () =>
      seats.every((seat) => clients[seat].session.engine?.pending),
    );
  // Heals both sides far up (the room tool), so a duel under test cannot end before the test is done with it.
  world.prolong = async () => {
    const host = clients[0].session;
    for (const side of [0, 1])
      await host.enqueue(() =>
        host.admin({ kind: "heal", side, amount: PROLONGED_LP }),
      );
    await world.inStep(SEATS.filter((seat) => clients[seat].session.engine));
  };
  // Ends the open duel as a team victory, without playing it.
  world.winNow = async (seats = SEATS) => {
    const host = clients[0].session;
    await host.enqueue(async () => {
      host.engine.destroy();
      host.engine = null;
      host.log = [];
      await world.campaign.call("tag-finish", {
        winner: 0,
        lp: host.view.run.lp,
        events: [],
      });
      await host.broadcast();
    });
    await world.viewing("duel over", (view) => view.phase !== "duel", seats);
  };
  // All present players lock the same shop button.
  world.shop = async (value, seats = SEATS) => {
    let result;
    for (const seat of seats)
      result = await world.send(seat, "shop-lock", value, seats);
    return result;
  };
  // Answers any cursed offer and leaves the shop.
  world.nextDuel = async (seats = SEATS) => {
    const offer = clients[0].session.view.run.cursed_offer;
    if (offer) await world.send(0, "cursed-choose", offer.options[0], seats);
    await world.shop({ intent: "next" }, seats);
    await world.viewing("next duel", (view) => view.phase === "draft", seats);
  };

  // Waits until every listed player's engine has applied all the host's steps.
  world.inStep = (seats = SEATS) =>
    until("duel step", () => {
      const host = clients[0].session;
      return seats.every((seat) => {
        const { session } = clients[seat];
        if (!host.engine) return !session.engine;
        return (
          session.engine &&
          session.log.length === host.log.length &&
          session.duelSeed === host.duelSeed
        );
      });
    });
  // What each listed player's engine says the duel is.
  world.checksums = (seats = SEATS) =>
    seats.map((seat) => clients[seat].session.engine.checksum());
  // One answer of the duel: by the player whose turn it is, or waited for when the CPU plays it.
  world.step = async (seats = SEATS) => {
    const host = clients[0].session,
      engine = host.engine,
      seat = engine.respondingSeat,
      steps = host.log.length;
    if (seat === null || host.crew.playsForCpu(seat)) {
      await until("the CPU's answer", () => host.log.length > steps);
    } else {
      const { session } = clients[seat];
      // A player who came back hears from the host that the seat is theirs again; until then their answers do not count.
      await until(
        "the seat to be theirs",
        () => !session.crew.playsForCpu(seat),
      );
      await session.request("duel-response", {
        number: session.engine.responseNumber,
        response: session.engine.auto(),
      });
      await until("the answer to arrive", () => host.log.length > steps);
    }
    await world.inStep(seats);
  };
  // Plays with automatic answers until `done(hostEngine)` or the end. Checks every player's state after every step.
  world.play = async (done = () => false, seats = SEATS) => {
    const host = clients[0].session;
    await world.inStep(seats);
    for (let i = 0; i < MAX_ANSWERS; i++) {
      const engine = host.engine;
      if (!engine || engine.finished || done(engine)) return;
      const states = new Set(world.checksums(seats));
      if (states.size !== 1) throw Error("The players' duels differ.");
      await world.step(seats);
    }
    throw Error("The duel did not end.");
  };
  world.close = async () => {
    for (const client of clients) {
      if (!client) continue;
      client.session.peer.suspend();
      client.session.crew?.stop();
      clearTimeout(client.session.aiTimer);
      clearTimeout(client.session.pauseTimer);
      client.session.engine?.destroy();
      client.session.engine = null;
    }
    world.campaign.stop();
  };
  return world;
}
