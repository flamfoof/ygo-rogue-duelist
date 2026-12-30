// Three headless clients of a Rotating 1v1v1 room for rotating-match.test.mjs. Each one is the game's own DraftUI (room
// hub link, duel relay, clock and result votes) with the screens left out, on a real DraftRegistry and MatchHub
// (multiplayer/cloudflare/three-seat-world.mjs). Duels run on the real engine and every client answers its own prompts.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";
import { FakeNet, sleep } from "../../android/net_test_harness.mjs";
import { duelMap } from "../../android/web/src/collector/collector-rules.js";
import { flipPerspective } from "../../android/web/src/engine/tag-duel.js";
import {
  deckOf,
  world,
} from "../../multiplayer/cloudflare/three-seat-world.mjs";
import { randomAnswer, randomSource } from "./onslaught-engine.mjs";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const ENDPOINT = "https://test";
const SEATS = [0, 1, 2];
const ATTEMPTS = 20;
// Real time between two looks at the clients, and the looks that must show no change before they count as settled.
const LOOK_MS = 3;
const QUIET_LOOKS = 4;
const SETTLE_LOOKS = 4000;

const read = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const PYTHON_EXE = path.join(ROOT, "python/python.exe");
const GAME_DATA = "android/web/public/content.json";
// True when the game data is built and Python is there.
export const rotatingReady = () =>
  [PYTHON_EXE, path.join(ROOT, GAME_DATA)].every((file) => fs.existsSync(file));
const content = rotatingReady() ? read(GAME_DATA) : null;

// Any property or call gives another of these: enough DOM for code that draws and is not looked at here.
function anything() {
  const target = function () {};
  return new Proxy(target, {
    get: (object, key) => {
      if (key === Symbol.toPrimitive) return () => "";
      if (key === "then") return undefined;
      return (object[key] ??= anything());
    },
    apply: () => anything(),
    construct: () => anything(),
  });
}

function stubBrowser() {
  const nothing = () => {};
  const document = anything();
  for (const name of ["querySelector", "getElementById"])
    document[name] = () => null;
  document.querySelectorAll = () => [];
  Object.assign(globalThis, {
    window: globalThis,
    document,
    addEventListener: nothing,
    removeEventListener: nothing,
    matchMedia: () => ({ matches: false, addEventListener: nothing }),
    localStorage: {
      getItem: () => null,
      setItem: nothing,
      removeItem: nothing,
    },
    Audio: anything(),
    Image: anything(),
  });
}

// What a client asks the Python backend for, answered by the campaign's own modules.
const PYTHON = `import json,sys
sys.path.insert(0,'game')
import game_path
game_path.install()
import draft_relics, random_cards
call={'draft-duel-setup':draft_relics.duel_setup,'draft-random-cards':random_cards.draft_cards}
sys.stdout.write(json.dumps(call[sys.argv[1]](json.load(sys.stdin))))`;
const python = (action, value) =>
  JSON.parse(
    execFileSync(PYTHON_EXE, ["-B", "-c", PYTHON, action], {
      cwd: ROOT,
      input: JSON.stringify(value),
      encoding: "utf8",
      maxBuffer: 1 << 26,
    }),
  );

export async function rotatingWorld() {
  stubBrowser();
  const server = await world(),
    { registry } = server;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith(ENDPOINT))
      return registry.fetch(
        new Request(url, { method: init.method, body: init.body }),
      );
    return new Response(
      fs.readFileSync(path.join(ROOT, "android/web/public", url)),
    );
  };
  new FakeNet(async (url, protocols) => {
    const response = await registry.fetch(
      new Request(url.replace(/^ws/, "http"), {
        headers: {
          Upgrade: "websocket",
          "Sec-WebSocket-Protocol": protocols.join(", "),
        },
      }),
    );
    if (response.status !== 101) return response;
    const socket = response.webSocket.server;
    const hub = [...server.hubs.values()].find((h) =>
      h.ctx.sockets.includes(socket),
    );
    return { status: 101, webSocket: response.webSocket, hub };
  });
  const { DraftUI } = await import("../../android/web/src/draft/draft-ui.js");
  return new Match(server, DraftUI);
}

// One room and its three players, by room seat.
class Match {
  clients = [];
  duelists = [];
  // Every relic setup a client asked for, so a test can check which relics a duel was played with.
  setups = [];
  random = randomSource(7);
  constructor(server, DraftUI) {
    Object.assign(this, { server, DraftUI });
  }
  get room() {
    return this.server.registry.data.rooms[this.code];
  }
  get hub() {
    return [...this.server.hubs.values()][0];
  }

  // A client for `duelist`: a new one, or one that replaces a closed app.
  client(duelist) {
    const ui = new this.DraftUI({
      backend: async (action, value) => {
        if (action === "draft-duel-setup") this.setups.push(value);
        return python(action, value);
      },
      content,
      dialog: (title, body) => ui.dialogs.push(`${title}: ${body}`),
      root: anything(),
      onView: (view) => ui.views.push(view.phase),
      onDuel: async (snapshot) => (ui.snapshot = snapshot),
      onExit: async () => {},
      onResult: () => {},
    });
    Object.assign(ui, {
      endpoint: ENDPOINT,
      duelist: structuredClone(duelist),
      dialogs: [],
      errors: [],
      views: [],
      // The screen turns a failure into a dialog; the test keeps the failure itself.
      enqueue: (task) =>
        this.DraftUI.prototype.enqueue.call(ui, async () => {
          try {
            await task();
          } catch (error) {
            ui.errors.push(error);
            throw error;
          }
        }),
      render: () => {},
      // Boosters and the deck editor are screens; the test builds decks itself.
      action: async () => {},
      showFusions: async () => {},
      showListNews: () => {},
    });
    return ui;
  }

  // Registers three players, hosts, joins and starts the draft. `characters` by seat.
  async open(settings = {}, characters = [0, 2, 3]) {
    for (const seat of SEATS) {
      const duelist = {
        id: "p" + seat,
        token: `token-${seat}${"-".repeat(40)}`,
        character: characters[seat],
        name: "Player " + seat,
        packs: [],
        pool: [],
        status: "alive",
      };
      this.duelists.push(duelist);
      this.clients.push(this.client(duelist));
      await this.clients[seat].api("register", { duelist });
    }
    const host = await this.clients[0].api("host", {
      size: 3,
      rotating: true,
      ...settings,
    });
    this.code = host.room.code;
    for (const seat of [1, 2])
      await this.clients[seat].api("join", { code: this.code });
    for (const seat of SEATS) await this.send(seat, "open-ready");
  }

  // Seat `seat` asks the Worker for `op` and shows the answer.
  async send(seat, op, body) {
    const ui = this.clients[seat];
    await ui.queued(async () => ui.accept(await ui.api(op, body)));
    await this.settle();
  }

  // Everyone's decks, filled from their pools by the client's own Ready-at-0:00 path, then Ready.
  async ready(seats = SEATS) {
    for (const seat of seats) {
      await this.send(seat, "poll");
      const record = this.server.registry.data.players["p" + seat];
      await this.send(seat, "deck", {
        deck: deckOf(record.pool, this.room.minDeck),
      });
      await this.send(seat, "ready");
    }
  }

  // The Draft Screen, in turn order, then deck building.
  async draft() {
    for (const seat of this.room.pickOrder) {
      if (this.room.picks[seat]) continue;
      await this.send(seat, "pick", this.freeOffer());
    }
  }
  freeOffer() {
    const { offer, picks } = this.room,
      free = (list, key) =>
        list.findIndex((_, i) => !picks.some((pick) => pick?.[key] === i));
    return {
      pack: free(offer.packs, "pack"),
      relic: free(offer.relics || [], "relic"),
    };
  }

  // Waits until no queue is busy and nothing moves any more.
  async settle() {
    let quiet = 0,
      before = "";
    for (let look = 0; look < SETTLE_LOOKS && quiet < QUIET_LOOKS; look++) {
      await Promise.all(this.live().map((ui) => ui.queue));
      await sleep(LOOK_MS);
      const now = JSON.stringify([
        this.room?.phase,
        this.room?.game,
        this.hub?.meta?.count,
        this.live().map((ui) => [
          ui.applied,
          ui.gameKey,
          ui.shown,
          !!ui.hub?.isOpen,
        ]),
      ]);
      quiet = now === before ? quiet + 1 : 0;
      before = now;
    }
    if (quiet < QUIET_LOOKS) throw Error("The clients never settled.");
  }
  live() {
    return this.clients.filter((ui) => ui.alive);
  }

  // The player closes the game: the socket drops and nothing more is heard from this client.
  async close(seat) {
    // The test's clock stands still on its own: a player who leaves now must not count as gone since the duel began.
    vi.setSystemTime(Date.now() + 1000);
    this.clients[seat].destroy();
    await this.settle();
  }
  // The player opens the game again and is restored into the room.
  async reopen(seat) {
    const ui = (this.clients[seat] = this.client(this.duelists[seat]));
    ui.restoring = true;
    await this.send(seat, "poll");
    ui.restoring = false;
    await this.settle();
  }
  // Time passes (Date only; sockets and timers stay real). Players still there keep their link alive.
  advance(ms) {
    vi.setSystemTime(Date.now() + ms);
    for (const socket of this.hub.ctx.sockets) socket.pongAt = Date.now();
  }
  // Time passes and the hub's alarm fires.
  async later(ms) {
    this.advance(ms);
    await this.hub.alarm();
    await this.settle();
  }

  // The duel that is on: clients of this game, keyed by seat.
  inDuel() {
    const key = `${this.code}:${this.room.game}`;
    return this.clients.filter(
      (ui) => ui.alive && ui.gameKey === key && ui.game,
    );
  }

  // Every client present holds the same duel, and the watcher is shown no hidden card.
  expectSameState() {
    const clients = this.inDuel(),
      state = (ui) =>
        JSON.stringify({
          applied: ui.applied,
          checksum: ui.game.checksum(),
          turn: ui.game.turn,
          lp: ui.game.lp,
          finished: ui.game.finished?.player ?? null,
        });
    const states = new Set(clients.map(state));
    if (states.size > 1)
      throw Error("Clients differ: " + clients.map(state).join(" | "));
    for (const ui of clients) {
      if (ui.game.errors.length)
        throw Error("Engine errors: " + ui.game.errors.join(" | "));
      if (ui.spectating) expectNothingHidden(ui);
    }
  }

  // The duelist the engine waits for answers one prompt, as their screen would: from their own view of it (seat 1 of
  // the engine sees the two sides swapped). Returns false when the duel is over or nobody can answer.
  async move() {
    const ui = this.inDuel().find(
      (client) =>
        !client.spectating &&
        !client.game.finished &&
        client.snapshot?.tag?.canRespond,
    );
    if (!ui) return false;
    const number = ui.applied,
      flipped = duelMap(this.room).slot(this.clients.indexOf(ui)) === 1,
      prompt = ui.snapshot.pending;
    for (
      let attempt = 0;
      ui.applied === number && attempt < ATTEMPTS;
      attempt++
    ) {
      // The engine's own choice first; a random one when that is refused.
      const chosen = attempt ? null : ui.game.auto(ui.game.pending),
        response = attempt
          ? randomAnswer(prompt, this.random, ui.game.data)
          : flipped
            ? flipPerspective(chosen)
            : chosen;
      try {
        await ui.session.request("duel-response", { response, number });
      } catch {}
      ui.flushMoves();
      await this.settle();
    }
    if (ui.applied === number && !ui.game.finished)
      throw Error(
        `No answer was taken for message ${prompt.type}: ${ui.errors.at(-1)?.stack}`,
      );
    return true;
  }

  // Plays the current duel to its end (or `steps` answers), checking the state after every answer.
  async play(steps = Infinity) {
    const game = this.room.game;
    let answers = 0;
    while (
      answers < steps &&
      this.room.phase === "duel" &&
      this.room.game === game &&
      (await this.move())
    ) {
      answers++;
      if (this.room.game === game && this.room.phase === "duel")
        this.expectSameState();
    }
    return answers;
  }

  async stop() {
    for (const ui of this.live()) ui.destroy();
  }
}

function expectNothingHidden(ui) {
  const state = ui.snapshot;
  if (state.pending) throw Error("The watcher was sent a prompt.");
  for (const side of state.players) {
    if (side.hand.some((card) => card?.code))
      throw Error("The watcher was sent a hand.");
    for (const card of [...side.monsters, ...side.spells])
      if (card && !(card.position & 5) && card.code)
        throw Error("The watcher was sent a face-down card.");
  }
}
