// Three-player Tag from three clients at once (tag_room_world.mjs): every player must see the same run and duel.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../android/web/src/replays/replays.js", async (original) => ({
  ...(await original()),
  storeReplay: async () => {},
  saveRecording: async () => {},
}));
vi.mock("../../android/web/src/audio/ui-sounds.js", () => ({
  playUISound: () => {},
}));
vi.mock("../../android/web/src/duel/duel-emotes.js", () => ({
  validEmote: () => true,
  showDuelEmote: () => {},
  clearDuelEmotes: () => {},
}));

import { CREW_WAITS } from "../../android/web/src/multiplayer/tag-crew.js";
import { SEATS, trioRoom, until } from "./tag_room_world.mjs";

const BOSS_DUEL = 3;
const FINAL_DUEL = 9;
const SOME_TURNS = 4; // far enough that every duelist of the team has a turn behind them or before them
const SHORT_WAIT = 100; // ms, instead of the room's 20 seconds and 5 minutes
const LONG = 300_000;
const waits = { ...CREW_WAITS };
let world;
afterEach(async () => {
  Object.assign(CREW_WAITS, waits);
  await world?.close();
});
const hurry = () =>
  Object.assign(CREW_WAITS, { absent: SHORT_WAIT, vote: SHORT_WAIT });
const session = (seat) => world.clients[seat].session;
async function started() {
  world = await trioRoom();
  await world.start();
  await world.campaign.call("test-spare-cards");
}
// Wins the first duel and opens its shop, with coins to spend.
async function atShop(coins = 500) {
  await started();
  await world.lockIn();
  await world.winNow();
  await world.campaign.call("test-coins", coins);
  await session(0).enqueue(() => session(0).broadcast());
  await world.viewing("coins", (view) => view.run.gold === coins);
}
// Every player's duel is the same one.
async function expectSameDuel(seats = SEATS) {
  await world.inStep(seats);
  expect(new Set(world.checksums(seats)).size).toBe(1);
  expect(seats.map((seat) => session(seat).resyncs)).toEqual(
    seats.map(() => 0),
  );
}

const views = () => world.clients.map(({ session }) => session.view);
// What all three players share of the run.
const shared = (view) => ({
  phase: view.phase,
  round: view.run.round,
  gold: view.run.gold,
  lp: view.run.lp,
  relics: view.run.artifacts,
  curses: view.run.curses,
  shop: view.run.shop,
  // Between duels each run holds routes of its own; the shared opponent screen exists from the next draft.
  routes: view.phase === "draft" ? view.run.routes : null,
  characters: view.characters,
});
function expectSameRun() {
  const [host, ...guests] = views().map(shared);
  for (const guest of guests) expect(guest).toEqual(host);
  expect(world.clients.flatMap(({ errors }) => errors)).toEqual([]);
}
// Plays nothing: wins up to the draft of duel number `duel`.
async function reachDuel(duel) {
  while (views()[0].run.round + 1 < duel) {
    await world.lockIn();
    await world.winNow();
    await world.nextDuel();
  }
}

describe("a three-player Tag room with three clients", () => {
  it(
    "plays a boss duel to the end in step",
    async () => {
      await started();
      await reachDuel(BOSS_DUEL);
      expectSameRun();
      await world.lockIn();
      const host = world.clients[0].session;
      expect(host.view.run.curses.length).toBeGreaterThan(0);
      expect(host.engine.teamSize).toBe(3);
      await world.play();
      await world.viewing("after the boss", (view) => view.phase !== "duel");
      expectSameRun();
      expect(["shop", "gameover"]).toContain(host.view.phase);
      expect(world.clients.map(({ session }) => session.resyncs)).toEqual([
        0, 0, 0,
      ]);
    },
    LONG,
  );

  it(
    "rerolls and banishes in the shop only when all three agree",
    async () => {
      await atShop();
      const stock = () => session(0).view.run.shop.map((item) => item.id);
      const first = stock(),
        reroll = { intent: "reroll" };
      await world.send(1, "shop-lock", reroll);
      await world.send(2, "shop-lock", reroll);
      expect(stock()).toEqual(first);
      await world.send(0, "shop-lock", reroll);
      expect(stock()).not.toEqual(first);
      expectSameRun();

      const index = session(0).view.run.shop.findIndex(
          (item) => item.kind === "artifact",
        ),
        relic = session(0).view.run.shop[index].id,
        request = { index, id: relic };
      await world.send(1, "relic-banish", request);
      await world.send(2, "relic-banish", request);
      expect(session(0).view.run.shop[index].sold).toBeFalsy();
      await world.send(0, "relic-banish", request);
      expect(session(0).view.run.shop[index].sold).toBeTruthy();
      expectSameRun();
      for (const seat of SEATS)
        expect(session(seat).view.run.relic_banishes).toContain(relic);
    },
    LONG,
  );

  it(
    "passes chat between all three",
    async () => {
      await started();
      for (const seat of SEATS)
        session(seat).send({
          kind: "chat",
          id: "line" + seat,
          seq: 0,
          text: "from " + seat,
        });
      await until("chat", () =>
        world.clients.every(({ chat }) => chat.length >= 2),
      );
      await new Promise((resolve) => setTimeout(resolve, SHORT_WAIT));
      for (const { seat, chat } of world.clients)
        expect(
          chat.map((line) => `${line.seat}: ${line.frame.text}`).sort(),
        ).toEqual(
          SEATS.filter((other) => other !== seat).map(
            (other) => `${other}: from ${other}`,
          ),
        );
    },
    LONG,
  );

  it(
    "saves a run and resumes it, between duels and in a duel",
    async () => {
      await started();
      await world.lockIn();
      await world.winNow();
      const before = shared(session(0).view);
      await world.closeRoom();
      await world.room({ resumeSlot: 1 }, [2, 1]);
      await world.viewing("resume", (view) => view.phase === before.phase);
      expect(shared(session(0).view)).toEqual(before);
      expectSameRun();

      await world.nextDuel();
      await world.lockIn();
      await world.prolong();
      await world.play((engine) => engine.turn >= SOME_TURNS);
      await world.closeRoom();
      // The CPU may have moved on while the guests left, so the saved log is the measure.
      const steps = session(0).log.length;
      await world.room({ resumeSlot: 1 });
      await world.dueling();
      await expectSameDuel();
      expect(session(0).log.length).toBeGreaterThanOrEqual(steps);
      await world.play((engine) => engine.turn >= SOME_TURNS * 2);
      await expectSameDuel();
    },
    LONG,
  );

  it(
    "takes a player back into a running duel",
    async () => {
      await started();
      await world.lockIn();
      await world.prolong();
      await world.play((engine) => engine.turn >= SOME_TURNS);
      world.drop(2);
      await until("the loss", () => !session(0).connected);
      await world.rejoin(2);
      await world.dueling();
      await expectSameDuel();
      await world.play((engine) => engine.turn >= SOME_TURNS * 2);
      await expectSameDuel();
    },
    LONG,
  );

  it(
    "lets the others vote the CPU into a seat, until its player is back",
    async () => {
      await started();
      await world.lockIn();
      await world.prolong();
      hurry();
      world.drop(2);
      await until("the question", () =>
        [0, 1].every((seat) => session(seat).crew.shared.asking.includes(2)),
      );
      session(1).crew.vote(2);
      session(0).crew.vote(2);
      await until("the CPU", () => session(1).crew.playsForCpu(2));
      // The CPU takes the missing player's whole turn.
      await world.play((engine) => engine.turn >= 7, [0, 1]);
      await expectSameDuel([0, 1]);
      await world.rejoin(2);
      await world.dueling();
      await expectSameDuel();
      expect(session(0).crew.playsForCpu(2)).toBe(true);
      await world.play((engine) => !session(0).crew.playsForCpu(2));
      expect(session(0).engine.activeSeats[0]).toBe(2);
      await expectSameDuel();
      await world.play((engine) => engine.turn >= 14);
      await expectSameDuel();
    },
    LONG,
  );

  it(
    "lets the CPU take a seat between duels",
    async () => {
      await atShop();
      hurry();
      const here = [0, 1];
      world.drop(2);
      await until("the CPU", () => session(0).view.cpu?.includes(2));
      const deck = async () =>
        (await world.campaign.call("tag-view", 2)).run.pool;
      const pool = await deck();
      await world.nextDuel(here);
      await world.lockIn(here);
      await world.prolong();
      expect(await deck()).toEqual(pool);
      await world.play((engine) => engine.turn >= 7, here);
      await expectSameDuel(here);
      await world.rejoin(2);
      await world.dueling();
      await expectSameDuel();
    },
    LONG,
  );

  it(
    "starts another loop when all three vote for it",
    async () => {
      await started();
      await reachDuel(FINAL_DUEL);
      await world.lockIn();
      await world.winNow();
      await world.viewing("the end", (view) => view.phase === "complete");
      await world.send(1, "loop-vote", true);
      await world.send(2, "loop-vote", true);
      expect(session(0).view.phase).toBe("complete");
      await world.send(0, "loop-vote", true);
      await world.viewing("the loop", (view) => view.phase === "shop");
      expect(session(0).view.loop).toBe(1);
      expectSameRun();
      await world.nextDuel();
      await world.lockIn();
      await expectSameDuel();
    },
    LONG,
  );
});
