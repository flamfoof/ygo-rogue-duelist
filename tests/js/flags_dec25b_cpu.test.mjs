// Review Dec 25 (b): CPU misplays from the flags and Discord after v0.2.68. Hand-built boards (cpu-board.mjs) ask the CPU
// policy directly, each fix with a control case. Code carries "review Dec 25b".
//   14 (09145921) Royal Decree chained onto our own Waboku.     15 (db1e46cf) Order to Charge hit the weaker attacker.
//   10 (Discord)  a second Half or Nothing on the same chain (a guard: activation's duplicate check already refuses it).   16 (893e9d86, e7d32db3) Normal Summon into a forced loss.
//   19 (d3d749ac) Bottomless Trap Hole answered the weaker of two Summons (engine: chainSummonGroup).
import { describe, expect, it } from "vitest";
import { M, L } from "../../android/web/src/engine/duel.js";
import { board, chainPrompt, idle, link, side } from "./cpu-board.mjs";

const PHASE_MAIN1 = 4;
const PHASE_BATTLE = 8;
const ROYAL_DECREE_SCORE = 65;

for (const seat of [0, 1]) {
  describe(`review Dec 25b CPU (seat ${seat})`, () => {
    it("14: Royal Decree is not chained over our own live Trap", () => {
      const make = (ourTrap) => {
        const b = board(seat, { player: 1 - seat }),
          { put, me, foe, e } = b;
        const decree = put("Royal Decree", me, L.SZONE, { sequence: 0 });
        put("Mirror Force", foe, L.SZONE, { sequence: 0 });
        put("Trap Hole", foe, L.SZONE, { sequence: 1 });
        const theirs = put(
          ourTrap ? "Dark Magic Attack" : "Magic Cylinder",
          foe,
          L.SZONE,
          { sequence: 2 },
        );
        e.activeChain = [link(theirs, foe)];
        if (ourTrap) {
          const waboku = put("Waboku", me, L.SZONE, { sequence: 1 });
          e.activeChain.push(link(waboku, me));
        }
        return b.ctx(chainPrompt(me, [decree])).activation(decree, true);
      };
      expect(make(true)).toBeLessThan(0);
      expect(make(false)).toBe(ROYAL_DECREE_SCORE); // control: their Trap link, none of ours
    });

    it("15: Order to Charge destroys the stronger monster when our attacked monster is already Tributed", () => {
      const b = board(seat, { player: 1 - seat, phase: PHASE_BATTLE }),
        { put, me, foe, e } = b;
      const koumori = put("Koumori Dragon", foe, L.MZONE, { sequence: 0 });
      const blueEyes = put("Blue-Eyes White Dragon", foe, L.MZONE, {
        sequence: 1,
      });
      e.attackCard = koumori;
      // Our Sonic Duck was the attack target; Order to Charge has just Tributed it, so the zone is empty.
      e.attackTarget = { controller: me, location: L.MZONE, sequence: 2 };
      const ctx = b.ctx({ type: M.SELECT_CARD, player: me });
      expect(ctx.targetScore("Order to Charge", blueEyes)).toBeGreaterThan(
        ctx.targetScore("Order to Charge", koumori),
      );
      // Control: a direct attack, nothing of ours Tributed: the attacker goes.
      e.attackTarget = null;
      const direct = b.ctx({ type: M.SELECT_CARD, player: me });
      expect(direct.targetScore("Order to Charge", koumori)).toBeGreaterThan(
        direct.targetScore("Order to Charge", blueEyes),
      );
    });

    it("10: no second Half or Nothing on a chain that holds our first", () => {
      const make = (chained) => {
        const b = board(seat, { player: 1 - seat, phase: PHASE_BATTLE }),
          { put, me, foe, e } = b;
        const half = put("Half or Nothing", me, L.SZONE, { sequence: 0 });
        const attacker = put("Blue-Eyes White Dragon", foe, L.MZONE, {
          sequence: 0,
        });
        e.attackCard = attacker;
        e.attackTarget = null;
        if (chained) {
          const first = put("Half or Nothing", me, L.SZONE, { sequence: 1 });
          e.activeChain = [link(first, me)];
        }
        return b.ctx(chainPrompt(me, [half])).activation(half, true);
      };
      expect(make(true)).toBeLessThan(0);
      expect(make(false)).toBeGreaterThan(0); // control: a 3000 direct attack, no copy on the chain
    });

    it("16: under Barbarian's Rage a monster that would lose its forced attack is Set", () => {
      const make = (rage) => {
        const b = board(seat, {
            relics: side(seat, [], rage ? ["cursed_barbarians_rage"] : []),
          }),
          { put, me, foe, e } = b;
        // Its own rule Sets a monster everything beats (flags_dec29_cpu); off here, so only the forced attack can.
        e.cpuReviewRules = { outclassedSet: false };
        put("Blue-Eyes White Dragon", foe, L.MZONE, { sequence: 0 });
        const powered = put("Ryu-Kishin Powered", me, L.HAND);
        return b
          .ctx(idle(me, { summons: [powered], monster_sets: [powered] }))
          .preferSet(powered);
      };
      expect(make(true)).toBe(true);
      expect(make(false)).not.toBe(true); // control: no forced attacks
    });
  });
}

describe("19: Bottomless Trap Hole offered once per Summon", () => {
  it("each copy answers its own Summon, in Summon order", async () => {
    const { MobileDuel } = await import("../../android/web/src/engine/duel.js");
    const e = new MobileDuel([]);
    const at = (sequence) => ({ controller: 0, location: L.MZONE, sequence });
    const message = (type, sequence) => ({ type, ...at(sequence) });
    e.summonGroups = [];
    e.summonGroupOpen = false;
    // A Normal Summon, then a Special Summon of two monsters at once (Gadget Gadget's relic).
    for (const m of [
      message(M.SUMMONING, 2),
      { type: M.SUMMONED },
      message(M.SPSUMMONING, 3),
      message(M.SPSUMMONING, 1),
      { type: M.SPSUMMONED },
    ])
      e.trackSummon(m);
    const bottomless = { code: 29401950, location: L.SZONE, sequence: 2 };
    const selects = [bottomless, { ...bottomless }];
    expect(e.chainSummonGroup(selects, 0)).toEqual([at(2)]);
    expect(e.chainSummonGroup(selects, 1)).toEqual([at(3), at(1)]);
    // Control: one copy offered: no group (the usual lastSummoned applies).
    expect(e.chainSummonGroup([bottomless], 0)).toBeNull();
  });
});
