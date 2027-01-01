// The screen's view of a three-player duel: what each seat is shown, and that two clients stay together through
// turns, answers and players leaving. Skipped when the engine has not been built.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import createCore from "../../android/web/vendor/package/dist/index.js";
import { OnslaughtView } from "../../android/web/src/onslaught/onslaught-view.js";
import {
  ENGINE_WASM,
  engineBuilt,
  randomAnswer,
  randomSource,
  shuffled,
} from "./onslaught-engine.mjs";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const SEATS = [0, 1, 2];
const DUELS = 12;
const MAX_STEPS = 600;
const LEAVE_CHANCE = 0.005;
const DECK_SIZE = 40;
// The character each seat plays, by game seat.
const FACES = [7, 3, 11];
const NAMES = ["Yugi", "Kaiba", "Joey"];

const content = engineBuilt() ? json("android/web/public/content.json") : null;
const data = () => [
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
];

async function clientsFor(seed, order, names = NAMES) {
  const clients = [];
  for (let i = 0; i < 2; i++) {
    const core = await createCore({
      sync: true,
      wasmBinary: fs.readFileSync(ENGINE_WASM),
    });
    const view = new OnslaughtView([
      ...content.cards,
      ...content.tokenCards,
    ]).initOnslaught(core, data());
    const random = randomSource(seed);
    const pool = content.cards
      .filter((card) => !(card.data.type & 64))
      .map((card) => card.id);
    view.startOnslaught({
      decks: SEATS.map(() => ({
        main: shuffled(pool, random).slice(0, DECK_SIZE),
        extra: [],
      })),
      names,
      faces: FACES,
      reader: (seed + i) % SEATS.length,
      seed,
      order,
    });
    clients.push(view);
  }
  return clients;
}

const codes = (cards) => cards.filter(Boolean).map((card) => card.code);

// What a seat sitting out or knocked out may never be sent.
function expectNothingHidden(state) {
  expect(state.pending).toBeNull();
  for (const side of state.players) {
    expect(codes(side.hand).filter(Boolean)).toEqual([]);
    for (const card of [...side.monsters, ...side.spells, ...side.banished])
      if (card && !(card.position & 5)) expect(card.code || 0).toBe(0);
    expect(side.deckCards).toBeUndefined();
    expect(side.extraCards).toBeUndefined();
  }
}

function checkViews(view) {
  const { game } = view.duel;
  for (const seat of SEATS) {
    const state = view.snapshotFor(seat);
    const table = state.tag.onslaught;
    expect(table.seat).toBe(seat);
    if (view.boardSide(seat) === null) expectNothingHidden(state);
    else {
      // Their own side is player 0.
      expect(state.tag.names[0]).toEqual([table.names[seat]]);
      expect(state.tag.faces[0]).toEqual([FACES[seat]]);
      expect(state.lp[0]).toBe(
        game.result ? state.lp[0] : table.lifePoints[seat],
      );
      expect(!!state.pending).toBe(view.actorSeat === seat);
    }
  }
}

// The cues of a turn that only began.
const TURN_START = ["turn", "phase", "draw"];

// What a screen plays after a step. Each part but the last ends on the board of the turn's new players, before they
// drew; the turn itself plays in the next part. Returns how often the players changed.
function checkScenes(view) {
  const parts = view.takeScenes();
  for (const [i, { board }] of parts.slice(0, -1).entries()) {
    const { sides, turn } = board.tag.onslaught;
    expect(board.pending).toBeNull();
    expect(board.finished).toBeNull();
    expect(board.turn).toBe(turn);
    expect(board.tag.names.flat().sort()).toEqual(
      sides.map((seat) => NAMES[seat]).sort(),
    );
    if (board.tag.spectator) expectNothingHidden(board);
    const { cues, board: after } = parts[i + 1];
    expect(cues[0].kind).toBe("turn");
    const draw = cues.find((cue) => cue.kind === "draw");
    if (!draw || !cues.every((cue) => TURN_START.includes(cue.kind))) continue;
    const hand = ({ players }) => players[draw.to.controller].hand.length;
    expect(hand(after)).toBe(hand(board) + draw.count);
  }
  expect(parts.at(-1).board).toEqual(view.snapshotFor(view.reader));
  return parts.length - 1;
}

// The seat sitting out on turn 1: where a player who is missing when the duel starts is put (onslaught-room.mjs).
const FORFEIT_SEAT = 2;
const FORFEIT_DUELS = 4;

describe.skipIf(!content)("the three-player duel view", () => {
  it("keeps two clients together when a duel starts with a seat forfeited", async () => {
    let turns = 0;
    for (let seed = 1; seed <= FORFEIT_DUELS; seed++) {
      const clients = await clientsFor(seed, seed % 2 ? "pairs" : "circle");
      const [view, other] = clients;
      clients.forEach((client) => client.leave(FORFEIT_SEAT));
      const random = randomSource(seed * 103);
      for (let step = 0; step < MAX_STEPS && !view.finished; step++) {
        expect(view.checksum()).toBe(other.checksum());
        checkViews(view);
        expect(view.duel.game.fight).not.toContain(FORFEIT_SEAT);
        const seat = view.actorSeat;
        expect(seat).not.toBeNull();
        expect(seat).not.toBe(FORFEIT_SEAT);
        const answer = randomAnswer(
          view.snapshotFor(seat).pending,
          random,
          view.data,
        );
        const before = view.responseNumber;
        for (const client of clients)
          try {
            client.respondFor(seat, before, answer);
          } catch {}
      }
      turns += view.duel.game.turn;
      expect(view.duel.errors.filter((e) => !e.includes("c50122883"))).toEqual(
        [],
      );
    }
    expect(turns).toBeGreaterThan(FORFEIT_DUELS * 5);
  }, 600000);

  it("shows each seat its own side and two clients the same duel", async () => {
    let turns = 0;
    let left = 0;
    let changes = 0;
    for (let seed = 1; seed <= DUELS; seed++) {
      const clients = await clientsFor(seed, seed % 2 ? "pairs" : "circle");
      const [view, other] = clients;
      const random = randomSource(seed * 101);
      for (let step = 0; step < MAX_STEPS && !view.finished; step++) {
        expect(view.checksum()).toBe(other.checksum());
        checkViews(view);
        for (const client of clients) changes += checkScenes(client);
        if (random() < LEAVE_CHANCE) {
          const alive = SEATS.filter((s) => view.duel.game.alive[s]);
          const seat = alive[Math.floor(random() * alive.length)];
          clients.forEach((client) => client.leave(seat));
          left++;
          continue;
        }
        const seat = view.actorSeat;
        expect(seat).not.toBeNull();
        expect(view.duel.game.alive[seat]).toBe(true);
        // Answered in the asker's own view, as a client sends it.
        const asked = view.snapshotFor(seat).pending;
        const answer = randomAnswer(asked, random, view.data);
        const before = view.responseNumber;
        const replies = clients.map((client) => {
          try {
            client.respondFor(seat, before, answer);
            return "taken";
          } catch (error) {
            return error.message;
          }
        });
        expect(replies[1]).toBe(replies[0]);
      }
      turns += view.duel.game.turn;
      expect(view.duel.errors.filter((e) => !e.includes("c50122883"))).toEqual(
        [],
      );
    }
    expect(turns).toBeGreaterThan(DUELS * 5);
    expect(left).toBeGreaterThan(0);
    // Two clients, and the players change about every second turn until one is out.
    expect(changes).toBeGreaterThan(turns / 2);
  }, 600000);
});

it.skipIf(!engineBuilt())(
  "adds seat numbers to turn banners for duplicate nicknames",
  async () => {
    const clients = await clientsFor(1, "pairs", ["Joey", "Joey", "Seto"]);
    for (const client of clients) {
      const scenes = client.takeScenes();
      const turn = scenes
        .flatMap(({ cues }) => cues)
        .find((c) => c.kind === "turn");
      expect(turn?.turnName).toBe("Joey (P1)");
    }
  },
);
