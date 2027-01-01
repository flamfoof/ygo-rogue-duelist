// CPU rules from the second Dec 27 review of flags. Boards from cpu-board.mjs.
import { describe, expect, it } from "vitest";
import { I, L, M, R } from "../../android/web/src/engine/duel.js";
import {
  keepSacrifice,
  pickSacrifice,
  SACRIFICE_RELIC,
} from "../../android/web/src/ai/upkeep-guard.js";
import { board, chainPrompt, idle } from "./cpu-board.mjs";

const FACE_UP_DEFENSE = 4,
  FACE_UP_SPELL = 5,
  SET = 8;
const BATTLE_STEP = 0x10;

for (const seat of [0, 1])
  describe(`flags of Dec 27 b (seat ${seat})`, () => {
    it("knows that Gyaku-Gire Panda pierces a battle-proof monster", () => {
      const b = board(seat, { phase: BATTLE_STEP });
      const panda = b.put("Gyaku-Gire Panda", b.me, L.MZONE);
      const reaper = b.put("Spirit Reaper", b.foe, L.MZONE, {
        position: FACE_UP_DEFENSE,
      });
      const smart = b.ctx();
      expect(smart.pierce(panda)).toBe(true);
      expect(smart.attackScore(panda, reaper, { dmg: 600 })).toBeGreaterThan(0);
    });
    it("keeps Magic Cylinder for the stronger attacker on an empty field", () => {
      const b = board(seat, { player: 1 - seat, phase: BATTLE_STEP });
      const weak = b.put("Giant Germ", b.foe, L.MZONE);
      const cylinder = b.put("Magic Cylinder", b.me, L.SZONE);
      b.e.attackCard = weak;
      const value = () =>
        b.ctx(chainPrompt(seat, [cylinder])).activation(cylinder, true);
      expect(value()).toBeGreaterThan(0);
      b.put("Twin-Headed Wolf", b.foe, L.MZONE);
      b.put("Summoned Skull", b.foe, L.MZONE);
      expect(value()).toBeLessThan(0);
    });
    it("does not save a small Set FLIP monster with Waboku", () => {
      const b = board(seat, { player: 1 - seat, phase: BATTLE_STEP });
      const attacker = b.put("Mechanicalchaser", b.foe, L.MZONE);
      const waboku = b.put("Waboku", b.me, L.SZONE);
      const cat = b.put("A Cat of Ill Omen", b.me, L.MZONE, { position: SET });
      b.e.attackCard = attacker;
      b.e.attackTarget = cat;
      const value = () =>
        b.ctx(chainPrompt(seat, [waboku])).activation(waboku, true);
      expect(value()).toBeLessThan(0);
      b.e.attackTarget = b.put("Gemini Elf", b.me, L.MZONE, { position: SET });
      expect(value()).toBeGreaterThan(0);
    });
    it("turns Ultimate Offering up only with a monster it can Summon", () => {
      const b = board(seat);
      const offering = b.put("Ultimate Offering", b.me, L.SZONE);
      b.put("Judge Man", b.me, L.HAND);
      const value = () =>
        b.ctx(idle(seat, { activates: [offering] })).activation(offering);
      expect(value()).toBeLessThan(0);
      b.put("Gemini Elf", b.me, L.HAND);
      expect(value()).toBeGreaterThan(0);
    });
    it("counts a Name Changer Toon for Toon Kingdom's ATK", () => {
      const b = board(seat);
      const ox = b.put("Battle Ox", b.me, L.MZONE);
      const kingdom = { key: "toon_kingdom", effect: "fused_toon_kingdom" };
      const names = [[], []];
      b.e.aiModifiers = {
        nameChanges: names,
        statRelics: [[kingdom], [kingdom]],
      };
      const bonus = () =>
        b
          .ctx()
          .statSources(ox, b.me)
          .relics.find((x) => x.key === kingdom.key)?.atk;
      expect(bonus()).toBeUndefined();
      names[b.me] = [0x62];
      expect(bonus()).toBe(500);
    });
    it("equips Tryce only when the second attack does something", () => {
      const b = board(seat);
      const angel = b.put("Shining Angel", b.me, L.MZONE);
      const tryce = b.put(
        "Twin Swords of Flashing Light - Tryce",
        b.me,
        L.SZONE,
        {
          position: FACE_UP_SPELL,
        },
      );
      b.put("Blue-Eyes White Dragon", b.me, L.HAND);
      b.put("Mystical Elf", b.foe, L.MZONE, { position: FACE_UP_DEFENSE });
      expect(angel.attack).toBe(1400);
      expect(b.ctx(idle(seat)).activation(tryce)).toBeLessThan(0);
    });
  });

describe("Sacrifices Must Be Made with one strong monster (Discord, Dec 27)", () => {
  const END_PHASE = 0x200;
  const lone = { code: 1, attack: 2500, sequence: 0 };
  const duel = {
    phase: END_PHASE,
    player: 1,
    aiModifiers: { activeRelics: [[SACRIFICE_RELIC], []] },
    data: { 2: { level: 7 }, 3: { level: 4 } },
    query: (side, loc) => (side === 1 && loc === L.MZONE ? [lone] : []),
  };
  const idlePrompt = {
    type: M.SELECT_IDLECMD,
    player: 1,
    monster_sets: [{ code: 2 }, { code: 3 }],
    spell_sets: [],
  };
  it("Sets a spare monster that needs no Tribute before the turn ends", () => {
    const end = { type: R.SELECT_IDLECMD, action: I.TO_EP, index: null };
    expect(keepSacrifice(duel, idlePrompt, end)).toEqual({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_MONSTER_SET,
      index: 1,
    });
  });
  it("sends a Set Spell or Trap to the GY, not the monster", () => {
    const prompt = {
      type: M.SELECT_CARD,
      player: 1,
      min: 1,
      max: 1,
      selects: [
        { controller: 1, location: L.MZONE, sequence: 0 },
        { controller: 1, location: L.SZONE, sequence: 0 },
      ],
    };
    const SPARE_SPELL = 400;
    const rate = (c) => c.attack ?? SPARE_SPELL;
    const pick = pickSacrifice(duel, prompt, null, rate);
    expect(pick.indicies).toEqual([1]);
  });
});

describe("Boss Monster and Magical Dimension", () => {
  // Boss Monster only protects the player (seat 0) from the CPU (seat 1).
  it("destroys their Level 7 monster: the pick at resolution is no target", () => {
    const b = board(1);
    b.e.aiModifiers = { activeRelics: [["boss_monster"], []] };
    const mine = b.put("Dark Magician", b.me, L.MZONE);
    const theirs = b.put("Red-Eyes Black Dragon", b.foe, L.MZONE);
    const score = (c) =>
      b.ctx().targetScore("Magical Dimension", c, { cands: [mine, theirs] });
    b.e.effect = { code: 28553439, player: b.me };
    expect(score(theirs)).toBeLessThan(score(mine));
    b.e.resolvingChain = 28553439;
    expect(score(theirs)).toBeGreaterThan(score(mine));
  });
});
