// Copies the players' replays from the replay Worker (multiplayer/replays/worker.mjs) to a folder on this PC, then lets
// the Worker delete every copied one, however new (user, 2026-12-31), so the paid storage stays small.
// Flagged replays are copied too, but stay on the Worker.
//
//   node tools/replay_archive.mjs copy <folder>            copies what is new since the last copy (resumes if stopped)
//   node tools/replay_archive.mjs upload <folder>          uploads the copies to the private GitHub repository ARCHIVE_REPO
//   node tools/replay_archive.mjs trim <folder>            removes uploaded copies from this PC (their lists stay)
//   node tools/replay_archive.mjs delete <folder>          only counts the replays a deletion would remove
//   node tools/replay_archive.mjs delete <folder> --yes    deletes them from the Worker; the copies stay
//   node tools/replay_archive.mjs clean <folder>           copy, upload and delete in one go; a failed step ends it before
//                                                          the deletion. The Windows task "YGO Replay Clean-up" runs it
//                                                          weekly (user, 2026-12-31); results go to <folder>/clean.log
//
// The maintainer's token is read from multiplayer/replays/.admin-token (not in git).
// <folder>/<bucket>/<number>.zst holds the unpacked texts of about 1,000 replays, compressed together: replays share most of
// their duel script, so this takes about a tenth of the space they take one by one. <number>.json lists them in order
// ({sha256, replays:[{id, received, flagged, bytes}]}, bytes = the text's length); readArchived gives them back.
// uploaded in a list names the GitHub release that holds the file, inside its replays-<first digit of the bucket>.tar.
// state.json says how far the bucket's copy and deletion got.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  appendFile,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  constants as zlib,
  gunzipSync,
  zstdCompress,
  zstdDecompress,
} from "node:zlib";
import {
  EXPORT_BUCKETS,
  MAX_DELETE_IDS,
} from "../multiplayer/replays/worker.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PARALLEL_BUCKETS = 4;
const ATTEMPTS = 4;
const RETRY_WAIT_MS = 2000;
// A copy starts this long before the previous one began, in case this PC's clock and the Worker's differ. Replays copied
// twice do no harm.
const CLOCK_MARGIN_MS = 600000;
const FRAME_LENGTH_BYTES = 4;
// The window (2^27 bytes) covers a whole file, so every replay can refer to all the ones before it.
const COMPRESSION = {
  params: {
    [zlib.ZSTD_c_compressionLevel]: 9,
    [zlib.ZSTD_c_windowLog]: 27,
    [zlib.ZSTD_c_enableLongDistanceMatching]: 1,
  },
};
const compress = promisify(zstdCompress);
const decompress = promisify(zstdDecompress);
const run = promisify(execFile);
// Private: replays carry the players' names.
const ARCHIVE_REPO = "Thronior/ygo-rogue-replay-archive";
const HEX_DIGITS = [..."0123456789abcdef"];

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJSON = async (file, fallback) => {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
};
// Writes a file so that a stop half-way never leaves a broken one under its real name.
async function writeWhole(file, data) {
  await writeFile(`${file}.part`, data);
  await rename(`${file}.part`, file);
}

// The export frames in a downloaded page: {header, body} each (layout in worker.mjs). Throws when the last one is missing.
export function readFrames(page) {
  const frames = [];
  for (let at = 0; at < page.length;) {
    const start = at + FRAME_LENGTH_BYTES,
      end = start + page.readUInt32BE(at),
      header = JSON.parse(page.toString("utf8", start, end));
    at = end + (header.bytes || 0);
    if (at > page.length) throw Error("The page is cut off.");
    frames.push({ header, body: page.subarray(end, at) });
  }
  if (!frames.at(-1)?.header.end) throw Error("The page is cut off.");
  return frames;
}
// Replays flagged before the Worker marked them carry the player's report only inside the file.
const isFlagged = (header, text) =>
  !!header.flagged || !!JSON.parse(text.toString("utf8")).behaviourReport;
// Checks a page (a replay's id is the hash of its bytes) and returns its list of replays, their unpacked
// texts joined together, and the next page's cursor.
export function indexPage(page) {
  const frames = readFrames(page),
    { count, cursor } = frames.pop().header;
  if (count !== frames.length) throw Error("The page misses replays.");
  // Just after a deploy an old Worker version may still answer; it ignores the bucket and sends no cursor, which must not
  // pass for "the bucket is done" (that is null).
  if (cursor === undefined) throw Error("The Worker is not up to date yet.");
  const texts = [];
  const replays = frames.map(({ header, body }) => {
    const { id, received } = header;
    if (sha256(body) !== id) throw Error(`Replay ${id} is damaged.`);
    const text = gunzipSync(body);
    texts.push(text);
    const flagged = isFlagged(header, text);
    return { id, received, flagged, bytes: text.length };
  });
  return { cursor, replays, texts: Buffer.concat(texts) };
}

// The Worker's maintainer routes. fetchImpl can be replaced for tests.
export function replayServer({ url, token, fetchImpl = fetch }) {
  // Repeats a request that failed on the way or on the server; a refusal (4xx) is final.
  async function ask(route, options, read) {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetchImpl(url + route, {
          ...options,
          headers: { Authorization: "Bearer " + token },
        });
        if (response.ok) return await read(response);
        const refused = response.status < 500;
        throw Object.assign(
          Error(`${response.status} ${await response.text()}`),
          { refused },
        );
      } catch (error) {
        if (error.refused || attempt === ATTEMPTS) throw error;
        await new Promise((done) => setTimeout(done, RETRY_WAIT_MS * attempt));
      }
    }
  }
  return {
    page: (bucket, after, cursor) =>
      ask(
        `/v1/replays/export?bucket=${bucket}&after=${after}&cursor=${cursor || ""}`,
        {},
        async (response) =>
          indexPage(Buffer.from(await response.arrayBuffer())),
      ),
    remove: (bucket, ids) =>
      ask(
        `/v1/replays/delete?bucket=${bucket}`,
        { method: "POST", body: JSON.stringify({ ids }) },
        (response) => response.json(),
      ),
  };
}

const stateFile = (folder) => path.join(folder, "state.json");
// after: copied up to this time. files: pages written. run: the copy being made ({started, cursor}), or null.
// deletedBefore: every copied, unflagged replay received before this was deleted from the Worker.
const readState = (folder) =>
  readJSON(stateFile(folder), {
    after: 0,
    files: 0,
    run: null,
    deletedBefore: 0,
  });
const writeState = (folder, state) =>
  writeWhole(stateFile(folder), JSON.stringify(state));

// Copies one bucket's new replays; returns how many were copied.
export async function copyBucket(server, root, bucket, now = Date.now) {
  const folder = path.join(root, bucket);
  await mkdir(folder, { recursive: true });
  const state = await readState(folder);
  state.run ??= { started: now(), cursor: null };
  let copied = 0;
  do {
    const { cursor, replays, texts } = await server.page(
      bucket,
      state.after,
      state.run.cursor,
    );
    if (replays.length) {
      const file = path.join(folder, String(++state.files).padStart(5, "0"));
      await writeWhole(`${file}.zst`, await compress(texts, COMPRESSION));
      // Only what can be read back from the disk counts as copied.
      const packed = await readFile(`${file}.zst`),
        hash = sha256(packed);
      if (!texts.equals(await decompress(packed)))
        throw Error(`${file} was not written whole.`);
      await writeWhole(
        `${file}.json`,
        JSON.stringify({ sha256: hash, replays }),
      );
      copied += replays.length;
    }
    state.run.cursor = cursor;
    await writeState(folder, state);
  } while (state.run.cursor);
  state.after = Math.max(0, state.run.started - CLOCK_MARGIN_MS);
  state.run = null;
  await writeState(folder, state);
  return copied;
}

// The replays of one archive file (its path without the extension): [{id, received, flagged, text}].
export async function readArchived(file) {
  const { replays } = await readJSON(`${file}.json`),
    texts = await decompress(await readFile(`${file}.zst`));
  let at = 0;
  return replays.map(({ bytes, ...replay }) => {
    const text = texts.toString("utf8", at, at + bytes);
    at += bytes;
    return { ...replay, text };
  });
}

const listNames = async (folder) =>
  (await readdir(folder)).filter((name) => /^\d+\.json$/.test(name));
// Every list in the archive as {name: "<bucket>/<number>", list}.
async function* archiveLists(root) {
  for (const bucket of await readdir(root)) {
    if (!/^[a-f0-9]{2}$/.test(bucket)) continue;
    for (const name of await listNames(path.join(root, bucket)))
      yield {
        name: `${bucket}/${name.replace(".json", "")}`,
        list: await readJSON(path.join(root, bucket, name)),
      };
  }
}
async function fileSha256(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

// Uploads the files not uploaded yet as one release of ARCHIVE_REPO, a tar per first hex digit of the bucket, and marks a
// file as uploaded once GitHub reports the tar's own SHA-256. gh(...args) runs the GitHub CLI. Returns the files uploaded.
export async function uploadArchive(root, gh, now = Date.now) {
  const repo = ["--repo", ARCHIVE_REPO],
    visibility = await gh("api", `repos/${ARCHIVE_REPO}`, "--jq", ".private");
  if (visibility.trim() !== "true")
    throw Error(`${ARCHIVE_REPO} is not private: nothing was uploaded.`);
  const groups = new Map(HEX_DIGITS.map((digit) => [digit, []]));
  for await (const entry of archiveLists(root))
    if (!entry.list.uploaded) groups.get(entry.name[0]).push(entry);
  const waiting = [...groups].filter(([, entries]) => entries.length);
  if (!waiting.length) return 0;
  const tag = `copy-${new Date(now()).toISOString().slice(0, 19).replaceAll(":", "")}`,
    folder = path.join(root, "upload");
  await mkdir(folder, { recursive: true });
  await gh("release", "create", tag, ...repo, "--title", tag, "--notes", "");
  let uploaded = 0;
  for (const [digit, entries] of waiting) {
    const tarName = `replays-${digit}.tar`,
      tar = path.join(folder, tarName),
      names = entries.flatMap(({ name }) => [`${name}.json`, `${name}.zst`]);
    await writeFile(path.join(folder, "names.txt"), names.join("\n"));
    await run("tar", ["-cf", `upload/${tarName}`, "-T", "upload/names.txt"], {
      cwd: root,
    });
    await gh("release", "upload", tag, tar, ...repo, "--clobber");
    const digest = await gh(
      "api",
      `repos/${ARCHIVE_REPO}/releases/tags/${tag}`,
      "--jq",
      `.assets[] | select(.name == "${tarName}") | .digest`,
    );
    if (digest.trim() !== `sha256:${await fileSha256(tar)}`)
      throw Error(`${tarName} did not arrive whole. Run upload again.`);
    for (const { name, list } of entries)
      await writeWhole(
        path.join(root, `${name}.json`),
        JSON.stringify({ ...list, uploaded: tag }),
      );
    await rm(tar);
    uploaded += entries.length;
    console.log(`${tarName}: ${entries.length} files uploaded and checked`);
  }
  await rm(folder, { recursive: true });
  return uploaded;
}

// Removes the uploaded files from this PC; their lists stay, because deleteBucket needs them. Returns how many went.
export async function trimArchive(root) {
  let removed = 0;
  for await (const { name, list } of archiveLists(root)) {
    if (!list.uploaded) continue;
    await rm(path.join(root, `${name}.zst`), { force: true });
    removed++;
  }
  return removed;
}

// Deletes one bucket's copied replays from the Worker (confirmed), or only counts them. Each copy is
// checked against its list first, so a damaged file deletes nothing.
export async function deleteBucket(
  server,
  root,
  bucket,
  { confirmed = false } = {},
) {
  const folder = path.join(root, bucket),
    state = await readState(folder),
    lists = await listNames(folder),
    ids = new Set();
  for (const name of lists) {
    const list = await readJSON(path.join(folder, name)),
      waiting = list.replays.filter(
        ({ received, flagged }) => !flagged && received >= state.deletedBefore,
      );
    if (!waiting.length) continue;
    // An uploaded file was checked on GitHub, and may be gone from this PC (trimArchive).
    const file = path.join(folder, name.replace(".json", ".zst"));
    if (!list.uploaded && sha256(await readFile(file)) !== list.sha256)
      throw Error(`${file} is damaged; nothing was deleted from its bucket.`);
    for (const { id } of waiting) ids.add(id);
  }
  if (!confirmed) return ids.size;
  let deleted = 0;
  const all = [...ids];
  for (let at = 0; at < all.length; at += MAX_DELETE_IDS)
    deleted += (await server.remove(bucket, all.slice(at, at + MAX_DELETE_IDS)))
      .deleted;
  // Replays not copied yet were received after state.after, so they are never skipped by this mark.
  state.deletedBefore = state.after;
  await writeState(folder, state);
  return deleted;
}

// Runs work(bucket) for all buckets, a few at a time, and returns the sum. One bucket's failure does not stop the others,
// but throws at the end.
async function everyBucket(work) {
  let next = 0,
    total = 0,
    failed = 0;
  const runner = async () => {
    while (next < EXPORT_BUCKETS) {
      const bucket = (next++).toString(16).padStart(2, "0");
      try {
        // Two steps: "total += await" would lose what the other runners added meanwhile.
        const done = await work(bucket);
        total += done;
      } catch (error) {
        failed++;
        console.error(`Bucket ${bucket}: ${error.message}`);
      }
      if (next % 16 === 0) console.log(`${next}/${EXPORT_BUCKETS}: ${total}`);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_BUCKETS }, runner));
  if (failed)
    throw Error(`${failed} buckets failed. Run the same command again.`);
  return total;
}

// Copies and uploads what is new, then deletes the copied replays from the Worker. Any failure throws before the deletion
// starts. forBuckets can be replaced for tests. Returns {copied, uploaded, deleted}.
export async function cleanArchive(server, root, gh, forBuckets = everyBucket) {
  const copied = await forBuckets((b) => copyBucket(server, root, b)),
    uploaded = await uploadArchive(root, gh),
    deleted = await forBuckets((b) =>
      deleteBucket(server, root, b, { confirmed: true }),
    );
  return { copied, uploaded, deleted };
}
// Runs work() and adds its result or its error to <folder>/clean.log: nobody watches the weekly task.
async function logged(folder, work) {
  const log = (text) =>
    appendFile(
      path.join(folder, "clean.log"),
      `${new Date().toISOString()} ${text}\n`,
    );
  try {
    await log(`done ${JSON.stringify(await work())}`);
  } catch (error) {
    await log(`FAILED ${error.message}`);
    throw error;
  }
}

async function main([action, folder, flag]) {
  if (
    !["copy", "upload", "trim", "delete", "clean"].includes(action) ||
    !folder
  )
    throw Error(
      "Use: replay_archive.mjs copy|upload|trim|delete|clean <folder> [--yes]",
    );
  const gh = async (...args) => (await run("gh", args)).stdout;
  if (action === "upload") {
    console.log(`Uploaded ${await uploadArchive(folder, gh)} files.`);
    return;
  }
  if (action === "trim") {
    console.log(`Removed ${await trimArchive(folder)} uploaded files.`);
    return;
  }
  const config = await readJSON(
      path.join(ROOT, "android/web/public/multiplayer-config.json"),
    ),
    token = await readFile(
      path.join(ROOT, "multiplayer/replays/.admin-token"),
      "utf8",
    ),
    server = replayServer({ url: config.replaysUrl, token: token.trim() });
  if (action === "copy") {
    const copied = await everyBucket((b) => copyBucket(server, folder, b));
    console.log(`Copied ${copied} replays to ${folder}`);
    return;
  }
  if (action === "clean") {
    await logged(folder, () => cleanArchive(server, folder, gh));
    return;
  }
  const confirmed = flag === "--yes",
    count = await everyBucket((b) =>
      deleteBucket(server, folder, b, { confirmed }),
    );
  console.log(
    confirmed
      ? `Deleted ${count} copied replays from the Worker.`
      : `${count} copied replays can go. Add --yes to delete them from the Worker.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
