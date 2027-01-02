// Three- and four-player Tag on the published duel core: every duelist, each with their own Deck, takes turns in the
// decided order, and a second engine that replays the answers stays in step.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { L } from "../../android/web/src/engine/duel.js";
import { TagDuel, tagFights } from "../../android/web/src/engine/tag-duel.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const DECK_SIZE = 40;
const MAX_ANSWERS = 3000;
// One monster for each duelist, so a hand shows whose it is.
const MONSTERS = [
  ["Battle Ox", "Mystical Elf", "Petit Dragon", "Silver Fang"],
  [
    "Giant Soldier of Stone",
    "Hitotsu-Me Giant",
    "Feral Imp",
    "Celtic Guardian",
  ],
];

const content = json("android/web/public/content.json");
const resources = () => [
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
];
const newDuel = () =>
  new TagDuel([...content.cards, ...content.tokenCards]).init(resources());
const codeOf = (name) => content.cards.find((card) => card.name === name).id;

// Who fights whom, turn by turn, until every duelist has had a turn.
const ROUNDS = {
  3: [
    "P1 v AI 1",
    "AI 2 v P1",
    "P2 v AI 2",
    "AI 3 v P2",
    "P3 v AI 3",
    "AI 1 v P3",
  ],
  4: [
    "P1 v AI 1",
    "AI 2 v P1",
    "P2 v AI 2",
    "AI 3 v P2",
    "P3 v AI 3",
    "AI 4 v P3",
    "P4 v AI 4",
    "AI 1 v P4",
  ],
};

describe.each([3, 4])("a Tag duel of %i a side", (size) => {
  it("rotates every duelist and replays in step", async () => {
    const codes = MONSTERS.map((side) => side.slice(0, size).map(codeOf)),
      round = ROUNDS[size],
      turns = 2 * round.length + 2; // two rounds and the start of the third
    const config = {
      teams: codes.map((side) =>
        side.map((code) => ({ main: Array(DECK_SIZE).fill(code), extra: [] })),
      ),
      lp: 60000,
      enemyLP: 60000,
      seed: 17,
      names: ["P", "AI "].map((prefix) =>
        codes[0].map((_, seat) => prefix + (seat + 1)),
      ),
    };
    const [host, guest] = [await newDuel(), await newDuel()];
    host.startTag(config);
    guest.startTag(config);
    const fights = [];
    for (let i = 0; i < MAX_ANSWERS && host.turn < turns; i++) {
      const { player } = host.pending,
        seat = host.activeSeats[player];
      if (fights.length < host.turn) {
        const { current } = tagFights({
          activeSeats: host.activeSeats,
          teamSize: size,
          turnPlayer: host.player,
        });
        fights.push(
          current.map(({ side, seat }) => config.names[side][seat]).join(" v "),
        );
      }
      for (const card of host.query(player, L.HAND).filter(Boolean))
        expect(card.code).toBe(codes[player][seat]);
      const response = host.auto();
      for (const duel of [host, guest])
        if (player === 0)
          duel.respondFor(seat, duel.responseNumber, structuredClone(response));
        else duel.respond(structuredClone(response));
      expect(guest.checksum()).toBe(host.checksum());
    }
    expect(fights).toEqual(
      Array.from({ length: fights.length }, (_, i) => round[i % round.length]),
    );
    expect(fights.length).toBeGreaterThan(round.length * 2);
    expect(host.errors).toEqual([]);
  });
});
