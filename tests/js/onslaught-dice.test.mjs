// Which duels of a room start with the coin toss or the dice: every one in Draft Onslaught, where the seats are rolled
// again each time, and only the first one in two-player Draft Duels, where the loser starts the next.
import { beforeAll, describe, expect, it } from "vitest";

const DUELS = [1, 2, 3];
let DraftUI;

beforeAll(async () => {
  const nothing = () => {};
  const element = () => ({
    style: {},
    dataset: {},
    classList: { add: nothing, remove: nothing, toggle: nothing },
    append: nothing,
    addEventListener: nothing,
    remove: nothing,
  });
  globalThis.window ??= globalThis;
  globalThis.addEventListener ??= nothing;
  globalThis.matchMedia ??= () => ({
    matches: false,
    addEventListener: nothing,
  });
  globalThis.localStorage ??= { getItem: () => null, setItem: nothing };
  globalThis.Audio ??= class {
    addEventListener() {}
  };
  globalThis.document ??= {
    ...element(),
    body: element(),
    documentElement: element(),
    createElement: element,
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
  };
  ({ DraftUI } = await import("../../android/web/src/draft/draft-ui.js"));
});

// A Draft screen that only notes the duels it showed a ceremony for.
function screen(extra = {}) {
  const shown = [];
  const ui = Object.assign(Object.create(DraftUI.prototype), {
    alive: true,
    session: {},
    duelist: { status: "alive" },
    content: { artifacts: {} },
    hydrate() {},
    async sync() {},
    connectHub() {},
    updateReconnectTimer() {},
    duelView: () => ({}),
    onView() {},
    async updateDuel() {},
    async openingCeremony(room) {
      shown.push(room.game);
    },
    ...extra,
  });
  // The rooms server's answer that a duel runs; it arrives more than once.
  const enter = async (room) => {
    const result = { room, record: { room: room.code }, seat: 0, now: 0 };
    const { accept } = Object.getPrototypeOf(DraftUI.prototype);
    await accept.call(ui, result);
    await accept.call(ui, result);
  };
  return { shown, enter };
}
const duel = (game, mode) => ({
  code: "ROOM1",
  phase: "duel",
  players: [],
  events: [],
  game,
  ...mode,
});

describe("the opening ceremony", () => {
  it("shows the dice once before every Draft Onslaught duel", async () => {
    const { shown, enter } = screen();
    for (const game of DUELS) await enter(duel(game, { onslaught: {} }));
    expect(shown).toEqual(DUELS);
  });

  it("tosses the coin only before the first two-player duel", async () => {
    const { shown, enter } = screen();
    for (const game of DUELS) await enter(duel(game));
    expect(shown).toEqual([1]);
  });

  it("is skipped for a player who comes back into a running duel", async () => {
    const { shown, enter } = screen({ restoring: true });
    await enter(duel(2, { onslaught: {} }));
    expect(shown).toEqual([]);
  });
});
