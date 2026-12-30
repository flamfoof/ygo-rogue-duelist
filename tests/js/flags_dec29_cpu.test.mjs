// CPU rules from the "CPU misplay" flags and a Discord report of Dec 29. Boards from cpu-board.mjs.
import { describe, expect, it } from "vitest";
import { L } from "../../android/web/src/engine/duel.js";
import { board, chainPrompt, idle, link } from "./cpu-board.mjs";

const FACE_UP_DEFENSE = 4,
  FACE_UP_SPELL = 5,
  FACE_DOWN_DEFENSE = 8;
const FIELD_ZONE = 5;
const BATTLE_STEP = 0x10,
  DAMAGE_STEP = 0x20,
  MAIN2 = 0x100;

for (const seat of [0, 1])
  describe(`flags of Dec 29 (seat ${seat})`, () => {
    it("spends no Spell on a Normal Monster under their Dust Barrier", () => {
      const fissure = (barrier) => {
        const b = board(seat);
        b.put("Celtic Guardian", b.foe, L.MZONE);
        if (barrier)
          b.put("Dust Barrier", b.foe, L.SZONE, { position: FACE_UP_SPELL });
        const spell = b.put("Fissure", b.me, L.HAND);
        return b.ctx(idle(seat, { activates: [spell] })).activation(spell);
      };
      expect(fissure(true)).toBeLessThan(0);
      expect(fissure(false)).toBeGreaterThan(0);
    });

    it("keeps its own Field Spell when a second one gives nothing", () => {
      const umi = (own) => {
        const b = board(seat);
        if (own)
          b.put("Umiiruka", b.me, L.SZONE, {
            position: FACE_UP_SPELL,
            sequence: FIELD_ZONE,
          });
        b.put("Mermaid Knight", b.me, L.MZONE);
        const spell = b.put("Umi", b.me, L.HAND);
        return b.ctx(idle(seat, { activates: [spell] })).activation(spell);
      };
      expect(umi(true)).toBeLessThan(0);
      expect(umi(false)).toBeGreaterThan(0);
    });

    it("does not chain Mystical Space Typhoon to a Field Spell its own replaces", () => {
      const typhoon = (extra) => {
        const b = board(seat);
        const theirs = b.put("Rising Air Current", b.foe, L.SZONE, {
          position: FACE_UP_SPELL,
          sequence: FIELD_ZONE,
        });
        if (extra) b.put("Mirror Force", b.foe, L.SZONE, { sequence: 0 });
        const sanctuary = b.put("The Sanctuary in the Sky", b.me, L.SZONE, {
          position: FACE_UP_SPELL,
          sequence: FIELD_ZONE,
        });
        const mst = b.put("Mystical Space Typhoon", b.me, L.HAND);
        b.e.activeChain = [link(sanctuary, b.me)];
        const s = b.ctx(chainPrompt(seat, [mst]));
        return {
          use: s.activation(mst, true),
          field: s.targetScore("Mystical Space Typhoon", theirs, {}),
        };
      };
      expect(typhoon(false).use).toBeLessThan(0);
      expect(typhoon(true).field).toBeLessThan(0); // with another target, never the Field Spell
    });

    it("puts Paralyzing Potion only on a monster in Attack Position", () => {
      const potion = (position) => {
        const b = board(seat, { phase: MAIN2 });
        b.put("Blue-Eyes White Dragon", b.foe, L.MZONE, { position });
        const spell = b.put("Paralyzing Potion", b.me, L.HAND);
        return b.ctx(idle(seat, { activates: [spell] })).activation(spell);
      };
      expect(potion(FACE_UP_DEFENSE)).toBeLessThan(0);
      expect(potion(1)).toBeGreaterThan(0);
    });

    it("keeps Mirror Wall when the attacked Defense Position monster dies anyway", () => {
      const wall = (position) => {
        const b = board(seat, { player: 1 - seat, phase: DAMAGE_STEP });
        b.e.attackCard = b.put("Blue-Eyes White Dragon", b.foe, L.MZONE);
        b.e.attackTarget = b.put("Kaibaman", b.me, L.MZONE, { position });
        b.e.lp[b.me] = 4000;
        const trap = b.put("Mirror Wall", b.me, L.SZONE);
        return b.ctx(chainPrompt(seat, [trap])).activation(trap, true);
      };
      expect(wall(FACE_UP_DEFENSE)).toBeLessThan(0);
      expect(wall(1)).toBeGreaterThan(0);
    });

    it("flips Brain Jacker only for a face-up monster", () => {
      const flips = (position) => {
        const b = board(seat);
        const jacker = b.put("Brain Jacker", b.me, L.MZONE, {
          position: FACE_DOWN_DEFENSE,
        });
        b.put("Summoned Skull", b.foe, L.MZONE, { position });
        return b
          .ctx(idle(seat, { pos_changes: [jacker] }))
          .flipUseful("Brain Jacker", jacker);
      };
      expect(flips(FACE_DOWN_DEFENSE)).not.toBe(true);
      expect(flips(1)).toBe(true);
    });

    it("returns the monster that can still attack with Penguin Soldier", () => {
      const b = board(seat, { player: 1 - seat, phase: BATTLE_STEP });
      const done = b.put("Blue-Eyes White Dragon", b.foe, L.MZONE, {
        attack_count: 1,
      });
      const waiting = b.put("Celtic Guardian", b.foe, L.MZONE);
      const s = b.ctx(chainPrompt(seat, []));
      const score = (c) => s.targetScore("Penguin Soldier", c, {});
      expect(score(waiting)).toBeGreaterThan(score(done));
    });
  });
