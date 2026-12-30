// How often the game talks to the Cloudflare Workers (user, 2026-12-25, to cut the bill): cloud save uploads
// at most every BACKSTOP_GAP and when the page is hidden, Shadow Betting's own cloud save uploads every
// CLOUD_UPLOAD_EVERY of visible play and when hidden, and room lists refresh every LIST_REFRESH only while visible.
import { beforeAll, expect, test, vi } from "vitest";

// Just enough browser for device-backup.js, whose module creates the game's one client when it loads.
function memoryStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => void map.set(key, String(value)),
    removeItem: (key) => void map.delete(key),
  };
}
let backup, roomList, idleBets;
beforeAll(async () => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("location", { hostname: "localhost" });
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("document", {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  });
  backup = await import("../../android/web/src/platform/device-backup.js");
  roomList = await import("../../android/web/src/multiplayer/room-list.js");
  idleBets = await import("../../android/web/src/idle-bets/idle-bets.js");
});

// The first upload derives the code's key, which takes seconds on a busy computer.
const WAIT = { timeout: 4000 };
const CODE_KEY = "ygo-cloud-save-code-v1",
  OPT_IN_KEY = "ygo-cloud-saves-enabled";
// A save worth uploading (an unlocked duelist past the first two); `wins` makes each one different.
const saveText = (wins) =>
  JSON.stringify({
    "profile.json": JSON.stringify({ wins, unlocked: [0, 1, 2] }),
  });

// A backup client with a fake clock, fake timers and a fake Worker that has no cloud save yet for this code.
// answer: what the Worker's reply to a save carries besides updatedAt.
function testClient(answer = {}) {
  let time = 1_000_000;
  const timers = [],
    saves = [];
  const client = backup.createBackupClient({
    storage: memoryStorage({
      [OPT_IN_KEY]: "true",
      [CODE_KEY]: backup.newCloudCode(),
    }),
    online: () => true,
    visible: () => true,
    enabled: true,
    version: "test",
    platform: () => "Web",
    now: () => time,
    setTimer: (run, delay) => {
      timers.push({ run, delay });
      return timers.length;
    },
    clearTimer: () => {},
    request: async (url, options = {}) => {
      if (url === "multiplayer-config.json")
        return Response.json({ signalingUrl: "https://rooms.test" });
      if (url.endsWith("/load")) return new Response("{}", { status: 404 });
      saves.push(JSON.parse(options.body));
      return Response.json({ updatedAt: time, ...answer });
    },
  });
  return {
    client,
    timers,
    saves,
    advance: (ms) => (time += ms),
  };
}

test("a changed save waits for BACKSTOP_GAP (10 minutes), not a minute", async () => {
  expect(backup.BACKSTOP_GAP).toBe(600000);
  const { client, timers, saves, advance } = testClient();
  client.queue(saveText(1));
  expect(timers.at(-1).delay).toBe(2000);
  timers.at(-1).run();
  await vi.waitFor(() => expect(saves).toHaveLength(1), WAIT);
  advance(5000);
  client.queue(saveText(2));
  expect(timers.at(-1).delay).toBe(backup.BACKSTOP_GAP);
  // A wake-up before the backstop (the page shown again) still waits it out.
  advance(60000);
  client.wake();
  timers.at(-1).run();
  expect(saves).toHaveLength(1);
  expect(timers.at(-1).delay).toBe(backup.BACKSTOP_GAP - 65000);
});

test("duel ends and run starts upload at most every 10 minutes; hiding the page uploads at once", async () => {
  const { client, timers, saves, advance } = testClient();
  client.queue(saveText(1));
  await client.flush();
  advance(30000);
  client.queue(saveText(2));
  await client.checkpoint();
  expect(saves).toHaveLength(1);
  expect(timers.at(-1).delay).toBe(backup.BACKSTOP_GAP - 30000);
  advance(backup.BACKSTOP_GAP - 30000);
  await client.checkpoint();
  expect(saves).toHaveLength(2);
  advance(30000);
  client.queue(saveText(3));
  client.pageHidden();
  await vi.waitFor(() => expect(saves).toHaveLength(3), WAIT);
  // Nothing changed: no request at the next checkpoint.
  advance(backup.BACKSTOP_GAP);
  client.queue(saveText(3));
  await client.checkpoint();
  expect(saves).toHaveLength(3);
});

test("a duel that outlasts the 10 minutes uploads as soon as it ends", async () => {
  const { client, saves, advance } = testClient();
  let inDuel = false;
  client.setUploadGuard(() => !inDuel);
  client.queue(saveText(1));
  await client.flush();
  inDuel = true;
  client.queue(saveText(2));
  advance(backup.BACKSTOP_GAP);
  await client.checkpoint();
  expect(saves).toHaveLength(1);
  inDuel = false;
  await client.checkpoint();
  expect(saves).toHaveLength(2);
});

test("the Worker's answer sets the time between uploads, up to an hour", async () => {
  const answer = { saveEveryMs: 1200000 },
    { client, timers, advance } = testClient(answer);
  const nextGap = async (wins) => {
    client.queue(saveText(wins));
    await client.checkpoint();
    client.queue(saveText(wins + 1));
    return timers.at(-1).delay;
  };
  expect(await nextGap(1)).toBe(1200000);
  advance(1200000);
  answer.saveEveryMs = 90000000;
  expect(await nextGap(3)).toBe(3600000);
});

test("room lists refresh every 60 s, and a hidden page waits until it is shown", () => {
  vi.useFakeTimers();
  try {
    expect(roomList.LIST_REFRESH).toBe(60000);
    let refreshes = 0,
      shownHandler = null;
    document.addEventListener = (type, handler) => (shownHandler = handler);
    document.removeEventListener = () => (shownHandler = null);
    roomList.afterListRefresh(() => refreshes++);
    vi.advanceTimersByTime(59999);
    expect(refreshes).toBe(0);
    vi.advanceTimersByTime(1);
    expect(refreshes).toBe(1);
    document.hidden = true;
    roomList.afterListRefresh(() => refreshes++);
    vi.advanceTimersByTime(roomList.LIST_REFRESH * 5);
    expect(refreshes).toBe(1);
    document.hidden = false;
    shownHandler();
    expect(refreshes).toBe(2);
    expect(shownHandler).toBe(null);
  } finally {
    document.hidden = false;
    vi.useRealTimers();
  }
});

test("Shadow Betting uploads every 10 minutes of visible play, never on a timer while hidden", () => {
  expect(idleBets.CLOUD_UPLOAD_EVERY).toBe(600000);
  let uploads = 0,
    saves = 0;
  const game = {
    cheerStep() {},
    save: () => saves++,
    onMinute() {},
    cloud: { upload: async () => void uploads++, promptDue: () => false },
    boards: [],
    brackets: [],
    state: { tips: {} },
    root: { querySelector: () => null },
  };
  const step = (ms) => {
    try {
      idleBets.DuelBets.prototype.step.call(game, ms);
    } catch {
      // The rest of step (bets, tips, boards) needs the real game; only the save and cloud part is checked here.
    }
  };
  for (let minute = 0; minute < 9; minute++) step(60000);
  expect(saves).toBe(9);
  expect(uploads).toBe(0);
  document.hidden = true;
  step(60000);
  step(60000);
  expect(uploads).toBe(0);
  document.hidden = false;
  step(1000);
  expect(uploads).toBe(1);
});
