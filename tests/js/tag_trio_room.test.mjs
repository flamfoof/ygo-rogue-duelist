// Three- and four-player Tag from every client at once (tag_room_world.mjs): every player must see the same run and duel.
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
import { teamRoom, until } from "./tag_room_world.mjs";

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
async function started(size) {
  world = await teamRoom(size);
  await world.start();
  await world.campaign.call("test-spare-cards");
}
// Wins the first duel and opens its shop, with coins to spend.
async function atShop(size, coins = 500) {
  await started(size);
  await world.lockIn();
  await world.winNow();
  await world.campaign.call("test-coins", coins);
  await session(0).enqueue(() => session(0).broadcast());
  await world.viewing("coins", (view) => view.run.gold === coins);
}
// Every player's duel is the same one.
async function expectSameDuel(seats = world.seats) {
  await world.inStep(seats);
  expect(new Set(world.checksums(seats)).size).toBe(1);
  expect(seats.map((seat) => session(seat).resyncs)).toEqual(
    seats.map(() => 0),
  );
}

const views = () => world.clients.map(({ session }) => session.view);
// What all the players share of the run.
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

const guests = () => world.seats.slice(1);

describe.each([3, 4])(
  "a Tag room of %i players with one client each",
  (size) => {
    it(
      "plays a boss duel to the end in step",
      async () => {
        await started(size);
        await reachDuel(BOSS_DUEL);
        expectSameRun();
        await world.lockIn();
        const host = world.clients[0].session;
        expect(host.view.run.curses.length).toBeGreaterThan(0);
        expect(host.engine.teamSize).toBe(size);
        // Level 0 draws one random relic for the opponents every second duel, and a boss duel always has three.
        expect(host.view.run.opponent_relics).toHaveLength(3);
        await world.play();
        await world.viewing("after the boss", (view) => view.phase !== "duel");
        expectSameRun();
        expect(["shop", "gameover"]).toContain(host.view.phase);
        expect(world.clients.map(({ session }) => session.resyncs)).toEqual(
          world.seats.map(() => 0),
        );
        expect(host.engine?.errors || []).toEqual([]);
      },
      LONG,
    );

    it(
      "rerolls and banishes in the shop only when all three agree",
      async () => {
        await atShop(size);
        const stock = () => session(0).view.run.shop.map((item) => item.id);
        const first = stock(),
          reroll = { intent: "reroll" };
        for (const seat of guests())
          await world.send(seat, "shop-lock", reroll);
        expect(stock()).toEqual(first);
        await world.send(0, "shop-lock", reroll);
        expect(stock()).not.toEqual(first);
        expectSameRun();

        const index = session(0).view.run.shop.findIndex(
            (item) => item.kind === "artifact",
          ),
          relic = session(0).view.run.shop[index].id,
          request = { index, id: relic };
        for (const seat of guests())
          await world.send(seat, "relic-banish", request);
        expect(session(0).view.run.shop[index].sold).toBeFalsy();
        await world.send(0, "relic-banish", request);
        expect(session(0).view.run.shop[index].sold).toBeTruthy();
        expectSameRun();
        for (const seat of world.seats)
          expect(session(seat).view.run.relic_banishes).toContain(relic);
      },
      LONG,
    );

    it(
      "passes chat between everyone",
      async () => {
        await started(size);
        for (const seat of world.seats)
          session(seat).send({
            kind: "chat",
            id: "line" + seat,
            seq: 0,
            text: "from " + seat,
          });
        await until("chat", () =>
          world.clients.every(({ chat }) => chat.length >= size - 1),
        );
        await new Promise((resolve) => setTimeout(resolve, SHORT_WAIT));
        for (const { seat, chat } of world.clients)
          expect(
            chat.map((line) => `${line.seat}: ${line.frame.text}`).sort(),
          ).toEqual(
            world.seats
              .filter((other) => other !== seat)
              .map((other) => `${other}: from ${other}`),
          );
      },
      LONG,
    );

    it(
      "saves a run and resumes it, between duels and in a duel",
      async () => {
        await started(size);
        await world.lockIn();
        await world.winNow();
        const before = shared(session(0).view);
        await world.closeRoom();
        await world.room({ resumeSlot: 1 }, guests().reverse());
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
        await started(size);
        await world.lockIn();
        await world.prolong();
        await world.play((engine) => engine.turn >= SOME_TURNS);
        world.drop(size - 1);
        await until("the loss", () => !session(0).connected);
        await world.rejoin(size - 1);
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
        await started(size);
        await world.lockIn();
        await world.prolong();
        hurry();
        const away = size - 1,
          here = world.seats.slice(0, away);
        world.drop(away);
        await until("the question", () =>
          here.every((seat) => session(seat).crew.shared.asking.includes(away)),
        );
        for (const seat of [...here].reverse()) session(seat).crew.vote(away);
        await until("the CPU", () => session(1).crew.playsForCpu(away));
        // The CPU takes the missing player's whole turn.
        await world.play((engine) => engine.turn > 2 * size, here);
        await expectSameDuel(here);
        await world.rejoin(away);
        await world.dueling();
        await expectSameDuel();
        expect(session(0).crew.playsForCpu(away)).toBe(true);
        await world.play((engine) => !session(0).crew.playsForCpu(away));
        expect(session(0).engine.activeSeats[0]).toBe(away);
        await expectSameDuel();
        await world.play((engine) => engine.turn >= 4 * size + 2);
        await expectSameDuel();
      },
      LONG,
    );

    it(
      "lets the CPU take a seat between duels",
      async () => {
        await atShop(size);
        hurry();
        const away = size - 1,
          here = world.seats.slice(0, away);
        world.drop(away);
        await until("the CPU", () => session(0).view.cpu?.includes(away));
        const deck = async () =>
          (await world.campaign.call("tag-view", away)).run.pool;
        const pool = await deck();
        await world.nextDuel(here);
        await world.lockIn(here);
        await world.prolong();
        expect(await deck()).toEqual(pool);
        await world.play((engine) => engine.turn > 2 * size, here);
        await expectSameDuel(here);
        await world.rejoin(away);
        await world.dueling();
        await expectSameDuel();
      },
      LONG,
    );

    it(
      "starts another loop when everyone votes for it",
      async () => {
        await started(size);
        await reachDuel(FINAL_DUEL);
        await world.lockIn();
        await world.winNow();
        await world.viewing("the end", (view) => view.phase === "complete");
        for (const seat of guests()) await world.send(seat, "loop-vote", true);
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
  },
);
