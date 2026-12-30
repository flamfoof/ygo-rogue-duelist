// Spectators never learn hidden hand cards from the draw and partner swap animations (user, 2026-12-30). Real Draft duels,
// 1v1 and 2v2, run in the engine for a few turns; only a Tag Duel's spectator may see the hand it shows anyway.
import fs from "node:fs";
import { expect, it } from "vitest";
import { M, R, I } from "../../android/web/src/engine/duel.js";
import { TagDuel } from "../../android/web/src/engine/tag-duel.js";

const json = (name) =>
  JSON.parse(
    fs.readFileSync(
      new URL(`../../android/web/public/${name}`, import.meta.url),
      "utf8",
    ),
  );
const meta = json("content.json");
const ELF = meta.cards.find((card) => card.name === "Mystical Elf").id;
const DECK = { main: Array(40).fill(ELF), extra: [] };
const TURNS = 6;
const MAX_ANSWERS = 200;

const duel = await new TagDuel([
  ...meta.cards,
  ...(meta.tokenCards || []),
]).init([json("engine-data.json"), json("scripts.json")]);

/** Ends every turn at once and returns the cues of the first `TURNS` turns. */
function play(mode) {
  const team = Array(mode === "pvp" ? 1 : 2).fill(DECK);
  duel.startTag({
    teams: [team, team],
    lp: 8000,
    enemyLP: 8000,
    seed: 7,
    mode,
  });
  for (let i = 0; i < MAX_ANSWERS && duel.turn < TURNS; i++) {
    const message = duel.pending;
    if (!message) break;
    duel.respond(
      message.type === M.SELECT_IDLECMD
        ? { type: R.SELECT_IDLECMD, action: I.TO_EP, index: null }
        : duel.auto(message),
    );
  }
  return duel.visuals.splice(0);
}
const known = (cues) =>
  cues.filter((cue) => cue.codes?.some(Boolean)).map((cue) => cue.kind);

it.each([
  ["pvp", ["draw"]],
  ["team", ["draw", "tag"]],
])("a Draft spectator learns no drawn card (%s)", (mode, kinds) => {
  const cues = play(mode);
  // The engine itself knows the cards, so this duel would show a leak.
  expect(known(cues)).toEqual(expect.arrayContaining(kinds));
  const seen = duel.spectatorCues(cues);
  expect(known(seen)).toEqual([]);
  expect(seen.filter((cue) => cue.kind === "draw").length).toBeGreaterThan(1);
  for (const side of duel.spectatorSnapshot().players)
    expect(side.hand.every((card) => !card?.code)).toBe(true);
});

it("a Tag Duel spectator still sees the partners' draws and swaps", () => {
  const cues = play("tag");
  expect(known(duel.spectatorCues(cues, { hands: true }))).toEqual(known(cues));
});
