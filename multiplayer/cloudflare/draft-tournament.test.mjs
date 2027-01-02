// Draft tournament rules (Nori, Discord 2026-12-17; user 2026-12-19). The host's window sets a deck-building time limit,
// a turn limit, the reconnect time and whether running out of turn time loses the duel or the match. Clients below draft
// protocol 7 cannot ask for them or join such a room; a room without them plays exactly as before.
import test from "node:test";
import assert from "node:assert/strict";
import { DraftRegistry } from "./collector.mjs";
import cards from "./collector-cards.json" with { type: "json" };
import { FakeContext } from "../../android/net_test_harness.mjs";
import {
  tournamentRules,
  autoDraftDeck,
  validateDraftDeck,
  DECK_TIME_GRACE,
  PICK_TIME_GRACE,
  turnLimitWinner,
} from "../../android/web/src/collector/collector-rules.js";
const { MatchHub, TURN_TIME, DISCONNECT_ALLOWANCE } = await import("./hub.mjs");
const byId = new Map(cards.map((c) => [c.id, c]));
function deckOf(pool, n) {
  const counts = new Map(),
    main = [];
  for (const id of pool) {
    const c = byId.get(id);
    if (c.data.type & 64) continue;
    const k = counts.get(c.name) || 0;
    if (k < 3 && main.length < n) {
      counts.set(c.name, k + 1);
      main.push(id);
    }
  }
  assert.equal(main.length, n);
  return { main, side: [], extra: [] };
}
async function registry() {
  const values = new Map(),
    alarms = [],
    storage = {
      list: async () => values,
      put: async (k, v) => values.set(k, v),
      delete: async (k) => values.delete(k),
      setAlarm: async (at) => alarms.push(at),
      getAlarm: async () => null,
    };
  storage.transaction = (fn) => fn(storage);
  let ready;
  const r = new DraftRegistry({
    storage,
    blockConcurrencyWhile: (fn) => {
      ready = fn();
    },
  });
  await ready;
  r.alarms = alarms;
  return r;
}
function caller(reg, draft = 7) {
  return async (i, op, body = {}, status = 200) => {
    const res = await reg.fetch(
      new Request("https://test/v2/draft/" + op, {
        method: "POST",
        body: JSON.stringify({
          id: "p" + i,
          token: "token-" + i + "-".repeat(40),
          net: 3,
          draft,
          version: "0.2.65",
          ...body,
        }),
      }),
    );
    const data = await res.json();
    assert.equal(
      res.status,
      status,
      op + " " + JSON.stringify(data).slice(0, 300),
    );
    return data;
  };
}
const RULES = {
  deckTime: 600000,
  turnLimit: 30,
  allowance: 900000,
  timeoutDuel: true,
};
async function room(reg, call, host = {}) {
  for (const [i, character] of [0, 23].entries())
    await call(i, "register", {
      duelist: { id: "p" + i, name: "Player " + i, character },
    });
  const made = await call(0, "host", host);
  await call(1, "join", { code: made.room.code });
  for (let i = 0; i < 2; i++) await call(i, "open-ready");
  return reg.data.rooms[made.room.code];
}

test("only known values pass; default values add nothing", () => {
  assert.deepEqual(tournamentRules(RULES), RULES);
  assert.deepEqual(
    tournamentRules({
      deckTime: 0,
      turnLimit: 0,
      allowance: 300000,
      timeoutDuel: false,
    }),
    {},
  );
  assert.deepEqual(
    tournamentRules({
      deckTime: 123,
      turnLimit: 7,
      allowance: 1,
      timeoutDuel: "yes",
    }),
    {},
  );
  assert.deepEqual(tournamentRules(null), {});
  assert.equal(turnLimitWinner([8000, 500]), 0);
  assert.equal(turnLimitWinner([100, 500]), 1);
  assert.equal(turnLimitWinner([300, 300]), 2);
});

test("a host on protocol 7 gets the rules; the draft starts its deck clock; spectators and the hub learn them", async () => {
  const reg = await registry(),
    call = caller(reg),
    before = Date.now(),
    r = await room(reg, call, RULES);
  for (const [k, v] of Object.entries(RULES)) assert.equal(r[k], v, k);
  assert.equal(r.phase, "drafting");
  assert(
    r.draftUntil >= before + 600000 && r.draftUntil <= Date.now() + 600000,
    "ten minutes from the draft start",
  );
  assert(
    reg.alarms.some((at) => at >= r.draftUntil + DECK_TIME_GRACE - 5),
    "an alarm waits for the deadline",
  );
  const seen = await call(1, "poll");
  assert.equal(seen.room.turnLimit, 30);
  assert.equal(seen.room.draftUntil, r.draftUntil);
  const watch = reg.watchRoom(r);
  assert.equal(watch.deckTime, 600000);
  assert.equal(watch.draftUntil, r.draftUntil);
  assert.deepEqual(
    [
      reg.hubSummary(r).turnLimit,
      reg.hubSummary(r).allowance,
      reg.hubSummary(r).timeoutDuel,
    ],
    [30, 900000, true],
  );
  // The duel clears the deadline; the next Draft Screen's boosters start a new one.
  for (let i = 0; i < 2; i++) {
    await call(i, "deck", { deck: deckOf(reg.data.players["p" + i].pool, 20) });
    await call(i, "ready");
  }
  assert.equal(r.phase, "duel");
  assert.equal(r.draftUntil, undefined);
  await call(0, "result", { number: 0, winner: 0 });
  await call(1, "result", { number: 0, winner: 0 });
  await call(1, "pick", { relic: 0, pack: 0 });
  const t = Date.now();
  await call(0, "pick", { relic: 1, pack: 1 });
  assert.equal(r.phase, "drafting");
  assert(r.draftUntil >= t + 600000);
});

test("a room without rules is unchanged: no deadline, no new fields", async () => {
  const reg = await registry(),
    r = await room(reg, caller(reg));
  for (const k of [
    "deckTime",
    "draftUntil",
    "turnLimit",
    "allowance",
    "timeoutDuel",
  ])
    assert.equal(r[k], undefined, k);
  const s = reg.hubSummary(r);
  assert.equal(s.turnLimit, undefined);
  assert.equal(s.allowance, undefined);
});

test("old clients: a host below protocol 7 gets no rules, and cannot join a room that has them", async () => {
  const reg = await registry(),
    old = caller(reg, 6);
  await old(0, "register", { duelist: { id: "p0", name: "A", character: 0 } });
  const made = await old(0, "host", RULES);
  for (const k of Object.keys(RULES))
    assert.equal(reg.data.rooms[made.room.code][k], undefined, k);
  const reg2 = await registry(),
    call2 = caller(reg2),
    old2 = caller(reg2, 6);
  await call2(0, "register", {
    duelist: { id: "p0", name: "A", character: 0 },
  });
  await old2(1, "register", { duelist: { id: "p1", name: "B", character: 2 } });
  const host = await call2(0, "host", { turnLimit: 20 });
  assert.match(
    (await old2(1, "join", { code: host.room.code }, 400)).error,
    /tournament rules\. Update/,
  );
});

test("deck time: after the grace the Worker readies everyone, filling a short deck from the pool", async () => {
  const reg = await registry(),
    call = caller(reg),
    r = await room(reg, call, { deckTime: 300000 });
  // Seat 0 readied in time; seat 1 left its deck at 12 cards.
  await call(0, "deck", { deck: deckOf(reg.data.players.p0.pool, 20) });
  await call(0, "ready");
  reg.data.players.p1.deck = deckOf(reg.data.players.p1.pool, 12);
  reg.expire(r.draftUntil + DECK_TIME_GRACE - 1);
  assert.equal(r.phase, "drafting", "nothing before the grace ends");
  reg.expire(r.draftUntil + DECK_TIME_GRACE);
  assert.equal(r.phase, "duel");
  const p1 = reg.data.players.p1;
  assert.equal(p1.deck.main.length, 20);
  assert.deepEqual(
    p1.deck.main.slice(0, 12),
    deckOf(p1.pool, 12).main,
    "the saved cards stay",
  );
  assert.deepEqual(validateDraftDeck(p1.deck, p1.pool, cards, 20), []);
});

// User, 2027-01-01: Quick Match has 2 minutes per relic and pack pick and 10 minutes per deck-building phase.
test("Quick Match rooms run the pick and deck timers; hosted rooms keep the host's settings", async () => {
  const reg = await registry(),
    call = caller(reg, 9),
    r = await room(reg, call, { quick: true });
  assert.equal(r.deckTime, 600000);
  assert.equal(r.pickTime, 120000);
  assert.equal(r.timeoutDuel, true);
  const left = r.draftUntil - Date.now();
  assert(left > 590000 && left <= 600000, "the first deck-building phase runs");
  // Nobody readies: the Worker starts the duel for them.
  reg.expire(r.draftUntil + DECK_TIME_GRACE);
  assert.equal(r.phase, "duel");
  // The Draft Screen after a duel: each pick has its own 2 minutes, then the Worker picks.
  reg.startPicking(r, 0);
  const first = r.pickOrder[0];
  assert(Math.abs(r.pickUntil - Date.now() - 120000) < 5000);
  reg.expire(r.pickUntil + PICK_TIME_GRACE);
  assert(r.picks[first].auto, "a relic and pack were picked for them");
  assert(r.offer.relics[r.picks[first].relic], "the relic is one of the offer");
  assert(r.pickUntil > Date.now() + 110000, "the other player's time starts");
  reg.expire(r.pickUntil + PICK_TIME_GRACE);
  assert.equal(r.phase, "drafting");
  assert(r.draftUntil > Date.now() + 590000, "the next deck gets 10 minutes");

  const other = await registry(),
    hosted = await room(other, caller(other, 9));
  assert.equal(hosted.deckTime, undefined);
  assert.equal(hosted.pickTime, undefined);
});

test("deck time: a pool too small for a legal deck starts the duel with a smaller one, never past three copies", async () => {
  const reg = await registry(),
    call = caller(reg),
    r = await room(reg, call, { deckTime: 300000 }),
    p1 = reg.data.players.p1,
    id = p1.pool.find((card) => !(byId.get(card).data.type & 64));
  p1.pool = Array(5).fill(id);
  reg.expire(r.draftUntil + DECK_TIME_GRACE);
  assert.equal(r.phase, "duel");
  assert.deepEqual(p1.deck.main, [id, id, id]);
});

test("autoDraftDeck fills with random cards of the pool", () => {
  const pool = cards.filter((c) => !(c.data.type & 64)).map((c) => c.id),
    fill = (random) => autoDraftDeck(null, pool, cards, 20, null, random).main;
  assert.deepEqual(
    fill(() => 0),
    pool.slice(0, 20),
  );
  assert.deepEqual(
    fill(() => 0.999999),
    pool.slice(-20).reverse(),
  );
});

// User, 2027-01-01: out of turn time loses the duel; the match only when the timer had to finish that player's deck too.
test("Quick Match turn timer: loses the duel, or the match after a deck that was not finished in time", async () => {
  const timeout = (reg, r, seat) =>
    reg.fetch(
      new Request("https://test/hub-report", {
        method: "POST",
        headers: { "X-Hub-Report": "1" },
        body: JSON.stringify({
          type: "timeout",
          seat,
          code: r.code,
          game: r.game,
          turns: 1,
        }),
      }),
    );
  const start = async () => {
    const reg = await registry(),
      call = caller(reg, 9),
      r = await room(reg, call, { quick: true });
    for (let i = 0; i < 2; i++)
      await call(i, "deck", {
        deck: deckOf(reg.data.players["p" + i].pool, 20),
      });
    await call(0, "ready");
    return { reg, call, r };
  };
  // Both in time: the match goes on.
  const a = await start();
  await a.call(1, "ready");
  await timeout(a.reg, a.r, 1);
  assert.equal(a.r.phase, "picking");
  assert.deepEqual(a.r.score, [1, 0]);
  // The game readied seat 1 at 0:00 (a ready after the deadline), or the Worker did: seat 1 is away.
  for (const late of ["client", "worker"]) {
    const b = await start();
    if (late === "client") {
      b.r.draftUntil = Date.now() - 1;
      await b.call(1, "ready");
    } else b.reg.expire(b.r.draftUntil + DECK_TIME_GRACE);
    assert.equal(b.r.phase, "duel");
    assert.deepEqual(b.r.lateDecks, [1]);
    const other = structuredClone(b.r);
    await timeout(b.reg, b.r, 1);
    assert.equal(b.r.phase, "complete", late);
    assert.equal(b.r.winner, 0);
    // The player who was in time only loses the duel.
    b.reg.data.rooms[other.code] = other;
    await timeout(b.reg, other, 0);
    assert.equal(other.phase, "picking");
    // A new deck-building phase forgets it.
    other.phase = "drafting";
    b.reg.deckClock(other);
    assert.equal(other.lateDecks, undefined);
  }
});

// User, 2027-01-01: five minutes without a deck change, and not ready, loses the match.
test("Quick Match AFK check: no deck change for 5 minutes loses the match; changes and Ready prevent it", async () => {
  const IDLE = 300000 + 10000,
    start = async (protocol = 13) => {
      const reg = await registry(),
        call = caller(reg, protocol);
      return { reg, call, r: await room(reg, call, { quick: true }) };
    };
  const a = await start(),
    begun = a.r.editedAt[1];
  assert(
    a.reg.alarms.some(
      (at) => at >= begun + IDLE - 5 && at < begun + IDLE + 5000,
    ),
  );
  a.r.editedAt[1] -= 100000;
  await a.call(0, "deck", { deck: deckOf(a.reg.data.players.p0.pool, 20) });
  await a.call(0, "ready");
  await a.call(1, "edit");
  assert(a.r.editedAt[1] >= begun, "a change starts the 5 minutes over");
  const last = a.r.editedAt[1];
  a.reg.expire(last + IDLE - 1);
  assert.equal(a.r.phase, "drafting");
  a.reg.expire(last + IDLE);
  assert.equal(a.r.phase, "complete");
  assert.equal(a.r.winner, 0, "the ready player wins however long it takes");
  assert.equal(a.r.reason, "AFK while building the deck");

  const both = await start();
  both.reg.expire(Math.max(...both.r.editedAt) + IDLE);
  assert.equal(both.r.phase, "complete");
  assert.equal(both.r.winner, null, "nobody wins when both are AFK");
  assert(both.reg.data.players.p0.pool.length, "their records stay");

  // Players on an older game never report changes, so they are not checked.
  const old = await start(9);
  assert.equal(old.r.idleTime, undefined);
  old.reg.expire(Date.now() + IDLE);
  assert.equal(old.r.phase, "drafting");
});

test("autoDraftDeck keeps legal cards, drops others, keeps the copy limit and the Fusion Deck apart", () => {
  const pool = [
      ...new Set(
        cards
          .filter((c) => !(c.data.type & 64))
          .slice(0, 30)
          .map((c) => c.id),
      ),
    ],
    fusion = cards.find((c) => c.data.type & 64);
  const deck = autoDraftDeck(
    {
      main: [pool[0], pool[0], pool[0], pool[0], 999999999, fusion.id],
      extra: [pool[1]],
    },
    [...pool, pool[0], pool[0], fusion.id],
    cards,
    20,
  );
  assert.equal(
    deck.main.filter((id) => id === pool[0]).length,
    3,
    "three copies at most",
  );
  assert(!deck.main.includes(999999999));
  assert(!deck.main.includes(fusion.id) && !deck.extra.includes(pool[1]));
  assert.equal(deck.main.length, 20);
});

// The match hub.
function hub(extra = {}) {
  const reports = [],
    ctx = new FakeContext(),
    env = {
      DRAFT: {
        idFromName: (n) => n,
        get: () => ({
          fetch: async (_, init) => {
            reports.push(JSON.parse(init.body));
            return { ok: true };
          },
        }),
      },
    },
    h = new MatchHub(ctx, env);
  const summary = {
    kind: "draft",
    code: "ROOM1",
    phase: "duel",
    game: 1,
    players: 2,
    actor: 0,
    ...extra,
  };
  const join = async (seat) => {
    const socket = await h.fetch(
      new Request("https://hub/", {
        headers: {
          "X-Seat": String(seat),
          "X-Hub-Summary": JSON.stringify(summary),
        },
      }),
    );
    const server = socket.webSocket.server,
      inbox = [];
    socket.webSocket.fake = {
      fromServer: (text) => inbox.push(JSON.parse(text)),
      closedByServer() {},
    };
    return {
      server,
      inbox,
      say: (data) => h.webSocketMessage(server, JSON.stringify(data)),
      last: (t) => inbox.findLast((m) => m.t === t),
    };
  };
  return { hub: h, reports, join };
}
const answer = (n, nextActor, turn) => ({
  t: "r",
  game: 1,
  n,
  response: { type: 1 },
  nextActor,
  turn,
  h: 7,
});

test("hub: the room sets the reconnect time; default rooms keep five minutes", async () => {
  const a = hub({ allowance: 900000 });
  await a.join(0);
  await a.join(1);
  assert.deepEqual(a.hub.meta.disconnectLeft, [900000, 900000]);
  const b = hub({ allowance: 1234 });
  await b.join(0);
  await b.join(1);
  assert.deepEqual(
    b.hub.meta.disconnectLeft,
    [DISCONNECT_ALLOWANCE, DISCONNECT_ALLOWANCE],
    "unknown values are ignored",
  );
});

test("hub: with timeoutDuel a Draft turn timer loses the duel (timeout), without it the match (forfeit)", async () => {
  const a = hub({ timeoutDuel: true });
  await a.join(0);
  await a.join(1);
  a.hub.meta.turnLeft[1] = -1;
  await a.hub.alarm();
  assert.deepEqual([a.reports[0].type, a.reports[0].seat], ["timeout", 1]);
  const b = hub();
  await b.join(0);
  await b.join(1);
  b.hub.meta.turnLeft[0] = -1;
  await b.hub.alarm();
  assert.equal(b.reports[0].type, "forfeit");
});

test("hub: past the turn limit no answer is taken and the turn clock stops; the LP vote ends the duel", async () => {
  const { hub: h, join, reports } = hub({ turnLimit: 2 }),
    a = await join(0),
    b = await join(1);
  await a.say(answer(0, 1, 2));
  await b.say(answer(1, 0, 3));
  assert.equal(h.meta.turn, 3, "the answer that starts turn 3 still counts");
  await a.say(answer(2, 1, 3));
  assert.equal(a.last("reject").count, 2, "no answer after it");
  assert.equal(h.overLimit(), true);
  const left = h.meta.turnLeft[0];
  h.meta.clockAt = Date.now() - 60000;
  h.settle();
  assert.equal(h.meta.turnLeft[0], left, "the clock is stopped");
  h.meta.turnLeft[0] = -1;
  await h.enforce();
  assert.equal(reports.length, 0, "nobody times out while the result is voted");
  await a.say({ t: "result", game: 1, n: 2, winner: 1 });
  await b.say({ t: "result", game: 1, n: 2, winner: 1 });
  assert.deepEqual([reports[0].type, reports[0].winner], ["game", 1]);
});

test("registry: a timeout in a timeoutDuel room loses one duel and the match goes on", async () => {
  const reg = await registry(),
    call = caller(reg),
    r = await room(reg, call, { timeoutDuel: true });
  for (let i = 0; i < 2; i++) {
    await call(i, "deck", { deck: deckOf(reg.data.players["p" + i].pool, 20) });
    await call(i, "ready");
  }
  const report = (v) =>
    reg.fetch(
      new Request("https://internal/hub-report", {
        method: "POST",
        headers: { "X-Hub-Report": "1" },
        body: JSON.stringify({ code: r.code, ...v }),
      }),
    );
  await report({ type: "timeout", seat: 1, game: 1, turns: 5 });
  assert.equal(r.phase, "picking");
  assert.deepEqual(r.score, [1, 0]);
  assert.equal(r.games.at(-1).reason, "Turn timer expired");
});

test("registry: a duel reported past the turn limit is recorded as ended by the turn limit", async () => {
  const reg = await registry(),
    call = caller(reg),
    r = await room(reg, call, { turnLimit: 20 });
  for (let i = 0; i < 2; i++) {
    await call(i, "deck", { deck: deckOf(reg.data.players["p" + i].pool, 20) });
    await call(i, "ready");
  }
  const report = (v) =>
    reg.fetch(
      new Request("https://internal/hub-report", {
        method: "POST",
        headers: { "X-Hub-Report": "1" },
        body: JSON.stringify({ code: r.code, ...v }),
      }),
    );
  await report({ type: "game", winner: 2, game: 1, turns: 21 });
  assert.equal(r.games.at(-1).reason, "Turn limit");
  assert.equal(r.games.at(-1).winner, 2);
  assert.deepEqual(r.score, [0, 0]);
  assert.equal(r.phase, "picking");
});
