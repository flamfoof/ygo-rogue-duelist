// Final Countdown in a three- or four-player Tag duel (long-countdown.js): 30 or 40 turns, also through the Time Limit
// curse, while a two-player duel keeps the printed 20.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TagDuel } from "../../android/web/src/engine/tag-duel.js";
import { finalCountdownChips } from "../../android/web/src/duel/final-countdown-chips.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const FINAL_COUNTDOWN = 95308449;
const DECK_SIZE = 60; // enough to draw through 30 turns
const MAX_ANSWERS = 3000;
// The curse's script in short (approved_relic_effects.time_limit): the opponent's Final Countdown applies unchained.
const TIME_LIMIT = `do local done=false
local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_DRAW)
e:SetOperation(function() if done or Duel.GetTurnPlayer()~=1 then return end done=true
 local c=Duel.CreateToken(1,${FINAL_COUNTDOWN}) local s=c${FINAL_COUNTDOWN}
 s.activate({GetHandler=function() return c end},1,nil,0,0,nil,0,1) end)
Duel.RegisterEffect(e,0) end`;

const content = json("android/web/public/content.json");
const resources = () => [
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
];

// Plays a duel under the curse to its end with automatic answers, and returns the last turn.
async function lastTurn(teamSize) {
  const duel = await new TagDuel([
      ...content.cards,
      ...content.tokenCards,
    ]).init(resources()),
    monster = content.cards.find((card) => card.name === "Mystical Elf").id,
    team = Array.from({ length: teamSize }, () => ({
      main: Array(DECK_SIZE).fill(monster),
      extra: [],
    }));
  duel.startTag({
    teams: [team, team],
    lp: 1_000_000,
    enemyLP: 1_000_000,
    seed: 5,
    passives: TIME_LIMIT,
  });
  for (let i = 0; i < MAX_ANSWERS && !duel.finished; i++) {
    const { player } = duel.pending,
      seat = duel.activeSeats[player],
      response = duel.auto();
    if (player === 0) duel.respondFor(seat, duel.responseNumber, response);
    else duel.respond(response);
  }
  expect(duel.errors).toEqual([]);
  expect(duel.finished.player).toBe(1);
  return duel.turn;
}

describe("Final Countdown in Tag", () => {
  // The curse applies on turn 2, which counts as the first of its turns.
  it("ends a three-player duel after 30 turns", async () => {
    expect(await lastTurn(3)).toBe(31);
  });

  it("ends a four-player duel after 40 turns", async () => {
    expect(await lastTurn(4)).toBe(41);
  });

  it("keeps the printed 20 turns for two players", async () => {
    expect(await lastTurn(2)).toBe(21);
  });

  it("shows a long countdown in red, with the reason", () => {
    const running = [{ player: 1, turn: 2 }];
    expect(finalCountdownChips(running, 2, 30)).toContain("enemy long");
    expect(finalCountdownChips(running, 2, 30)).toContain(
      "30 turns left · 30 turns with three players",
    );
    expect(finalCountdownChips(running, 2, 40)).toContain(
      "40 turns left · 40 turns with four players",
    );
    expect(finalCountdownChips(running, 2)).not.toContain("long");
    expect(finalCountdownChips([], 2, 30)).toBe("");
  });
});
