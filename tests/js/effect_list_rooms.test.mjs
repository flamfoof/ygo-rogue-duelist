// The "In Effect" rows reach every room seat: a real PvP, Tag and 2v2 duel builds its views.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TagDuel } from "../../android/web/src/engine/tag-duel.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const BLUE_EYES = 89631139;
const deck = () => ({ main: Array(40).fill(BLUE_EYES), extra: [] });

describe("effect rows in room views", () => {
  it.each([
    ["pvp", 1],
    ["tag", 2],
    ["team", 2],
  ])("a %s view carries them", async (mode, decksPerSide) => {
    const content = json("android/web/public/content.json");
    const duel = await new TagDuel([
      ...content.cards,
      ...content.tokenCards,
    ]).init([
      json("android/web/public/engine-data.json"),
      json("android/web/public/scripts.json"),
    ]);
    const team = () => Array.from({ length: decksPerSide }, deck);
    duel.startTag({
      teams: [team(), team()],
      lp: 8000,
      enemyLP: 8000,
      seed: 1,
      mode,
    });
    expect(duel.snapshotFor(0).tag.ui.effectRows).toEqual([]);
    expect(duel.snapshotFor(1).tag.ui.effectRows).toEqual([]);
  });
});
