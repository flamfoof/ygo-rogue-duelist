// CPU fixes from the review of 1,000 player decks (Dec 31): the CPU played each deck on the player's side.
//   runtime/ai/node.exe node_modules/vitest/vitest.mjs run tests/js/player_decks_dec31.test.mjs
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { I, L, M, MobileDuel } from "../../android/web/src/engine/duel.js";
import {
  noteSpecialSummon,
  withoutFailedSummons,
} from "../../android/web/src/ai/failed-summons.js";
import { humanRule } from "../../android/web/src/ai/human-rules.js";
import { board, chainPrompt, id, idle, link } from "./cpu-board.mjs";

const SEATS = [0, 1];
const DEFENSE = 4;
// Attack scores at or below this mean "never" (smart_policy.js VETO_LINE).
const VETO = -99999;
const MAIN1 = 4,
  BATTLE = 8;

describe.each(SEATS)("seat %i", (seat) => {
  it("does not offer a Special Summon again while it keeps failing", () => {
    const { e, put, me } = board(seat);
    const chaos = put("Magician of Black Chaos", me, L.HAND);
    const other = put("Gigantes", me, L.HAND);
    const offered = [chaos, other];
    expect(withoutFailedSummons(e, me, offered, L)).toBe(null);
    noteSpecialSummon(e, me, chaos.code, L);
    expect(withoutFailedSummons(e, me, offered, L)).toEqual([1]);
    // Another summon that fails too does not bring the first one back.
    noteSpecialSummon(e, me, other.code, L);
    expect(withoutFailedSummons(e, me, offered, L)).toEqual([]);
    // Something changed on our side: both may be tried again.
    noteSpecialSummon(e, me, 0, L);
    put("Kuriboh", me, L.MZONE);
    expect(withoutFailedSummons(e, me, offered, L)).toBe(null);
  });

  it("pays with a monster on the field when all five zones are full", () => {
    const { e, put, me } = board(seat);
    const inHand = ["Gemini Elf", "Dark Blade"].map((n) => put(n, me, L.HAND));
    const onField = Array.from({ length: 5 }, () =>
      put("Blue-Eyes White Dragon", me, L.MZONE),
    );
    const selects = [...inHand, ...onField];
    const prompt = {
      type: M.SELECT_SUM,
      player: me,
      selects: selects.map((c) => ({ ...c, amount: c.level })),
      selects_must: [],
      amount: 8,
      min: 1,
      max: 99,
      select_max: 0,
    };
    const picked = e.auto(prompt).indicies.map((i) => selects[i]);
    expect(picked.some((c) => c.location === L.MZONE)).toBe(true);
  });

  it("cannot attack the weakest monster behind The Seal of Orichalcos", () => {
    const { put, me, foe, ctx } = board(seat, { phase: BATTLE });
    put("Dark Blade", me, L.MZONE);
    const weak = put("Kuriboh", foe, L.MZONE);
    const strong = put("Summoned Skull", foe, L.MZONE);
    expect(ctx(idle(me)).attackLocked(weak)).toBe(false);
    put("The Seal of Orichalcos", foe, L.SZONE, { position: 5, sequence: 5 });
    expect(ctx(idle(me)).attackLocked(weak)).toBe(true);
    expect(ctx(idle(me)).attackLocked(strong)).toBe(false);
    strong.position = DEFENSE;
    expect(ctx(idle(me)).attackLocked(weak)).toBe(false);
  });

  it("Phoenix Wing Wind Blast leaves a card Dust Tornado already destroys", () => {
    const { e, put, me, foe, ctx } = board(seat, { phase: MAIN1 });
    put("Kuriboh", me, L.HAND);
    const blast = put("Phoenix Wing Wind Blast", me, L.SZONE);
    const tornado = put("Dust Tornado", me, L.SZONE, { position: 5 });
    const cannon = put("Wave-Motion Cannon", foe, L.SZONE, { position: 5 });
    const prompt = chainPrompt(me, [blast]);
    expect(ctx(prompt).activation(blast, true)).toBeGreaterThan(0);
    e.activeChain = [link(tornado, me, [cannon])];
    expect(ctx(prompt).activation(blast, true)).toBe(-1);
  });

  it.each(["Altar for Tribute", "Mystik Wok"])(
    "%s gives up a monster only when it is lost anyway",
    (name) => {
      const { e, put, me, foe, ctx } = board(seat, {
        lp: [7000, 7000],
        player: 1 - seat,
      });
      const altar = put(name, me, L.SZONE);
      const mage = put("Chaos Command Magician", me, L.MZONE);
      const prompt = chainPrompt(me, [altar]);
      expect(ctx(prompt).activation(altar, true)).toBe(-1);
      const fissure = put("Tribute to the Doomed", foe, L.SZONE);
      e.activeChain = [link(fissure, foe, [mage])];
      expect(ctx(prompt).activation(altar, true)).toBeGreaterThan(0);
    },
  );

  // The CPU's Main Phase 1 answer with `hand` against `enemy`: [action, card name], with `rule` on for this seat only.
  const mainPhase = (rule, { hand, enemy = [], turn = 5, on = true }) => {
    const { e, put, me, foe } = board(seat, { turn });
    e.cpuReviewRules = { [rule]: SEATS.map((s) => on && s === seat) };
    const cards = hand.map((name) => put(name, me, L.HAND));
    enemy.forEach((name) => put(name, foe, L.MZONE));
    const { action, index } = e.auto(
      idle(me, { summons: cards, monster_sets: cards, to_bp: turn > 1 }),
    );
    return [action, hand[index]];
  };

  it("Sets Man-Eater Bug before an attacker that beats nothing", () => {
    const hand = ["Gemini Elf", "Man-Eater Bug"];
    const strong = { hand, enemy: ["Summoned Skull"] };
    expect(mainPhase("flipFirst", strong)).toEqual([
      I.SELECT_MONSTER_SET,
      "Man-Eater Bug",
    ]);
    // Their monster is beaten by the attacker: it is Summoned as before.
    expect(
      mainPhase("flipFirst", { hand, enemy: ["Mystical Elf", "Kuriboh"] }),
    ).toEqual(
      mainPhase("flipFirst", {
        hand,
        enemy: ["Mystical Elf", "Kuriboh"],
        on: false,
      }),
    );
  });

  it("attacks into Set cards with the monster Magic Cylinder cannot turn into a loss", () => {
    const { e, put, me, foe, ctx } = board(seat, {
      phase: BATTLE,
      lp: seat ? [8000, 2000] : [2000, 8000],
    });
    e.cpuReviewRules = { safeAttacker: SEATS.map((s) => s === seat) };
    const big = put("Summoned Skull", me, L.MZONE);
    const small = put("Gemini Elf", me, L.MZONE);
    const target = put("Kuriboh", foe, L.MZONE);
    const score = (attacker) =>
      ctx(idle(me)).attackScore(attacker, target, { dmg: 500 });
    expect(score(big)).toBeGreaterThan(VETO);
    put("Magic Cylinder", foe, L.SZONE);
    expect(score(big)).toBeLessThanOrEqual(VETO);
    expect(score(small)).toBeGreaterThan(VETO);
  });
});

it("the rules measured on player decks are on for the player's seat only", () => {
  for (const name of ["flipFirst", "reaperDirect", "safeAttacker"])
    expect(SEATS.map((s) => humanRule({}, s, name))).toEqual([true, false]);
  expect(SEATS.map((s) => humanRule({}, s, "bluffSet"))).toEqual([true, true]);
});

it("a new duel starts without the last duel's CPU memory", async () => {
  const json = (file) =>
    JSON.parse(
      fs.readFileSync(
        new URL(`../../android/web/public/${file}`, import.meta.url),
        "utf8",
      ),
    );
  const duel = await new MobileDuel(json("content.json").cards).init([
    json("engine-data.json"),
    json("scripts.json"),
  ]);
  const deck = Array.from({ length: 40 }, () => id("Kuriboh"));
  const start = () => duel.start(deck, deck, 8000, 8000, 5, 5, [], [], "");
  start();
  Object.assign(duel, {
    lastIdle: { player: 0, turn: 1 },
    lastTurnedSet: { code: 1 },
    summonTributes: 2,
    specialTry: { p: 0, code: 1 },
    spiritUpTurn: new Map([["0:0", 1]]),
  });
  start();
  expect(duel.lastIdle).toBe(null);
  expect(duel.lastTurnedSet).toBe(null);
  expect(duel.summonTributes).toBe(0);
  expect(duel.specialTry).toBe(null);
  expect(duel.spiritUpTurn.size).toBe(0);
});
