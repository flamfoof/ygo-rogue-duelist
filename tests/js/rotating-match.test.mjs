// Rotating 1v1v1 Draft: whole matches in code, with three clients and real engine duels in automatic play
// (rotating-clients.mjs). Skipped when the game data or the Python install is not there.
import { afterEach, describe, expect, it, vi } from "vitest";
import { DROP_GRACE } from "../../multiplayer/cloudflare/hub.mjs";
import { rotatingReady, rotatingWorld } from "./rotating-clients.mjs";

const RECONNECT_TIME = 300000;
// Answers played before something happens in the middle of a duel.
const MIDWAY = 6;

let match;
afterEach(async () => {
  for (const ui of match?.clients || [])
    expect(ui.errors.map((error) => error.message)).toEqual([]);
  await match?.stop();
  match = null;
  vi.useRealTimers();
});

async function started(settings = { lp: 4000 }, characters) {
  vi.useFakeTimers({ toFake: ["Date"] });
  match = await rotatingWorld();
  await match.open(settings, characters);
  await match.ready();
  return match;
}

const duelists = () => match.hub.meta.rotating.duelists;
const lastGame = () => match.room.games.at(-1);
// The player of the current duel at place `side` of the pair gives up.
const surrender = async (seat) => {
  await match.clients[seat].session.request("surrender");
  await match.settle();
};
// Plays the duel to its end on all three clients and checks that the Worker recorded the engine's winner.
async function playOut() {
  const { game, first } = match.room;
  let finished = null;
  const watch = match.inDuel()[0];
  const engine = watch.game;
  await match.play();
  finished = engine.finished;
  expect(match.room.games.at(-1).game).toBe(game);
  expect(lastGame().winner).toBe(
    finished.player === 0 || finished.player === 1
      ? finished.player ^ first
      : 2,
  );
}
// Every client is on the duel screen of the room's current duel, holding the same state.
function expectDuel(pair) {
  expect(match.room.phase).toBe("duel");
  expect(duelists()).toEqual(pair);
  expect(match.inDuel()).toHaveLength(match.live().length);
  for (const [seat, ui] of match.clients.entries())
    if (ui.alive) expect(ui.spectating).toBe(!pair.includes(seat));
  match.expectSameState();
}

describe.skipIf(!rotatingReady())(
  "a Rotating 1v1v1 match played by three clients",
  () => {
    it("plays a cycle, drafts, plays with relics, wins and plays on", async () => {
      await started();
      // Cycle 1, every duel played to its end. Everyone goes first once.
      for (const [index, pair] of [
        [0, 1],
        [1, 2],
        [0, 2],
      ].entries()) {
        if (match.room.phase !== "duel") break;
        expectDuel(pair);
        expect(match.room.actor).toBe(index);
        await playOut();
      }
      // A player with two wins took the match; otherwise everyone drafts.
      if (match.room.phase === "decided")
        for (const seat of [0, 1, 2])
          await match.send(seat, "continue", { value: true });
      expect(match.room.phase).toBe("picking");
      for (const ui of match.clients) expect(ui.mode).toBe("picking");
      const wonBefore = [...match.room.rotating.matchesWon];

      await match.draft();
      expect(match.room.relics.every((relics) => relics.length)).toBe(true);
      match.setups.length = 0;
      await match.ready();

      // Cycle 2, with relics: both duelists and the watcher build the duel from the same relics.
      expectDuel([0, 1]);
      expect(match.setups).toHaveLength(3);
      for (const setup of match.setups)
        expect(setup.relics).toEqual(
          [match.room.first, 1 - match.room.first].map(
            (side) => match.room.relics[side],
          ),
        );
      await match.play(MIDWAY);
      await surrender(1);
      expectDuel([1, 2]);
      await match.play(MIDWAY);
      await surrender(2);
      expectDuel([0, 2]);
      await match.play(MIDWAY);
      await surrender(2);

      // Two wins for A: the match is won on all three screens.
      expect(match.room.phase).toBe("decided");
      expect(match.room.winner).toBe(0);
      for (const ui of match.clients) expect(ui.mode).toBe("decided");
      for (const seat of [0, 1, 2])
        await match.send(seat, "continue", { value: true });
      expect(match.room.phase).toBe("picking");
      await match.draft();
      await match.ready();
      expectDuel([0, 1]);
      expect(match.room.rotating.matchesWon).toEqual([
        wonBefore[0] + 1,
        wonBefore[1],
        wonBefore[2],
      ]);
      await match.play(MIDWAY);
      for (const ui of match.clients) expect(ui.errors).toEqual([]);
    }, 600_000);

    it("lets a duelist and the watcher come back in the middle of a duel", async () => {
      await started();
      await match.play(MIDWAY);
      // B closes the game, is back before their reconnect time runs out, and holds the same duel again.
      await match.close(1);
      await match.later(DROP_GRACE + 1000);
      expect(match.room.games ?? []).toEqual([]);
      await match.reopen(1);
      expectDuel([0, 1]);
      await match.play(MIDWAY);
      // The watcher leaves for a long while (under the turn time) and returns: the duel goes on without them.
      await match.close(2);
      await match.play(MIDWAY);
      await match.later(RECONNECT_TIME / 2);
      expect(match.room.games ?? []).toEqual([]);
      await match.reopen(2);
      expectDuel([0, 1]);
      await match.play(MIDWAY);
    }, 600_000);

    it("forfeits the duels of a player who is missing when they start", async () => {
      await started();
      // C, watching, closes the game. Their first duel starts without them.
      await match.close(2);
      await surrender(0);
      expect(match.room.phase).toBe("duel");
      expect(duelists()).toEqual([1, 2]);
      await match.later(DROP_GRACE + 1000);
      expect(lastGame()).toMatchObject({
        pair: [1, 2],
        winner: 0,
        reason: "Player away",
      });
      // B won both of their duels.
      expect(match.room.phase).toBe("decided");
      expect(match.room.winner).toBe(1);
      for (const seat of [0, 1])
        expect(match.clients[seat].mode).toBe("decided");
      await match.reopen(2);
      expect(match.clients[2].mode).toBe("decided");
    }, 600_000);

    it("ends a duel against a duelist who leaves for good", async () => {
      await started();
      await match.play(MIDWAY);
      // A goes and never comes back: after the reconnect time B wins, and the next duels go on.
      await match.close(0);
      await match.later(RECONNECT_TIME / 2);
      expect(match.room.games ?? []).toEqual([]);
      await match.later(DROP_GRACE + RECONNECT_TIME / 2 + 1000);
      expect(lastGame()).toMatchObject({ winner: 1, reason: "Player away" });
      expectDuel([1, 2]);
      await match.play(MIDWAY);
      await surrender(1);
      expect(duelists()).toEqual([0, 2]);
      await match.later(DROP_GRACE + 1000);
      expect(lastGame()).toMatchObject({ pair: [0, 2], winner: 1 });
      expect(match.room.winner).toBe(2);
    }, 600_000);

    it("drafts for a player who is away at the Draft Screen", async () => {
      await started();
      // One win each, so everyone drafts.
      for (const seat of [1, 2, 0]) await surrender(seat);
      expect(match.room.phase).toBe("picking");
      await match.close(0);
      await match.later(DROP_GRACE + RECONNECT_TIME + 1000);
      expect(match.room.absent).toEqual([0]);
      await match.draft();
      await match.ready([1, 2]);
      expect(match.room.game).toBe(4);
      // The absent player's first duel starts without them.
      await match.later(DROP_GRACE + 1000);
      expect(lastGame()).toMatchObject({ game: 4, reason: "Player away" });
      expectDuel([1, 2]);
    }, 600_000);

    it("ends the match for everyone when a player presses Leave between duels", async () => {
      await started();
      for (const seat of [1, 2, 0]) await surrender(seat);
      expect(match.room.phase).toBe("picking");
      await match.send(2, "leave");
      expect(match.room.phase).toBe("complete");
      expect(match.room.winner).toBeNull();
      for (const seat of [0, 1]) {
        expect(match.clients[seat].room).toBeNull();
        expect(match.clients[seat].dialogs.at(-1)).toContain(
          "Player 2 left the match",
        );
      }
    }, 600_000);

    it("ends a won match when one player does not want to play on", async () => {
      await started();
      // A wins both duels.
      for (const seat of [1, 2, 2]) await surrender(seat);
      expect(match.room.winner).toBe(0);
      await match.send(1, "continue", { value: false });
      expect(match.room.phase).toBe("complete");
      for (const ui of match.clients) expect(ui.mode).toBe("result");
    }, 600_000);
  },
);
