// The totals of ranked play (user, 2027-01-01): what counts, the last 24 hours, and which ratings are believed.
import test from "node:test";
import assert from "node:assert/strict";
import { DraftRegistry } from "./collector.mjs";
import { adminRoute } from "./admin.mjs";
import {
  RANKED_KEY,
  countMatch,
  highestRating,
  rankedReport,
  rankedStats,
} from "./ranked-stats.mjs";

const MINUTE = 60 * 1000,
  HOUR = 60 * MINUTE;
const YUGI = { character: 0, elo: 1016 },
  KAIBA = { character: 1, elo: 984 };

async function registry(values = new Map()) {
  const storage = {
    list: async ({ prefix }) =>
      new Map([...values].filter(([key]) => key.startsWith(prefix))),
    get: async (key) => structuredClone(values.get(key)),
    put: async (key, value) => values.set(key, structuredClone(value)),
    delete: async (key) => values.delete(key),
    setAlarm: async () => {},
  };
  storage.transaction = (run) => run(storage);
  let ready;
  const draft = new DraftRegistry({
    storage,
    blockConcurrencyWhile: (run) => (ready = run()),
  });
  await ready;
  return draft;
}
const room = (more) => ({
  code: "ABCDE",
  quick: true,
  loop: true,
  phase: "duel",
  size: 2,
  game: 1,
  target: 2,
  score: [0, 0],
  players: ["p0", "p1"],
  games: [],
  ...more,
});
// Duels without the Draft Screen in between: only the counting is looked at.
async function table(more) {
  const draft = await registry();
  draft.data.players = {
    p0: { id: "secret-zero", name: "Anna", wins: 0, history: [], ...YUGI },
    p1: { id: "secret-one", name: "Ben", wins: 0, history: [], ...KAIBA },
  };
  draft.startPicking = (open) => (open.phase = "picking");
  return { draft, match: room(more) };
}
const nextDuel = (draft, match, winner) => {
  match.phase = "duel";
  draft.finishDuel(match, winner);
};

test("counts a match once, when it is decided, and never its single duels", async () => {
  const { draft, match } = await table();
  for (const winner of [0, 2, 1]) nextDuel(draft, match, winner);
  assert.equal(rankedReport(draft.ranked).last24h, 0);
  nextDuel(draft, match, 0);
  assert.equal(match.phase, "decided");
  // Duels played on after that change no rating, and leaving then decides nothing.
  nextDuel(draft, match, 1);
  draft.finish(match, 0, "Left the match");
  const report = rankedReport(draft.ranked);
  assert.equal(report.matches, 1);
  assert.equal(report.last24h, 1);
  assert.deepEqual(report.characters, {
    0: { won: 1, lost: 0 },
    1: { won: 0, lost: 1 },
  });
});

test("leaving loses the match once a duel was started", async () => {
  for (const [phase, game, matches] of [
    ["duel", 1, 1],
    ["picking", 1, 1],
    ["drafting", 0, 0],
  ]) {
    const { draft, match } = await table({ phase, game });
    draft.finish(match, 0, "Left the match");
    assert.equal(draft.ranked.matches, matches);
    if (matches)
      assert.deepEqual(draft.ranked.characters[1], { won: 1, lost: 0 });
  }
});

test("private rooms do not count", async () => {
  const { draft, match } = await table({ quick: undefined });
  nextDuel(draft, match, 0);
  nextDuel(draft, match, 0);
  assert.equal(rankedReport(draft.ranked).last24h, 0);
  assert.deepEqual(draft.ranked.characters, {});
});

test("the last 24 hours forget older matches", () => {
  const start = 1000 * HOUR,
    stats = rankedStats(null, start);
  countMatch(stats, [YUGI, KAIBA], 0, start);
  countMatch(stats, [YUGI, KAIBA], 0, start + 12 * HOUR);
  assert.equal(rankedReport(stats, start + 23 * HOUR).last24h, 2);
  assert.equal(rankedReport(stats, start + 24 * HOUR).last24h, 1);
  countMatch(stats, [YUGI, KAIBA], 1, start + 40 * HOUR);
  assert.equal(Object.keys(stats.blocks).length, 1);
  assert.equal(stats.matches, 3);
});

test("a rating far above every other one is not believed", () => {
  const stats = rankedStats();
  assert.equal(rankedReport(stats).rating.highest, null);
  for (const elo of [1000, 1180, 1400, 1650, 1900, 2000, 4000, 3990])
    countMatch(stats, [{ character: 0, elo }, KAIBA], 0);
  const { highest, ignored } = rankedReport(stats).rating;
  assert.deepEqual([highest, ignored], [2000, [3990, 4000]]);
  assert.deepEqual(highestRating({ 1: 1290 }).highest, 1290);
  assert.deepEqual(highestRating({ 1: 1301 }).highest, null);
});

test("the average covers the last 1,000 matches without cheated ratings", () => {
  const stats = rankedStats();
  assert.equal(rankedReport(stats).rating.average, null);
  const pair = (one, other) => [
    { character: 0, elo: one },
    { character: 1, elo: other },
  ];
  countMatch(stats, pair(1300, 1300), 0);
  for (let i = 0; i < 999; i++) countMatch(stats, pair(1000, 1100), 0);
  assert.equal(rankedReport(stats).rating.average, 1050);
  countMatch(stats, pair(1000, 1100), 1); // the 1300s are now the 1,001st newest match
  assert.equal(stats.recent.length, 1000);
  assert.deepEqual(stats.recent[0], [1000, 1100]);
  for (let i = 0; i < 500; i++) countMatch(stats, pair(4000, 1100), 0);
  const { average, matches } = rankedReport(stats).rating;
  assert.equal(average, Math.round((500 * 1000 + 1000 * 1100) / 1500));
  assert.equal(matches, 1000);
  assert.ok(JSON.stringify(stats).length < 20000); // one small row
});

test("saved without anything about the players", async () => {
  const values = new Map(),
    draft = await registry(values);
  await draft.persist();
  assert.equal(values.has(RANKED_KEY), false); // nothing played, nothing written
  draft.data.players = (await table()).draft.data.players;
  draft.startPicking = (open) => (open.phase = "picking");
  nextDuel(draft, room({ target: 1 }), 0);
  await draft.persist();
  const saved = JSON.stringify(values.get(RANKED_KEY));
  assert.doesNotMatch(saved, /secret|Anna|Ben|ABCDE|p0|p1/);
  assert.equal((await registry(values)).ranked.matches, 1);
});

test("players read the totals without the ignored ratings", async () => {
  const { draft, match } = await table({ target: 1 });
  draft.data.players.p1.elo = 4000;
  nextDuel(draft, match, 0);
  const answer = await draft.fetch(
    new Request("https://rooms/v2/draft/ranked", {
      method: "POST",
      body: "{}",
    }),
  );
  assert.equal(answer.status, 200);
  const stats = await answer.json();
  assert.equal(stats.matches, 1);
  assert.equal(stats.last24h, 1);
  assert.deepEqual(stats.rating, { highest: 1016, average: 1016 });
  assert.doesNotMatch(JSON.stringify(stats), /4000|secret|Anna/);
});

test("only the maintainer's token reads the full report", async () => {
  const draft = await registry(),
    ADMIN_TOKEN = "t".repeat(40),
    env = {
      ADMIN_TOKEN,
      DRAFT: { idFromName: (name) => name, get: () => draft },
    };
  const ask = (token) =>
    adminRoute(
      new Request("https://rooms/v3/admin", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ranked: true }),
      }),
      env,
    );
  assert.equal((await ask("wrong")).status, 401);
  const answer = await ask(ADMIN_TOKEN);
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).last24h, 0);
});
