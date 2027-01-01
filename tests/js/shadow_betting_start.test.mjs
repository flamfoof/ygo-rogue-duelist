// Shadow Betting's duel supply starts, or says why not, when the browser never answers one of its start-up steps
// (Discord 2026-12-29: the boards stayed on "Shuffling decks…").
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const resources = vi.hoisted(() => ({ load: null }));
vi.mock("../../android/web/src/engine/engine.js", () => ({
  loadDuelResources: () => resources.load(),
}));
const { BLOCKED, DuelSupply, UPDATED } =
  await import("../../android/web/src/idle-bets/idle-bets-library.js");

const DECKS = {
  "1:0": { main: [1], extra: [] },
  "2:0": { main: [2], extra: [] },
};
const POOL = [
  { id: 1, tier: 0, label: "Tier 1", key: "1:0" },
  { id: 2, tier: 0, label: "Tier 1", key: "2:0" },
];
// Answers like idle-bets-worker.js; `refuses` throws on the start data as a failed structured clone does.
let refuses = false;
class FakeWorker {
  constructor() {
    setTimeout(() => this.onmessage?.({ data: { type: "loaded" } }), 0);
  }
  postMessage(message) {
    if (message.type === "init") {
      if (refuses) throw Error("could not be cloned");
      this.onmessage({ data: { type: "ready" } });
    }
    if (message.type === "sim")
      setTimeout(
        () =>
          this.onmessage?.({
            data: {
              type: "done",
              id: message.id,
              ms: 5,
              tl: { seed: message.seed, seats: message.seats, winner: 0 },
            },
          }),
        5,
      );
  }
  terminate() {
    this.onmessage = null;
  }
}
const hangingDatabase = { open: () => ({}) };
const noDatabase = {
  open() {
    throw Error("blocked");
  },
};
const newSupply = () =>
  new DuelSupply({ pool: POOL, deckList: DECKS, cards: [] });

beforeEach(() => {
  vi.useFakeTimers();
  refuses = false;
  resources.load = async () => [{}, {}];
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("indexedDB", noDatabase);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("plays duels when the browser's storage never opens", async () => {
  vi.stubGlobal("indexedDB", hangingDatabase);
  const supply = newSupply();
  void supply.start();
  const duel = supply.take();
  await vi.advanceTimersByTimeAsync(6000);
  await expect(duel).resolves.toMatchObject({ winner: 0 });
  supply.close();
});

it("closes a storage that opens too late", async () => {
  const request = {},
    close = vi.fn(),
    answer = (result) => {
      const reply = {};
      queueMicrotask(() => {
        reply.result = result;
        reply.onsuccess();
      });
      return reply;
    };
  vi.stubGlobal("indexedDB", { open: () => request });
  const supply = newSupply();
  void supply.start();
  await vi.advanceTimersByTimeAsync(6000);
  request.result = {
    close,
    transaction: () => ({
      objectStore: () => ({
        getAllKeys: () => answer([]),
        get: () => answer({}),
      }),
    }),
  };
  request.onsuccess();
  await vi.advanceTimersByTimeAsync(10);
  expect(close).toHaveBeenCalledOnce();
  expect(supply.db).toBeNull();
  supply.close();
});

it("shows an error when the duel data never arrives, and Retry works", async () => {
  resources.load = () => new Promise(() => {});
  const supply = newSupply();
  void supply.start();
  const duel = expect(supply.take()).rejects.toMatchObject({ failed: true });
  await vi.advanceTimersByTimeAsync(61000);
  await duel;
  expect(supply.failed).toContain("Could not load the duel data");
  resources.load = async () => [{}, {}];
  supply.retry();
  const retried = supply.take();
  await vi.advanceTimersByTimeAsync(1000);
  await expect(retried).resolves.toMatchObject({ winner: 0 });
  supply.close();
});

it("says why when the start data cannot be sent", async () => {
  refuses = true;
  const supply = newSupply();
  void supply.start();
  const duel = expect(supply.take()).rejects.toMatchObject({ failed: true });
  await vi.advanceTimersByTimeAsync(3000);
  await duel;
  expect(supply.failed).toContain("could not be cloned");
  supply.close();
});

// The browser gives no reason when a worker's file does not load.
class MissingWorker {
  constructor() {
    setTimeout(() => this.onerror?.({}), 0);
  }
  terminate() {
    this.onerror = null;
  }
}
it.each([
  ["asks to reload when the site has a newer version", "9.9.9", UPDATED],
  ["names a possible blocker when the site did not change", null, BLOCKED],
])("%s", async (_, version, message) => {
  vi.stubGlobal("Worker", MissingWorker);
  vi.stubGlobal("fetch", async () => ({ json: async () => ({ version }) }));
  const supply = newSupply();
  void supply.start();
  const duel = expect(supply.take()).rejects.toMatchObject({ failed: true });
  await vi.advanceTimersByTimeAsync(1000);
  await duel;
  expect(supply.failed).toBe(message);
  supply.close();
});
