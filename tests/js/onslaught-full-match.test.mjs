// A whole Draft Onslaught match with every room option on: three clients running the real client duel code
// (onslaught-client.js), each with its own engine, against a real DraftRegistry and MatchHub, answering at random.
// The expected outcomes are the rules of docs/online-ideas/draft-onslaught.md. Skipped when the engine has not been
// built (tools/onslaught_engine/README.md).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import createCore, {
  OcgMessageType as M,
  OcgResponseType as R,
  SelectIdleCMDAction as I,
} from "../../android/web/vendor/package/dist/index.js";
import {
  answerOnslaughtDuel,
  followOnslaughtDuel,
  updateOnslaughtDuel,
} from "../../android/web/src/onslaught/onslaught-client.js";
import { actionCoins } from "../../android/web/src/onslaught/onslaught-coins.js";
import { HEX_CURSES } from "../../android/web/src/onslaught/onslaught-hex.js";
import { withinLists } from "../../android/web/src/onslaught/onslaught-lists.js";
import { listedName } from "../../multiplayer/cloudflare/onslaught-bans.mjs";
import { DROP_GRACE } from "../../multiplayer/cloudflare/hub.mjs";
import {
  deckOf,
  openRoom,
  world,
} from "../../multiplayer/cloudflare/three-seat-world.mjs";
import {
  ENGINE_WASM,
  engineBuilt,
  randomAnswer,
  randomSource,
} from "./onslaught-engine.mjs";

vi.mock(
  "../../android/web/src/onslaught/onslaught-engine-core.js",
  async () => ({
    createOnslaughtCore: async () =>
      createCore({ sync: true, wasmBinary: fs.readFileSync(ENGINE_WASM) }),
  }),
);
vi.mock("../../android/web/src/engine/engine.js", async (original) => ({
  ...(await original()),
  loadDuelResources: async () => resources(),
}));
vi.mock("../../android/web/src/onslaught/onslaught-hud.js", () => ({
  drawOnslaughtHud() {},
}));
vi.mock("../../android/web/src/multiplayer/room-admin.js", () => ({
  showAdminText() {},
}));
// The wire's BigInts, without the rest of the Tag session (which needs a page).
vi.mock("../../android/web/src/multiplayer/tag-session.js", () => ({
  decode: function decode(value) {
    if (!value || typeof value !== "object") return value;
    if (typeof value.__bigint === "string") return BigInt(value.__bigint);
    for (const key of Object.keys(value)) value[key] = decode(value[key]);
    return value;
  },
}));
vi.mock("../../android/web/src/duel/toss-3d.js", () => ({ play3DToss() {} }));

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const json = (file) =>
  JSON.parse(fs.readFileSync(ROOT + file, "utf8").replace(/^\uFEFF/, ""));
const content = engineBuilt() ? json("android/web/public/content.json") : null;
const hourfae = json("assets/data/hourfae-cards.json").cards;
let loaded = null;
const resources = () =>
  (loaded ??= [
    json("android/web/public/engine-data.json"),
    json("android/web/public/scripts.json"),
  ]);

const SEATS = [0, 1, 2];
const PLACE_POINTS = [3, 2, 1];
const PLACE_COINS = [160, 280, 400];
const ACTION_LIMIT = 40;
const TARGET = 9;
const OWNER_COINS = 30;
const MAX_STEPS = 3000;
const MAX_GAMES = 12;
const SAVE_GAME = 2;
const SAVE_STEP = 40;
const FORFEIT_GAME = 3;
const MISSING_SEAT = 1;
const RETURN_STEP = 15;
const TIMEOUT = 120_000;
const NOT_OFFERED = 99;
const EARLY_ANSWERS = 5;
// A little more than the first pause of onslaught-client.js VOTE_RETRY_MS.
const VOTE_RETRY = 1200;
const SEED = Number(process.env.MATCH_SEED) || 1;

// The duel's relic scripts, as the app gets them from Python (draft_relics.onslaught_setup).
const scriptCache = new Map();
async function python(action, value) {
  expect(action).toBe("draft-duel-setup");
  const argument = JSON.stringify(value);
  if (!scriptCache.has(argument))
    scriptCache.set(
      argument,
      execFileSync(
        "python",
        [
          "-B",
          "-c",
          [
            "import glob,json,os,sys",
            "sys.path[:0]=[d for d in glob.glob('game/*') if os.path.isdir(d)]+['game']",
            "import draft_relics",
            "print(json.dumps(draft_relics.onslaught_setup(json.load(sys.stdin))))",
          ].join("\n"),
        ],
        { cwd: ROOT, encoding: "utf8", input: argument },
      ),
    );
  return JSON.parse(scriptCache.get(argument));
}

const wire = (value) =>
  JSON.parse(
    JSON.stringify(value, (_, item) =>
      typeof item === "bigint" ? { __bigint: String(item) } : item,
    ),
  );

// One player's app: the fields of DraftUI that onslaught-client.js uses.
function createClient(match, seat) {
  const client = {
    seat,
    alive: true,
    content,
    python,
    socket: null,
    read: 0,
    sends: [],
    room: null,
    rebuilds: 0,
    hubSend(packet) {
      client.sends.push(client.socket.say(packet));
      return true;
    },
    async onDuel(state) {
      client.screen = state;
    },
    rebuild() {
      client.rebuilds++;
      client.forget();
    },
    // What closing the app loses: the duel and its log.
    forget() {
      client.game?.destroy();
      client.game = null;
      client.gameKey = null;
      client.events = [];
      client.resultSent = null;
      client.clockSent = null;
      client.duelLog = { confirmed: 0, outbox: new Map() };
    },
    async connect() {
      client.socket = await match.w.connect(seat);
      client.read = 0;
      await client.refresh();
      client.hello();
    },
    // What the app says on connecting, and again when its room's duel is running (again).
    hello() {
      client.sends.push(
        client.socket.say({
          t: "hello",
          game: client.room.game,
          after: client.events.length,
        }),
      );
    },
    async leave() {
      await client.socket.leave();
      client.socket = null;
    },
    // The room as the server shows it to this player, with the duel log this app holds.
    async refresh() {
      const { room } = await match.w.call(seat, "poll");
      if (room.game !== client.room?.game) client.forget();
      client.room = { ...room, events: client.events };
      client.hubInfo = { ...client.hubInfo, game: room.game };
    },
    receive(message) {
      if (message.actor !== undefined)
        client.hubInfo = {
          ...client.hubInfo,
          actor: message.actor,
          turn: message.turn,
        };
      const add = (event, number) => {
        client.events[number] = event;
        client.duelLog.outbox.delete(number);
      };
      if (message.game !== undefined && message.game !== client.room.game)
        return;
      if (message.t === "ev") add(message, message.n);
      if (message.t === "sync")
        message.events.forEach((event, i) => add(event, message.from + i));
      expect(message.t).not.toBe("desync");
      client.duelLog.confirmed = client.events.length;
    },
  };
  client.forget();
  return client;
}

// Delivers everything on the wire until the three apps and the hub are quiet.
async function pump(match) {
  for (let busy = true; busy;) {
    busy = false;
    for (const client of match.online()) {
      await Promise.all(client.sends.splice(0));
      const fresh = client.socket.inbox.slice(client.read);
      client.read += fresh.length;
      for (const message of fresh) client.receive(message);
      if (client.room.phase === "duel")
        await updateOnslaughtDuel(client, client.room);
      if (fresh.length || client.sends.length) busy = true;
    }
  }
}

// Hands one app what has arrived, without waiting for its screen.
async function deliver(client) {
  const fresh = client.socket.inbox.slice(client.read);
  client.read += fresh.length;
  for (const message of fresh) client.receive(message);
  followOnslaughtDuel(client);
  await Promise.all(client.sends);
}

// What the engine of each app holds; all of it must be the same everywhere.
const stateOf = ({ game }) =>
  JSON.stringify([
    game.checksum(),
    game.duel.game,
    game.duel.lifePoints,
    game.duel.sides,
    game.actions,
    game.actorSeat,
  ]);

function expectSameDuel(match) {
  const [first, ...others] = match.online().map(stateOf);
  for (const other of others) expect(other).toBe(first);
}

// What all three apps must be told alike between duels.
const shared = ({
  phase,
  game,
  score,
  relics,
  onslaught: { match, hex, lists, order },
}) => ({
  phase,
  game,
  score,
  relics,
  match,
  hex,
  lists,
  order,
});

async function expectSameRoom(match) {
  const views = [];
  for (const client of match.online()) {
    await client.refresh();
    views.push(shared(client.room));
  }
  for (const view of views.slice(1)) expect(view).toEqual(views[0]);
}

const player = (match, seat) => match.w.registry.data.players["p" + seat];

// What a player has to build from: their cards, and the Random Pack boosters their app builds from seeds.
const collected = ({ pool, randomBoosters = [] }) =>
  pool.length + randomBoosters.length;

// The server's dice, shuffles, seeds and offers from one seed, so that a match that fails can be played again.
function seedServer(seed) {
  const random = randomSource(seed);
  vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
    for (let i = 0; i < array.length; i++) array[i] = random() * 2 ** 32;
    return array;
  });
}

async function startMatch(settings) {
  seedServer(SEED + settings.turnLimit);
  const w = await world();
  const room = await openRoom(w, {
    size: 3,
    between: "shop",
    hex: true,
    ...settings,
  });
  const match = {
    w,
    room,
    random: randomSource(settings.turnLimit * 7919),
    points: [0, 0, 0],
    played: 0,
    hexed: new Set(),
    picked: [],
    curses: new Set(),
    online: () => match.clients.filter((client) => client.socket),
  };
  match.clients = SEATS.map((seat) => createClient(match, seat));
  return match;
}

// A legal Deck from the player's pool under the ban list, with the Hourfae cards they own in it.
function deckFor(match, seat) {
  const { pool } = player(match, seat);
  const allowed = withinLists(pool, match.room.onslaught.lists, listedName);
  const deck = deckOf(allowed, match.room.minDeck);
  const owned = [
    ...new Set(allowed.filter((id) => hourfae.some((card) => card.id === id))),
  ].slice(0, 3);
  deck.main.splice(0, owned.length, ...owned);
  return deck;
}

async function readyUp(match, seats) {
  for (const seat of seats) {
    await match.w.call(seat, "deck", { deck: deckFor(match, seat) });
    await match.w.call(seat, "ready");
  }
}

// The player the duel is waiting for.
function asked(match) {
  const client = match
    .online()
    .find(
      ({ game, seat, room }) =>
        game.actorSeat === room.onslaught.order.indexOf(seat),
    );
  expect(client, "someone online must be asked").toBeTruthy();
  return client;
}

// Sends `response` as the asked player's answer; the duel's log moves on by one step on all three.
async function send(match, client, response) {
  const number = client.applied;
  expect(
    answerOnslaughtDuel(client, { number, response }, wire),
    "the answer was sent",
  ).toBe(true);
  await pump(match);
  expect(client.applied, "the duel moved on").toBeGreaterThan(number);
}

const answer = (match) => {
  const client = asked(match);
  return send(
    match,
    client,
    randomAnswer(client.screen.pending, match.random, resources()[0]),
  );
};

// An answer the engine refuses (a summon that is not offered) costs nothing: the same player is asked again, and all
// three clients stay together. False when this is not the moment for it.
async function refuse(match) {
  const client = asked(match);
  if (client.screen.pending.type !== M.SELECT_IDLECMD) return false;
  const before = client.game.checksum();
  await send(match, client, {
    type: R.SELECT_IDLECMD,
    action: I.SELECT_SUMMON,
    index: NOT_OFFERED,
  });
  expectSameDuel(match);
  expect(client.game.checksum()).toBe(before);
  expect(asked(match)).toBe(client);
  expect(client.screen.pending.type).toBe(M.SELECT_IDLECMD);
  return true;
}

// Plays the current duel to its result. `during(step)` can interrupt it.
async function playDuel(match, during = async () => {}) {
  const { room } = match;
  expect(room.phase).toBe("duel");
  for (const client of match.online()) await client.refresh();
  await pump(match);
  let result = null;
  for (let step = 0; room.phase === "duel" && step < MAX_STEPS; step++) {
    await during(step);
    expectSameDuel(match);
    const view = match.online()[0].game;
    await answer(match);
    result = view.duel?.game.result ?? result;
    if (room.phase === "duel") expectSameDuel(match);
  }
  expect(room.phase).not.toBe("duel");
  for (const client of match.online()) {
    expect(client.rebuilds, "no client fell out of step").toBe(0);
    expect(client.game.duel.errors).toEqual([]);
  }
  return result;
}

// The rules' own arithmetic, kept apart from the game's: points and place coins per room seat.
function expectedScore(result, order, forfeit) {
  let groups = result.places.map((group) => group.map((seat) => order[seat]));
  if (forfeit !== null)
    groups = [
      ...groups.map((group) => group.filter((seat) => seat !== forfeit)),
      [forfeit],
    ].filter((group) => group.length);
  const points = [0, 0, 0];
  const coins = [0, 0, 0];
  let position = 0;
  for (const group of groups) {
    position += group.length;
    for (const seat of group)
      if (seat !== forfeit) {
        points[seat] = PLACE_POINTS[position - 1];
        coins[seat] = PLACE_COINS[position - 1];
      }
  }
  return { points, coins, groups };
}

const inShop = (match) => match.room.onslaught.between === "shop";

// Plays one duel and checks what it paid.
async function playGame(match, during) {
  const { room, w } = match;
  const { order, forfeit, hex } = room.onslaught;
  const gold = SEATS.map((seat) => player(match, seat).gold || 0);
  const relics = structuredClone(room.relics);
  const active = structuredClone(hex.active);
  const game = room.game;
  const result = await playDuel(match, during);
  match.played++;
  const views = match.online()[0].game;
  const expected = expectedScore(result, order, forfeit ?? null);
  match.points = match.points.map((total, s) => total + expected.points[s]);
  expect(room.onslaught.match.points).toEqual(match.points);
  expect(room.games.at(-1).game).toBe(game);
  for (const seat of SEATS) {
    const actions =
      seat === forfeit ? 0 : actionCoins(views.actions[order.indexOf(seat)]);
    expect(actions).toBeLessThanOrEqual(ACTION_LIMIT);
    expect((player(match, seat).gold || 0) - gold[seat]).toBe(
      inShop(match) ? expected.coins[seat] + actions : 0,
    );
  }
  expect(room.relics).toEqual(relics);

  const best = Math.max(...match.points);
  const winners =
    best >= TARGET ? SEATS.filter((seat) => match.points[seat] === best) : [];
  expect(room.onslaught.match.winners).toEqual(winners);
  const between = inShop(match) ? "shopping" : "picking";
  expect(room.phase).toBe(winners.length ? "decided" : between);

  // Hexes last one duel; then whoever finished last may cast one, once a match. With shadow relics, last place gets
  // the midpoint reward after game 2 instead.
  expect(room.onslaught.hex.active).toEqual([]);
  const midpoint = room.onslaught.shadow && room.onslaught.hex.game === 2;
  const mayHex =
    forfeit == null && !winners.length && !midpoint
      ? expected.groups
          .slice(
            expected.groups[0].length === 1 && result.reason === "instant-win"
              ? 1
              : -1,
          )
          .flat()
          .filter((seat) => !match.hexed.has(seat))
      : [];
  expect(Object.keys(room.onslaught.hex.offers).map(Number).sort()).toEqual(
    [...mayHex].sort(),
  );
  for (const offer of Object.values(room.onslaught.hex.offers)) {
    expect(new Set(offer).size).toBe(3);
    for (const id of offer)
      expect(HEX_CURSES.map((curse) => curse.id)).toContain(id);
  }
  for (const { curse } of active) match.curses.add(curse);
  await expectSameRoom(match);
  return { result, groups: expected.groups, forfeit };
}

// Whoever may hex curses the leader.
async function castHexes(match) {
  const { room, w } = match;
  const offers = Object.entries(room.onslaught.hex.offers);
  for (const [by, curses] of offers) {
    const seat = Number(by);
    if (!match.online().some((client) => client.seat === seat)) continue;
    const [target] = SEATS.filter((other) => other !== seat).sort(
      (a, b) => match.points[b] - match.points[a],
    );
    await w.call(seat, "hex", { target, curse: curses[0] });
    match.hexed.add(seat);
    expect(room.onslaught.hex.chosen).toContainEqual({
      by: seat,
      target,
      curse: curses[0],
    });
  }
}

// What one player buys: a relic, a card, a pack, a ban and a limit, as far as the coins go.
async function shop(match, seat) {
  const { room, w } = match;
  const buyer = player(match, seat);
  const { stock, stockId, lists } = buyer.shop;
  let coins = buyer.gold;
  const body = { stockId, items: [] };
  for (const kind of ["relic", "card", "pack"]) {
    const index = stock.findIndex(
      (item) => item.kind === kind && !item.sold && item.price <= coins,
    );
    if (index < 0) continue;
    body.items.push(index);
    coins -= stock[index].price;
  }
  for (const [row, limit, price] of [
    ["ban", 0, 120],
    ["limit", 1, 80],
  ]) {
    const offer = lists[row].offers.find(
      (entry) => entry.limits.includes(limit) && !entry.lift,
    );
    if (!offer || price > coins) continue;
    body[row] = { id: offer.id, limit };
    coins -= price;
  }
  if (!body.items.length && !body.ban && !body.limit) return;
  const relic = body.items
    .map((index) => stock[index])
    .find((item) => item.kind === "relic");
  const relicCount = room.relics[seat].length;
  const poolSize = buyer.pool.length;
  await w.call(seat, "shop-buy", body);
  expect(player(match, seat).gold).toBe(coins);
  if (relic) {
    // It joins the player's relics, unless it fuses with one of them.
    const owned = room.relics[seat];
    expect(owned.includes(relic.id) || owned.length <= relicCount).toBe(true);
  }
  if (body.items.some((index) => stock[index].kind !== "relic"))
    expect(player(match, seat).pool.length).toBeGreaterThan(poolSize);
}

// The draft picks: last place first, 5 relics and 5 packs offered, one of each for every player who is there.
async function pickRound(match, groups) {
  const { room, w } = match;
  expect(room.phase).toBe("picking");
  expect([room.offer.relics.length, room.offer.packs.length]).toEqual([5, 5]);
  const lastFirst = [...groups].reverse();
  let at = 0;
  for (const group of lastFirst) {
    expect(room.pickOrder.slice(at, at + group.length).sort()).toEqual(
      [...group].sort(),
    );
    at += group.length;
  }
  for (const [index, seat] of room.pickOrder.entries()) {
    const relicCount = room.relics[seat].length;
    const poolSize = collected(player(match, seat));
    const relic = room.offer.relics[index];
    await w.call(seat, "pick", { relic: index, pack: index });
    match.picked.push({ seat, relic, relicCount, poolSize });
  }
  expect(room.phase).toBe("drafting");
  for (const { seat, relic, relicCount, poolSize } of match.picked.splice(0)) {
    const owned = room.relics[seat];
    expect(owned.includes(relic) || owned.length <= relicCount).toBe(true);
    expect(collected(player(match, seat))).toBeGreaterThan(poolSize);
  }
}

// The shop: everyone there buys, then all bans and limits take effect together. `leaver` goes missing meanwhile.
async function shopRound(match, leaver) {
  const { room, w } = match;
  expect(room.phase).toBe("shopping");
  const present = SEATS.filter((seat) => seat !== leaver);
  for (const seat of present) await shop(match, seat);
  await castHexes(match);
  await expectSameRoom(match);
  const bought = present.flatMap((seat) =>
    Object.values(player(match, seat).shop.lists)
      .map((row) => row.bought)
      .filter(Boolean),
  );
  const gold = SEATS.map((seat) => player(match, seat).gold);
  const decks = SEATS.map((seat) =>
    player(match, seat).deck.main.map(listedName),
  );
  if (leaver !== null) await goMissing(match, leaver);
  // The clock may have closed the shop while the player was being waited for.
  await match.online()[0].refresh();
  for (const seat of present)
    if (room.phase === "shopping") await w.call(seat, "shop-done");
  expect(room.phase).toBe("drafting");

  // Everything bought is on the list; a banned card pays each other owner 30 coins.
  for (const change of bought)
    expect(
      room.onslaught.lists.find((entry) => entry.name === change.name)?.limit,
    ).toBeLessThanOrEqual(change.limit);
  for (const seat of SEATS) {
    const { owner, refund } = player(match, seat).listCoins;
    const owned = new Set(
      bought
        .filter(
          (change) => change.limit === 0 && decks[seat].includes(change.name),
        )
        .map((change) => change.name),
    );
    expect(owner % OWNER_COINS).toBe(0);
    expect(owner).toBeLessThanOrEqual(OWNER_COINS * owned.size);
    expect(player(match, seat).gold).toBe(gold[seat] + owner + refund);
  }
}

// The picks or the shop, the hexes and deck building, up to the start of the next duel.
async function betweenGames(match, groups, leaver = null) {
  const { room } = match;
  if (inShop(match)) await shopRound(match, leaver);
  else {
    await castHexes(match);
    await pickRound(match, groups);
  }
  const present = SEATS.filter((seat) => seat !== leaver);
  const chosen = structuredClone(room.onslaught.hex.chosen);
  await readyUp(match, present);
  expect(room.phase).toBe("duel");
  expect(room.onslaught.hex.active).toEqual(chosen);
  // Banned and limited cards are not in the new Decks.
  for (const seat of present)
    for (const { name, limit } of room.onslaught.lists)
      expect(
        room.decks[seat].main.filter((id) => listedName(id) === name).length,
      ).toBeLessThanOrEqual(limit);
}

// All three save in the middle of the duel, close the app and come back.
async function saveAndContinue(match) {
  const { room, w } = match;
  expect(room.relics.flat().length).toBeGreaterThan(0);
  expect(room.onslaught.hex.active.length).toBeGreaterThan(0);
  const before = stateOf(match.clients[0]);
  const kept = JSON.stringify([room.relics, room.onslaught, room.decks]);
  for (const client of match.clients)
    await client.socket.say({
      t: "save",
      agree: true,
    });
  expect(room.phase).toBe("saved");
  for (const client of match.clients) {
    await client.leave();
    client.forget();
  }
  for (const client of match.clients) {
    await w.call(client.seat, "resume");
    await client.connect();
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(room.phase).toBe("duel");
  for (const client of match.clients) {
    await client.refresh();
    client.hello();
  }
  await pump(match);
  expect(JSON.stringify([room.relics, room.onslaught, room.decks])).toBe(kept);
  for (const client of match.clients) expect(stateOf(client)).toBe(before);
}

// The player's connection goes and their offline time runs out.
async function goMissing(match, seat) {
  const client = match.clients[seat];
  const { hub } = client.socket;
  await client.leave();
  client.forget();
  await hub.alarm();
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + DROP_GRACE + 400000 });
  for (const other of match.online()) other.socket.ping();
  await hub.alarm();
  expect(match.room.missing).toEqual([seat]);
}

async function comeBack(match, seat) {
  await match.w.call(seat, "status");
  await match.clients[seat].connect();
  await pump(match);
}

async function playMatch(settings, { interruptions }) {
  const match = await startMatch(settings);
  const { room } = match;
  await readyUp(match, SEATS);
  expect(room.phase).toBe("duel");
  expect(room.relics).toEqual([[], [], []]);
  for (const client of match.clients) await client.connect();

  let lastGroups = [];
  let refused = false;
  let saved = false;
  let forfeited = false;
  while (match.played < MAX_GAMES) {
    const number = match.played + 1;
    const forfeit = room.onslaught.forfeit ?? null;
    const { groups } = await playGame(match, async (step) => {
      if (!refused && step > 0) refused = await refuse(match);
      if (
        interruptions &&
        !saved &&
        number === SAVE_GAME &&
        step === SAVE_STEP
      ) {
        saved = true;
        await saveAndContinue(match);
      }
      if (forfeit !== null && step === RETURN_STEP) {
        await comeBack(match, forfeit);
        expectSameDuel(match);
      }
    });
    lastGroups = groups;
    if (room.phase === "decided") break;
    if (interruptions && number === FORFEIT_GAME - 1) {
      await betweenGames(match, groups, MISSING_SEAT);
      expect(room.onslaught.forfeit).toBe(MISSING_SEAT);
      forfeited = true;
    } else {
      // A duel over before the player came back: they are back now.
      for (const client of match.clients)
        if (!client.socket) await comeBack(match, client.seat);
      await betweenGames(match, groups);
      expect(room.onslaught.forfeit).toBe(null);
    }
  }
  expect(room.phase).toBe("decided");
  expect(refused).toBe(true);
  if (interruptions) expect([saved, forfeited]).toEqual([true, true]);

  // Play on: points start again; relics, coins and both lists stay, and everyone may hex again.
  const kept = structuredClone([room.relics, room.onslaught.lists]);
  const won = [...room.onslaught.match.matchesWon];
  for (const seat of SEATS)
    await match.w.call(seat, "continue", { value: true });
  match.points = [0, 0, 0];
  match.hexed.clear();
  expect(room.onslaught.match.points).toEqual(match.points);
  expect(room.onslaught.match.matchesWon).toEqual(won);
  expect([room.relics, room.onslaught.lists]).toEqual(kept);
  expect(room.onslaught.hex.used).toEqual([]);
  await betweenGames(match, lastGroups);
  await playGame(match);

  // One player leaving ends it for all three, with no winner; the others are told who left.
  await match.w.call(2, "leave");
  expect([room.phase, room.winner]).toEqual(["complete", null]);
  for (const seat of [0, 1])
    expect(player(match, seat).closed).toEqual({
      code: room.code,
      name: player(match, 2).name,
      left: true,
    });
  for (const client of match.clients) client.forget();
  return match;
}

describe.skipIf(!content)(
  "a whole three-player match with every option",
  () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it(
      "Pairs: save mid-duel, a forfeit, play on and a player leaving",
      async () => {
        const match = await playMatch(
          { turnOrder: "pairs", turnLimit: 24 },
          { interruptions: true },
        );
        expect(match.curses.size).toBeGreaterThan(0);
      },
      TIMEOUT,
    );

    it(
      "an answer given before the turn is handed over goes through by itself",
      async () => {
        const match = await startMatch({ turnOrder: "pairs", turnLimit: 24 });
        const { room } = match;
        await readyUp(match, SEATS);
        for (const client of match.clients) await client.connect();
        await pump(match);
        let early = 0;
        for (let step = 0; early < EARLY_ANSWERS && step < MAX_STEPS; step++) {
          const before = asked(match);
          const number = before.applied;
          const pick = (client) =>
            randomAnswer(
              client.game.snapshotFor(client.game.actorSeat).pending,
              match.random,
              resources()[0],
            );
          answerOnslaughtDuel(before, { number, response: pick(before) }, wire);
          // Everyone but one player's app follows; that one still shows an animation.
          const slow = match.clients.find((client) => client !== before);
          const quick = match.clients.filter((client) => client !== slow);
          for (let round = 0; round < 2; round++)
            for (const client of quick) await deliver(client);
          // The player asked next, as the apps that follow see it.
          const nextSeat = room.onslaught.order[before.game.actorSeat];
          const next = quick.find((client) => client.seat === nextSeat);
          if (next && next !== before) {
            expect(next.hubInfo.actor).not.toBe(next.seat);
            const held = { number: next.applied, response: pick(next) };
            expect(answerOnslaughtDuel(next, held, wire)).toBe(true);
            expect(next.duelLog.outbox.size, "not sent yet").toBe(0);
            // The slow app votes while its screen is still busy; the held answer needs nothing more.
            // Its first vote gets lost once, and is sent again.
            const { hubSend } = slow;
            if (!early) slow.hubSend = () => true;
            await deliver(slow);
            slow.hubSend = hubSend;
            if (!early) {
              for (const client of match.clients) await deliver(client);
              expect(next.applied, "still waiting").toBe(held.number);
              await new Promise((resolve) => setTimeout(resolve, VOTE_RETRY));
            }
            for (let round = 0; round < 2; round++)
              for (const client of match.clients) await deliver(client);
            expect(next.applied).toBeGreaterThan(held.number);
            expect(next.heldAnswer).toBe(null);
            early++;
          }
          await pump(match);
          expectSameDuel(match);
          expect(match.clients.map((client) => client.rebuilds)).toEqual([
            0, 0, 0,
          ]);
        }
        expect(early).toBe(EARLY_ANSWERS);
        for (const client of match.clients) client.forget();
      },
      TIMEOUT,
    );

    it(
      "Circle, with draft picks instead of the shop: a shorter match",
      async () => {
        await playMatch(
          { turnOrder: "circle", turnLimit: 12, between: "picks" },
          { interruptions: false },
        );
      },
      TIMEOUT,
    );
  },
);
