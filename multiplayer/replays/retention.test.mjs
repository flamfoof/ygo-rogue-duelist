// Replays are deleted only once tools/replay_archive.mjs has copied them (user, 2026-12-31: of any age): the Worker's paged export
// and delete route, and the tool run against them.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  cleanArchive,
  copyBucket,
  deleteBucket,
  indexPage,
  readArchived,
  replayServer,
  trimArchive,
  uploadArchive,
} from "../../tools/replay_archive.mjs";
import worker, { ReplayBucket, frame } from "./worker.mjs";

const DAY = 86400000,
  TOKEN = "test-token",
  BUCKET = "ab";

// Durable Object storage stand-in with the real limit of 128 keys per call.
function storage(rows) {
  return {
    async get(keys) {
      if (!Array.isArray(keys)) return rows.get(keys);
      assert(keys.length <= 128);
      return new Map(
        keys.filter((k) => rows.has(k)).map((k) => [k, rows.get(k)]),
      );
    },
    async delete(keys) {
      assert(keys.length <= 128);
      for (const key of keys) rows.delete(key);
    },
    async list({ limit, startAfter = "" }) {
      const keys = [...rows.keys()].sort().filter((k) => k > startAfter);
      return new Map(keys.slice(0, limit).map((k) => [k, rows.get(k)]));
    },
  };
}
// Replays whose hash falls in BUCKET, received `days` ago each.
const received = (days) => Date.now() - days * DAY;
let serial = 0;
function addReplay(rows, days, { report, flagged } = {}) {
  for (;;) {
    const bytes = gzipSync(
        JSON.stringify({ n: serial++, behaviourReport: report }),
      ),
      id = createHash("sha256").update(bytes).digest("hex");
    if (!id.startsWith(BUCKET)) continue;
    rows.set(id, {
      bytes: new Uint8Array(bytes).buffer,
      received: received(days),
      meta: { build: "test", steps: 1, ended: true, flagged },
    });
    return id;
  }
}
function setUp() {
  const rows = new Map(),
    bucket = new ReplayBucket({ storage: storage(rows) }),
    env = {
      REPLAY_ADMIN_TOKEN: TOKEN,
      REPLAYS: { idFromName: (name) => name, get: () => bucket },
    },
    call = (url, options) => worker.fetch(new Request(url, options), env, {}),
    server = replayServer({
      url: "https://replays.test",
      token: TOKEN,
      fetchImpl: call,
    });
  return { rows, call, server };
}
async function withFolder(run) {
  const folder = await mkdtemp(path.join(os.tmpdir(), "replay-archive-"));
  try {
    await run(folder);
  } finally {
    await rm(folder, { recursive: true });
  }
}

test("copies every replay in pages, then deletes all but the flagged ones", () =>
  withFolder(async (folder) => {
    const { rows, server } = setUp(),
      flagged = addReplay(rows, 90, { flagged: true, report: { at: 1 } }),
      flaggedBeforeTheMark = addReplay(rows, 90, { report: { at: 1 } });
    for (let i = 0; i < 1100; i++) addReplay(rows, i % 40);
    assert.equal(await copyBucket(server, folder, BUCKET), 1102);
    const state = JSON.parse(
      await readFile(path.join(folder, BUCKET, "state.json"), "utf8"),
    );
    assert.equal(state.files, 2, "more than one page");
    const [first] = await readArchived(path.join(folder, BUCKET, "00001"));
    assert.equal(
      first.text,
      gunzipSync(Buffer.from(rows.get(first.id).bytes)).toString("utf8"),
    );
    assert.equal(await deleteBucket(server, folder, BUCKET), 1100);
    assert.equal(rows.size, 1102, "without --yes nothing is deleted");
    const confirmed = { confirmed: true };
    assert.equal(await deleteBucket(server, folder, BUCKET, confirmed), 1100);
    assert.deepEqual(
      [...rows.keys()].sort(),
      [flagged, flaggedBeforeTheMark].sort(),
    );
    assert.equal(await deleteBucket(server, folder, BUCKET, confirmed), 0);
  }));

test("a replay that arrives after the copy is never deleted, and the next copy brings only new ones", () =>
  withFolder(async (folder) => {
    const { rows, server } = setUp();
    addReplay(rows, 40);
    await copyBucket(server, folder, BUCKET);
    const late = addReplay(rows, 0);
    await deleteBucket(server, folder, BUCKET, { confirmed: true });
    assert.deepEqual([...rows.keys()], [late]);
    assert.equal(await copyBucket(server, folder, BUCKET), 1);
    assert.equal(await deleteBucket(server, folder, BUCKET), 1);
  }));

test("a damaged copy deletes nothing", () =>
  withFolder(async (folder) => {
    const { rows, server } = setUp();
    addReplay(rows, 40);
    await copyBucket(server, folder, BUCKET);
    await writeFile(path.join(folder, BUCKET, "00001.zst"), "broken");
    await assert.rejects(
      deleteBucket(server, folder, BUCKET, { confirmed: true }),
      /damaged/,
    );
    assert.equal(rows.size, 1);
  }));

test("an answer without a cursor never ends a copy", () => {
  const last = (header) => indexPage(Buffer.from(frame(header)));
  assert.equal(last({ end: true, count: 0, cursor: null }).cursor, null);
  assert.throws(() => last({ end: true, count: 0, failed: [] }), /up to date/);
});

// The GitHub CLI's answers: a repository, and releases that keep a hash of each uploaded file.
function fakeGitHub({ isPrivate = true, damaged = false } = {}) {
  let digest = "";
  return async (command, action, ...rest) => {
    if (command === "release" && action === "upload")
      digest = createHash("sha256")
        .update(damaged ? "broken" : await readFile(rest[1]))
        .digest("hex");
    if (command !== "api") return "";
    return action.includes("/releases/")
      ? `sha256:${digest}\n`
      : `${isPrivate}\n`;
  };
}
test("copies go to a private GitHub repository, are checked, and may then leave this PC", () =>
  withFolder(async (folder) => {
    const { rows, server } = setUp(),
      packed = path.join(folder, BUCKET, "00001.zst");
    addReplay(rows, 40);
    await copyBucket(server, folder, BUCKET);
    await assert.rejects(
      uploadArchive(folder, fakeGitHub({ isPrivate: false })),
      /not private/,
    );
    await assert.rejects(
      uploadArchive(folder, fakeGitHub({ damaged: true })),
      /did not arrive whole/,
    );
    assert.equal(
      await trimArchive(folder),
      0,
      "a failed upload keeps the copy",
    );
    assert.equal(await uploadArchive(folder, fakeGitHub()), 1);
    assert.equal(await uploadArchive(folder, fakeGitHub()), 0);
    assert.equal(await trimArchive(folder), 1);
    await assert.rejects(readFile(packed), { code: "ENOENT" });
    const confirmed = { confirmed: true };
    assert.equal(await deleteBucket(server, folder, BUCKET, confirmed), 1);
  }));

test("the weekly clean-up copies, uploads and deletes; a failed copy or upload deletes nothing", () =>
  withFolder(async (folder) => {
    const { rows, server } = setUp(),
      oneBucket = (work) => work(BUCKET),
      clean = (gh, using = server) =>
        cleanArchive(using, folder, gh, oneBucket),
      broken = { ...server, page: () => Promise.reject(Error("offline")) };
    addReplay(rows, 0);
    const flagged = addReplay(rows, 0, { flagged: true });
    await assert.rejects(clean(fakeGitHub(), broken), /offline/);
    await assert.rejects(clean(fakeGitHub({ damaged: true })), /arrive whole/);
    await assert.rejects(clean(fakeGitHub({ isPrivate: false })), /private/);
    assert.equal(rows.size, 2);
    const result = await clean(fakeGitHub());
    assert.equal(result.deleted, 1);
    assert.deepEqual([...rows.keys()], [flagged]);
    addReplay(rows, 0);
    assert.equal((await clean(fakeGitHub())).deleted, 1);
    assert.deepEqual([...rows.keys()], [flagged]);
  }));

test("the delete route needs the maintainer's token and ids of its bucket, and keeps flagged replays", async () => {
  const { rows, call } = setUp(),
    flagged = addReplay(rows, 1, { flagged: true }),
    route = "https://replays.test/v1/replays/delete?bucket=",
    ask = (bucket, ids, token = TOKEN) =>
      call(route + bucket, {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        body: JSON.stringify({ ids }),
      });
  assert.equal((await ask(BUCKET, [flagged], "wrong")).ok, false);
  assert.equal((await ask("cd", [flagged])).status, 400);
  assert.equal((await ask(BUCKET, ["flags"])).status, 400);
  assert.deepEqual(await (await ask(BUCKET, [flagged])).json(), {
    deleted: 0,
    kept: 1,
  });
  assert.equal(rows.size, 1);
});
