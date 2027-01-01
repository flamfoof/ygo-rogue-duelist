// Players see each other's Draft rating (user, 2026-12-30), checked by the Worker; older clients count as 1000.
import test from "node:test";
import assert from "node:assert/strict";
import { DraftRegistry } from "./collector.mjs";

async function registry() {
  const values = new Map(),
    storage = {
      list: async () => values,
      put: async (key, value) => values.set(key, value),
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

test("a room shows both ratings, bounded", async () => {
  const draft = await registry();
  const call = async (id, op, body) => {
    const credentials = { id, token: "token-" + id + "-".repeat(40) };
    const answer = await draft.fetch(
      new Request("https://test/v2/draft/" + op, {
        method: "POST",
        body: JSON.stringify({ ...credentials, net: 3, draft: 2, ...body }),
      }),
    );
    const result = await answer.json();
    assert.equal(answer.status, 200, result.error);
    return result;
  };
  const join = async (id, elo) =>
    call(id, "register", {
      duelist: { id, name: "Yugi", character: 0, pool: [], ...elo },
    });
  await join("p0", { elo: 99999 });
  await join("p1", {});
  const { room } = await call("p0", "host", { quick: true });
  assert.equal(room.quick, true);
  const joined = await call("p1", "join", { code: room.code });
  assert.deepEqual(
    joined.room.players.map((player) => player.elo),
    [4000, 1000],
  );
  await join("p2", {});
  assert.equal((await call("p2", "host", {})).room.quick, undefined);
});
