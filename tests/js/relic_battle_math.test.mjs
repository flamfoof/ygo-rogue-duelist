// The CPU's battle and damage forecasts with relics and curses in play, for both seats (relic-damage.js, smart_policy.js
// battleOutcome). Every number here was compared with the real duel core over replayed duels.
import { describe, expect, it } from "vitest";
import {
  attacksBurn,
  battleHit,
  battlesReversed,
  effectHit,
  healShare,
} from "../../android/web/src/ai/relic-damage.js";
import { L, M } from "../../android/web/src/engine/engine.js";
import { planBattle } from "../../android/web/src/ai/battle-planner.js";
import { board, side } from "./cpu-board.mjs";

const PHASE_BATTLE = 0x8;
const DEFENSE = 0x4;
const mods = (relics, curses = [], challengeLevel = 0) => ({
  activeRelics: relics,
  activeCurses: curses,
  challengeLevel,
});

describe("damage a relic changes", () => {
  it("raises or halves battle damage for the right player", () => {
    expect(battleHit(mods([[], []]), 1000, 1)).toBe(1000);
    // Duelist's Wager raises it for both players, whoever owns it.
    expect(battleHit(mods([["cursed_duelists_wager"], []]), 1000, 1)).toBe(
      1500,
    );
    expect(battleHit(mods([["cursed_duelists_wager"], []]), 1000, 0)).toBe(
      1500,
    );
    // Defense Proficiency halves the owner's own damage and what its opponent takes in battle.
    const defence = mods([["cursed_defense_proficiency"], []]);
    expect(battleHit(defence, 1000, 0)).toBe(500);
    expect(battleHit(defence, 1000, 1)).toBe(500);
  });
  it("cuts effect damage only for the relic's owner", () => {
    const ward = mods([["retribution_ward"], []]);
    expect(effectHit(ward, 1000, 0)).toBe(600);
    expect(effectHit(ward, 1000, 1)).toBe(1000);
  });
  it("knows who cannot gain LP", () => {
    expect(healShare(mods([[], []]), 0)).toBe(1);
    const zombie = mods([["cursed_zombies_bargain"], []]);
    expect(healShare(zombie, 0)).toBe(0);
    expect(healShare(zombie, 1)).toBe(1);
  });
  it("sees Kamikaze Attack on its owner only and Reversed Duel on both", () => {
    const kamikaze = mods([["cursed_kamikaze_attack"], []]);
    expect(attacksBurn(kamikaze, 0)).toBe(true);
    expect(attacksBurn(kamikaze, 1)).toBe(false);
    expect(battlesReversed(mods([["cursed_reversed_duel"], []]))).toBe(true);
    expect(battlesReversed(mods([[], ["cursed_reversed_duel"]]))).toBe(true);
  });
});

for (const seat of [0, 1])
  describe(`battle forecast, CPU on seat ${seat}`, () => {
    const setup = (mine, theirs = []) =>
      board(seat, { phase: PHASE_BATTLE, relics: side(seat, mine, theirs) });
    const fight = (b) => {
      const attacker = b.put("Vorse Raider", b.me, L.MZONE), // 1900
        target = b.put("Gemini Elf", b.foe, L.MZONE, { attack: 1500 });
      return b.ctx().battleOutcome(attacker, target);
    };
    it("is the ATK difference with no relic", () => {
      expect(fight(setup([]))).toEqual({ dealt: 400, taken: 0 });
    });
    it("gives the damage to the other player under Reversed Duel", () => {
      expect(fight(setup(["cursed_reversed_duel"]))).toEqual({
        dealt: 0,
        taken: 400,
      });
    });
    it("burns for the attacker's ATK under our Kamikaze Attack", () => {
      expect(fight(setup(["cursed_kamikaze_attack"]))).toEqual({
        dealt: 1900,
        taken: 0,
      });
      expect(fight(setup([], ["cursed_kamikaze_attack"])).dealt).toBe(400);
    });
    it("strikes with DEF from Defense Position under Labyrinth Bastion", () => {
      const b = setup(["labyrinth_bastion"]);
      const wall = b.put("Giant Soldier of Stone", b.me, L.MZONE, {
        position: DEFENSE,
      }); // 2000 DEF
      const target = b.put("Gemini Elf", b.foe, L.MZONE, { attack: 1500 });
      expect(b.ctx().battleOutcome(wall, target).dealt).toBe(500);
    });
    it("never counts a direct attack under our Anime Rule #2", () => {
      const b = setup(["cursed_anime_rule_2"]);
      b.put("Vorse Raider", b.me, L.MZONE);
      expect(b.ctx().planDamage()).toBe(0);
      const free = setup([]);
      free.put("Vorse Raider", free.me, L.MZONE);
      expect(free.ctx().planDamage()).toBe(1900);
    });
    it("counts Berserker's Pact's extra attack", () => {
      const b = setup(["cursed_berserkers_pact"]);
      b.put("Vorse Raider", b.me, L.MZONE);
      expect(b.ctx().planDamage()).toBe(3800);
    });
    it("wins with every Kamikaze burn together, strongest first", () => {
      const b = setup(["cursed_kamikaze_attack"]);
      b.e.lp[b.foe] = 3400;
      b.put("Giant Rat", b.me, L.MZONE); // 1400
      b.put("Summoned Skull", b.me, L.MZONE); // 2500
      b.put("Blue-Eyes White Dragon", b.foe, L.MZONE);
      const prompt = {
        type: M.SELECT_BATTLECMD,
        player: b.me,
        attacks: [0, 1].map((sequence) => ({ sequence, location: L.MZONE })),
      };
      const plan = planBattle(b.e, b.me, L, prompt, b.ctx(prompt));
      expect(plan).toMatchObject({ lethal: true, attacker: 1 });
    });
  });
