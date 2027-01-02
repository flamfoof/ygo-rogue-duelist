// Additional Field Spaces (extra-zones.js): Tag duels with one to three added columns. Both sides fill every zone they
// have, a second engine stays in step, and no card script fails.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { OcgDuelMode as D } from "../../android/web/vendor/package/dist/index.js";
import { L, M } from "../../android/web/src/engine/duel.js";
import {
  columnSlots,
  withoutDrawnZones,
  withoutSharedZones,
} from "../../android/web/src/engine/extra-zones.js";
import { TagDuel } from "../../android/web/src/engine/tag-duel.js";
import { engineBuilt, loadEngine } from "./onslaught-engine.mjs";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (file) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const MAX_ANSWERS = 1500;
const TURNS = 40;
const TEAM = 2;
// Nothing here destroys or Tributes, so the field only fills up.
const DECK = Array(20)
  .fill(["Mystical Elf", "Trap Hole", "Burning Land"])
  .flat();

const content = json("android/web/public/content.json");
const resources = [
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
];
const codeOf = (name) => content.cards.find((card) => card.name === name).id;

async function newDuel(extraZones) {
  const duel = await new TagDuel([
    ...content.cards,
    ...content.tokenCards,
  ]).init(resources);
  ({ core: duel.core } = await loadEngine());
  const deck = { main: DECK.map(codeOf), extra: [] };
  duel.startTag({
    teams: [0, 1].map(() => Array(TEAM).fill(deck)),
    lp: 60000,
    enemyLP: 60000,
    seed: 5,
    extraZones,
  });
  return duel;
}

// Sets everything it can, each card in the free zone furthest to the right.
function fillingAnswer(duel) {
  const prompt = duel.pending,
    choices = duel.choices(prompt);
  if (prompt.type === M.SELECT_PLACE) return choices.at(-1).response;
  const set = choices.find(({ label }) => /^Set\b/.test(label));
  return set?.response ?? duel.auto();
}

// A mod may ask for Extra Monster Zones, which use the slots of the added columns.
it("leaves a mod's Extra Monster Zones out of duels with added columns", () => {
  const OTHER_FLAG = 1n,
    created = [];
  const core = withoutSharedZones({
    createDuel: (options) => created.push(options.flags),
  });
  core.createDuel({
    flags: OTHER_FLAG | BigInt(D.EMZONE) | BigInt(D.FSX_MMZONE),
  });
  expect(created).toEqual([OTHER_FLAG]);
  const ui = { logs: [], rdTagField: { locked: [0, 0] } };
  expect(withoutDrawnZones(ui, 1).rdTagField).toBeNull();
  expect(withoutDrawnZones(ui, 0)).toBe(ui);
});

it.runIf(engineBuilt()).each([1, 2, 3])(
  "plays with %i added columns",
  async (extraZones) => {
    const [host, guest] = [
        await newDuel(extraZones),
        await newDuel(extraZones),
      ],
      used = [0, 1].map(() => ({ [L.MZONE]: new Set(), [L.SZONE]: new Set() }));
    for (let i = 0; i < MAX_ANSWERS && host.turn < TURNS; i++) {
      const response = fillingAnswer(host);
      for (const duel of [host, guest]) duel.respond(structuredClone(response));
      expect(guest.checksum()).toBe(host.checksum());
      for (const player of [0, 1])
        for (const location of [L.MZONE, L.SZONE])
          for (const card of host.query(player, location))
            if (card) used[player][location].add(card.sequence);
    }
    expect(host.errors).toEqual([]);
    for (const side of used)
      for (const location of [L.MZONE, L.SZONE])
        expect([...side[location]].sort()).toEqual(
          columnSlots(location, extraZones),
        );
  },
);
