// Cloud save backups: the BackupRegistry Durable Object behind POST /backup/<op> (backupRoute picks the object, see SHARDS).
// The game (android/web/device-backup.js) uploads the player's save files; maintainers use list/export (tools) to recover them.
// Operations, all POST with a JSON body (max 16 MiB, 413 above it; 40 requests per address per minute, then 429):
//   save    {id, auth, blob}  encrypted cloud save, current format. id and auth are 64 hex characters derived on the device from the
//                             player's cloud save code; blob is the encrypted file (ygo1g/ygo1n.<iv>.<ciphertext>). Answers {updatedAt, saveEveryMs?}; 429 if the
//                             same id saved less than 20 s ago; 409 if the id belongs to someone else's auth.
//   load    {id, auth}        answers {savedAt, blob}; 404 (same answer for a missing save and a wrong code).
//   delete  {id, auth}        removes the save.
//   put     {code, token, backup}  legacy unencrypted backup (codes SB-<24 hex>), kept for old clients; 426 when LEGACY_BACKUPS is "block".
//   forget  {code, token}     lets a device delete its old unencrypted backup after moving to encrypted saves.
//   list    {cursor?}         maintainer only: Authorization Bearer BACKUP_ADMIN_TOKEN, else 401. Summaries of up to 100 backups per page.
//   export  {code, revision?} maintainer only, same token: the full legacy backup.
// Storage keys (live data, names must stay): 'enc:<id>' meta of an encrypted save; 'one:<id>' or 'blob:<id>:<rev>:<n>' its text; 'sweep:after'
// retention cursor; legacy 'meta:<code>' and 'data:<code>:<revision>:<n>'. Saves not updated for a year are deleted by a daily alarm.
const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "no-store",
};
const reply = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers });
const badRequest = (error) =>
  reply(
    {
      error:
        error instanceof SyntaxError ? "Invalid backup JSON" : error.message,
    },
    400,
  );
// CODE = legacy recovery code; TOKEN = legacy write token (sha-256 hex); HEX64 = id / auth of encrypted saves.
const CODE = /^SB-[A-F0-9]{24}$/,
  TOKEN = /^[a-f0-9]{64}$/,
  HEX64 = /^[a-f0-9]{64}$/;
// An encrypted save: format and compression flag, then the base64 IV and ciphertext.
const BLOB = /^ygo1[gn]\.[A-Za-z0-9+/]+=*\.[A-Za-z0-9+/]+=*$/,
  DAY = 86400000,
  RETENTION = 365 * DAY;
// Encrypted saves live in SHARDS objects, picked by the save's id (2026-12-28): one object held every player's save and
// answered about 25 requests a second, so on a busy evening every save took 30 seconds and the game gave up. A save from
// before stays in OLD_OBJECT until its next upload writes it to its shard; a shard without a save asks OLD_OBJECT for it.
// Neither the names nor SHARDS may change: they are where the live saves are.
export const OLD_OBJECT = "backups-v1";
const SHARDS = 16;
const MAX_BODY_BYTES = 16 * 1024 * 1024;
// Requests between the objects; the Worker only passes on /backup/*, so no client can send one.
const OLD_SAVE_PATH = "/internal/old-save";
const SHARD_HEADER = "X-Backup-Shard";
const SHARDED_OPS = ["save", "load", "delete"];
// Hex SHA-256 of a string; the server stores only a hash of a save's write password (auth), never the password.
// Requests per address per RATE_WINDOW ms; addresses tracked at most (more answer 429).
const RATE_LIMIT = 40;
const RATE_WINDOW = 60000;
// Shortest gap between two saves of one backup or encrypted save (ms).
const SAVE_SPACING = 20000;
// Most files in a legacy backup, and legacy backups per maintainer list page.
const MAX_BACKUP_FILES = 100;
const LIST_PAGE = 100;
// Characters per stored part of a legacy backup.
const LEGACY_PART_CHARS = 24000;
// Legacy history keeps one snapshot per day for this many days (besides the original and the latest ones).
const HISTORY_DAYS = 30;
// The retention sweep lists SWEEP_PAGE meta rows at a time and checks at most SWEEP_MAX per alarm.
const SWEEP_PAGE = 100;
const SWEEP_MAX = 1000;
const sha256 = async (text) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
  ]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
// The request body as text, or null when it is over MAX_BODY_BYTES.
async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error("Missing body");
  const decoder = new TextDecoder();
  let raw = "",
    bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) return raw + decoder.decode();
    bytes += value.length;
    if (bytes > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    raw += decoder.decode(value, { stream: true });
  }
}
// The Worker's side of /backup/*: passes the request to the object that holds the save. The body is read here first, so a
// slow phone does not keep the object busy.
export async function backupRoute(request, env) {
  const op = new URL(request.url).pathname.split("/").at(-1),
    headers = new Headers(request.headers);
  headers.delete(SHARD_HEADER);
  let name = OLD_OBJECT,
    raw;
  try {
    raw = await readBody(request);
    if (raw === null) return reply({ error: "Backup too large" }, 413);
    if (SHARDED_OPS.includes(op)) {
      const { id } = JSON.parse(raw);
      if (!HEX64.test(id)) throw Error("Invalid cloud save code");
      const shard = parseInt(id.slice(0, 8), 16) % SHARDS;
      name = `backups-v2:${shard}`;
      headers.set(SHARD_HEADER, String(shard));
    }
  } catch (error) {
    return badRequest(error);
  }
  return env.BACKUP.get(env.BACKUP.idFromName(name)).fetch(
    new Request(request.url, { method: "POST", headers, body: raw }),
  );
}
// The only extra entries (besides the save files) a legacy backup upload may carry; anything else is rejected.
export const EXTRA_KEYS = ["ygo-global-stats-v1", "cpu-deck-suggestions-v1"];
// Checks a legacy backup upload (schema 1: up to 100 JSON files incl. profile.json, plus whitelisted extras) and returns a trimmed copy; throws on bad input.
export function validateBackup(data) {
  if (
    !data ||
    data.schema !== 1 ||
    !data.files ||
    Array.isArray(data.files) ||
    typeof data.files !== "object"
  )
    throw Error("Invalid backup");
  const names = Object.keys(data.files);
  if (
    !names.length ||
    names.length > MAX_BACKUP_FILES ||
    !names.includes("profile.json")
  )
    throw Error("Missing progress");
  for (const [name, text] of Object.entries(data.files)) {
    if (!/^[\w-]+\.(json|bak)$/.test(name) || typeof text !== "string")
      throw Error("Invalid save file");
    const value = JSON.parse(text);
    if (!value || typeof value !== "object")
      throw Error("Invalid save contents");
  }
  if (
    !data.extras ||
    typeof data.extras !== "object" ||
    Array.isArray(data.extras)
  )
    throw Error("Invalid extras");
  for (const [key, text] of Object.entries(data.extras)) {
    if (!EXTRA_KEYS.includes(key) || typeof text !== "string")
      throw Error("Invalid extra");
    JSON.parse(text);
  }
  return {
    schema: 1,
    files: data.files,
    extras: data.extras,
    version: String(data.version || "").slice(0, 32),
    platform: String(data.platform || "").slice(0, 80),
  };
}
// Small summary shown in the maintainer list: version, platform, Ultimate Collector duelist names, win and run counts. No save contents.
export function backupSummary(data) {
  const unpack = (text) => {
    const value = JSON.parse(text || "{}");
    return value.payload || value;
  };
  let collectors = [];
  try {
    collectors = unpack(data.files["collector.json"]).duelists || [];
  } catch {}
  const profile = unpack(data.files["profile.json"]);
  return {
    version: data.version,
    platform: data.platform,
    collectors: collectors.slice(0, 100).map((duelist) => ({
      name: String(duelist.name || "").slice(0, 40),
      character: Number.isInteger(duelist.character) ? duelist.character : null,
      status: String(duelist.status || "").slice(0, 20),
    })),
    files: Object.keys(data.files).length,
    wins: Number(profile.wins) || 0,
    runs: Number(profile.runs) || 0,
  };
}
// One shard of the encrypted saves, or OLD_OBJECT with the legacy backups and the saves not uploaded since the shards.
// Requests for one encrypted save wait for each other (inTurn), and so do the legacy and maintainer ones among themselves
// (this.tail), so storage updates of one backup never interleave.
export class BackupRegistry {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.tail = Promise.resolve();
    this.turns = new Map(); // save id -> the last job queued for it
    // In memory only (lost when the object sleeps): rates = per-address request count {n, until} for the 40/minute
    // limit; saved = time of each encrypted save id's last write, for the 20 s save spacing.
    this.rates = new Map();
    this.saved = new Map();
  }
  fetch(request) {
    return this.handle(request);
  }
  // Runs a legacy or maintainer job after the previous one.
  inLine(work) {
    const job = this.tail.then(work);
    this.tail = job.catch(() => {});
    return job;
  }
  // Runs a job for one encrypted save after the jobs already waiting for that save; other saves do not wait.
  inTurn(id, work) {
    const job = (this.turns.get(id) || Promise.resolve()).then(work),
      turn = job
        .catch(() => {})
        .then(() => {
          if (this.turns.get(id) === turn) this.turns.delete(id);
        });
    this.turns.set(id, turn);
    return job;
  }
  // Parses the op from the last path segment, checks admin token / legacy block / rate limit, reads the capped body, then dispatches.
  async handle(request) {
    try {
      if (new URL(request.url).pathname === OLD_SAVE_PATH)
        return reply(await this.oldSave(await request.json()));
      const op = new URL(request.url).pathname.split("/").at(-1),
        admin = ["list", "export"].includes(op);
      if (
        admin &&
        (!this.env.BACKUP_ADMIN_TOKEN ||
          request.headers.get("Authorization") !==
            "Bearer " + this.env.BACKUP_ADMIN_TOKEN)
      )
        return reply({ error: "Unauthorized" }, 401);
      if (
        !["put", "list", "export", "forget", "save", "load", "delete"].includes(
          op,
        )
      )
        return reply({ error: "Unknown operation" }, 404);
      // Unencrypted uploads from clients before v0.2.10 stop once those clients can move to encrypted saves.
      if (op === "put" && this.env.LEGACY_BACKUPS === "block")
        return reply(
          { error: "Update the game to keep using cloud save." },
          426,
        );
      const now = Date.now(),
        ip = request.headers.get("CF-Connecting-IP") || "local";
      for (const [address, entry] of this.rates)
        if (entry.until < now) this.rates.delete(address);
      const rate = this.rates.get(ip) || { n: 0, until: now + RATE_WINDOW };
      if (
        ++rate.n > RATE_LIMIT ||
        (this.rates.size >= 10000 && !this.rates.has(ip))
      )
        return reply({ error: "Retry later" }, 429);
      this.rates.set(ip, rate);
      const raw = await readBody(request);
      if (raw === null) return reply({ error: "Backup too large" }, 413);
      const body = JSON.parse(raw);
      if (["save", "load", "delete"].includes(op))
        return await this.inTurn(String(body.id), () =>
          this.encrypted(op, body, now, request.headers.has(SHARD_HEADER)),
        );
      return await this.inLine(() => this.legacy(op, body, now));
    } catch (error) {
      return badRequest(error);
    }
  }
  // The answer to a stored save. SAVE_EVERY_SECONDS (wrangler.jsonc) spaces the games' next uploads (device-backup.js), so
  // the traffic can be turned down without a game update.
  savedReply(now) {
    const seconds = Number(this.env?.SAVE_EVERY_SECONDS);
    return {
      updatedAt: now,
      ...(seconds > 0 ? { saveEveryMs: seconds * 1000 } : {}),
    };
  }
  // The old unencrypted backups: list, export, forget and put.
  async legacy(op, body, now) {
    const storage = this.ctx.storage;
    try {
      if (op === "list") {
        const options = { prefix: "meta:", limit: LIST_PAGE };
        if (
          typeof body.cursor === "string" &&
          /^meta:SB-[A-F0-9]{24}$/.test(body.cursor)
        )
          options.startAfter = body.cursor;
        const rows = await storage.list(options);
        return reply({
          backups: [...rows.values()].map(({ token, ...meta }) => meta),
          cursor: rows.size === LIST_PAGE ? [...rows.keys()].at(-1) : null,
        });
      }
      if (!CODE.test(body.code)) throw Error("Invalid recovery code");
      const key = "meta:" + body.code,
        old = await storage.get(key);
      if (op === "export") {
        if (!old) return reply({ error: "Backup not found" }, 404);
        const revision = body.revision || old.latest;
        const snapshot = old.snapshots.find((entry) => entry.id === revision);
        if (!snapshot) return reply({ error: "Snapshot not found" }, 404);
        const chunks = [];
        for (let i = 0; i < snapshot.parts; i++) {
          const part = await storage.get(
            "data:" + body.code + ":" + revision + ":" + i,
          );
          if (typeof part !== "string") throw Error("Incomplete backup");
          chunks.push(part);
        }
        return reply({
          format: "ygo-device-recovery-v1",
          code: body.code,
          savedAt: snapshot.at,
          backup: JSON.parse(chunks.join("")),
        });
      }
      // A device that moved to an encrypted save deletes its old unencrypted backup, proving it with the old token.
      if (op === "forget") {
        if (!TOKEN.test(body.token) || !old || old.token !== body.token)
          return reply({ error: "Backup not found" }, 404);
        await storage.transaction(async (tx) => {
          for (const entry of old.snapshots)
            for (let i = 0; i < entry.parts; i++)
              await tx.delete("data:" + body.code + ":" + entry.id + ":" + i);
          await tx.delete(key);
        });
        return reply({ forgotten: true });
      }
      if (!TOKEN.test(body.token) || (old && old.token !== body.token))
        return reply({ error: "Unauthorized" }, 401);
      if (old && now - old.updatedAt < SAVE_SPACING)
        return reply({ error: "Retry later" }, 429);
      const data = validateBackup(body.backup),
        text = JSON.stringify(data),
        digest = [
          ...new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(text),
            ),
          ),
        ]
          .map((byte) => byte.toString(16).padStart(2, "0"))
          .join("");
      // Identical to the last upload: nothing is rewritten.
      if (old?.digest === digest)
        return reply({
          code: body.code,
          updatedAt: old.updatedAt,
          unchanged: true,
        });
      const revision = crypto.randomUUID(),
        parts = Math.ceil(text.length / LEGACY_PART_CHARS),
        snapshot = { id: revision, at: now, parts },
        history = old?.snapshots || [];
      // Kept: the first two snapshots, the newest one, and one per day for HISTORY_DAYS days (plus the new one).
      const keep = new Set(history.slice(0, 2).map((entry) => entry.id));
      if (history.length) keep.add(history.at(-1).id);
      const days = new Set();
      for (const entry of history) {
        const day = Math.floor(entry.at / 86400000);
        if (now - entry.at < HISTORY_DAYS * 86400000 && !days.has(day)) {
          keep.add(entry.id);
          days.add(day);
        }
      }
      const kept = history.filter((entry) => keep.has(entry.id)),
        dropped = history.filter((entry) => !keep.has(entry.id));
      const meta = {
        code: body.code,
        token: body.token,
        createdAt: old?.createdAt || now,
        updatedAt: now,
        latest: revision,
        digest,
        summary: backupSummary(data),
        snapshots: [snapshot, ...kept],
      };
      await storage.transaction(async (tx) => {
        for (let i = 0; i < parts; i++)
          await tx.put(
            "data:" + body.code + ":" + revision + ":" + i,
            text.slice(i * LEGACY_PART_CHARS, (i + 1) * LEGACY_PART_CHARS),
          );
        await tx.put(key, meta);
        for (const entry of dropped)
          for (let i = 0; i < entry.parts; i++)
            await tx.delete("data:" + body.code + ":" + entry.id + ":" + i);
      });
      return reply({ code: body.code, updatedAt: now });
    } catch (error) {
      return badRequest(error);
    }
  }
  // Encrypted cloud saves (2026-10-29). The device turns the player's cloud save code into a lookup id, a write
  // password and an AES key. Only the id, a hash of the password and the encrypted file reach the server, so
  // nobody without the code can read a save, and nothing stored says whose it is.
  async encrypted(op, body, now, isShard = false) {
    if (!HEX64.test(body.id) || !HEX64.test(body.auth))
      throw Error("Invalid cloud save code");
    const storage = this.ctx.storage,
      key = "enc:" + body.id,
      authHash = await sha256(body.auth);
    const old = await storage.get(key);
    let before = null; // the save as OLD_OBJECT still has it, when this shard has none
    if (isShard && (!old || op === "delete")) {
      // Never answered as "no save": the game would take that as leave to replace the cloud save.
      try {
        before = await this.askOldObject({ op, id: body.id, authHash });
      } catch {
        return reply(
          { error: "Cloud save is busy. Try again in a minute." },
          500,
        );
      }
    }
    const known = old || before?.meta,
      owned = !!known && known.authHash === authHash;
    const blobs = (row) => blobKeys(body.id, row);
    // A missing save and a wrong code give the same answer.
    if (op !== "save" && !owned)
      return reply({ error: "No cloud save matches this code." }, 404);
    // A single-value save is stored as {at,blob} (2026-11-12) so its exact time needs no meta write; older ones are plain text.
    if (op === "load") {
      return reply(old ? await this.readSave(body.id, old) : before.save);
    }
    if (op === "delete") {
      if (old)
        await storage.transaction(async (tx) => {
          for (const blobKey of blobs(old)) await tx.delete(blobKey);
          await tx.delete(key);
        });
      return reply({ deleted: true });
    }
    if (known && !owned)
      return reply({ error: "This cloud save code is already in use." }, 409);
    // The meta row's time is only refreshed once a day now, so the 20-second limit also checks this instance's memory.
    for (const [id, savedAt] of this.saved)
      if (now - savedAt > SAVE_SPACING) this.saved.delete(id);
    if (
      known &&
      now - Math.max(known.updatedAt, this.saved.get(body.id) || 0) <
        SAVE_SPACING
    )
      return reply({ error: "Retry later" }, 429);
    if (typeof body.blob !== "string" || !BLOB.test(body.blob))
      throw Error("Invalid cloud save");
    // Rows written are the scarce daily allowance (2026-11-11). A save is one value overwritten in place plus its small
    // meta row: 2 rows, where the old layout wrote every 24,000-character part and deleted the previous ones
    // (2 x parts + 1). Only saves too big for one value still use parts, each as large as one value allows.
    const one = body.blob.length <= ONE_VALUE,
      sameDay =
        old && Math.floor(old.updatedAt / DAY) === Math.floor(now / DAY);
    // Same day, same single-value layout: only the save row is written (1 row). The meta row (owner, layout, the day
    // the one-year retention sweep reads) is rewritten when the day or the layout changes.
    if (old && one && old.one && sameDay) {
      await storage.put("one:" + body.id, { at: now, blob: body.blob });
      this.saved.set(body.id, now);
      return reply(this.savedReply(now));
    }
    const meta = {
      authHash,
      createdAt: known?.createdAt || now,
      updatedAt: now,
      ...(one
        ? { one: true, rev: null, parts: 1 }
        : {
            rev: crypto.randomUUID(),
            parts: Math.ceil(body.blob.length / ONE_VALUE),
          }),
    };
    const keys = blobs(meta),
      stale = old
        ? blobs(old).filter((blobKey) => !keys.includes(blobKey))
        : [];
    await storage.transaction(async (tx) => {
      for (let i = 0; i < keys.length; i++)
        await tx.put(
          keys[i],
          one
            ? { at: now, blob: body.blob }
            : body.blob.slice(i * ONE_VALUE, (i + 1) * ONE_VALUE),
        );
      await tx.put(key, meta);
      for (const blobKey of stale) await tx.delete(blobKey);
    });
    this.saved.set(body.id, now);
    if (!(await storage.getAlarm())) await storage.setAlarm(now + DAY);
    return reply(this.savedReply(now));
  }
  // An encrypted save's text and time, from its meta row.
  async readSave(id, meta) {
    const parts = [];
    let savedAt = meta.updatedAt;
    for (const blobKey of blobKeys(id, meta)) {
      const part = await this.ctx.storage.get(blobKey);
      const text = typeof part === "string" ? part : part?.blob;
      if (typeof text !== "string") throw Error("Incomplete cloud save");
      if (part?.at) savedAt = part.at;
      parts.push(text);
    }
    return { savedAt, blob: parts.join("") };
  }
  // Asks OLD_OBJECT for a save this shard does not have: {meta, save?} or {meta: null}. Throws when it does not answer.
  async askOldObject(question) {
    const backup = this.env.BACKUP,
      response = await backup.get(backup.idFromName(OLD_OBJECT)).fetch(
        new Request("https://backup" + OLD_SAVE_PATH, {
          method: "POST",
          body: JSON.stringify(question),
        }),
      );
    if (!response.ok) throw Error("The old cloud saves did not answer");
    return response.json();
  }
  // OLD_OBJECT's answer to askOldObject. A load also gets the save itself, a delete removes it here too; both only with
  // the save's own password.
  oldSave({ op, id, authHash }) {
    return this.inTurn(id, async () => {
      const storage = this.ctx.storage,
        key = "enc:" + id,
        meta = await storage.get(key);
      if (!meta) return { meta: null };
      if (meta.authHash !== authHash || op === "save") return { meta };
      if (op === "load") return { meta, save: await this.readSave(id, meta) };
      await storage.transaction(async (tx) => {
        for (const blobKey of blobKeys(id, meta)) await tx.delete(blobKey);
        await tx.delete(key);
      });
      return { meta };
    });
  }
  // Storage limitation: an encrypted save nobody has updated for a year is deleted, checked once a day.
  alarm() {
    return this.inLine(() => this.sweep());
  }
  // Checks at most 1000 encrypted saves per alarm, 100 per list call, and remembers where it stopped in 'sweep:after'
  // so the next day's alarm goes on from there.
  async sweep() {
    const storage = this.ctx.storage,
      cutoff = Date.now() - RETENTION;
    const start = (await storage.get("sweep:after")) || "";
    let after = start,
      rows,
      seen = 0;
    do {
      rows = await storage.list({
        prefix: "enc:",
        limit: SWEEP_PAGE,
        ...(after ? { startAfter: after } : {}),
      });
      for (const [metaKey, meta] of rows) {
        after = metaKey;
        seen++;
        if (meta.updatedAt < cutoff) {
          // The save id follows the 4-character 'enc:' prefix.
          const id = metaKey.slice(4);
          // In that save's own queue, and read again: the player may have saved in the meantime.
          await this.inTurn(id, async () => {
            const row = await storage.get(metaKey);
            if (!row || row.updatedAt >= cutoff) return;
            await storage.transaction(async (tx) => {
              for (const blobKey of blobKeys(id, row)) await tx.delete(blobKey);
              await tx.delete(metaKey);
            });
          });
        }
      }
    } while (rows.size === SWEEP_PAGE && seen < SWEEP_MAX);
    // Writing the same cursor again would still cost a row.
    const next = rows.size === SWEEP_PAGE ? after : "";
    if (next !== start) await storage.put("sweep:after", next);
    await storage.setAlarm(Date.now() + DAY);
  }
}
// Where a save's encrypted text lives: one value (current layout) or numbered parts of one revision (older saves,
// and saves too large for one value).
export const ONE_VALUE = 1900000;
// Storage keys holding a save's encrypted text, from its meta row ({one} or {rev, parts}).
export function blobKeys(id, meta) {
  return meta.one
    ? ["one:" + id]
    : Array.from(
        { length: meta.parts },
        (_, i) => "blob:" + id + ":" + meta.rev + ":" + i,
      );
}
