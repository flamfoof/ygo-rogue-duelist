// CPU rules from the "CPU misplay" flags of Dec 29 (evening) and a Discord report. Boards from cpu-board.mjs.
import { describe, expect, it } from "vitest";
import { L } from "../../android/web/src/engine/duel.js";
import { board, chainPrompt, idle } from "./cpu-board.mjs";

const FACE_UP_SPELL = 5;
const DAMAGE_STEP = 0x20;

for (const seat of [0, 1])
  describe(`flags of Dec 29, evening (seat ${seat})`, () => {
    it("keeps Heavy Storm while its borrowed monster hangs on their Premature Burial", () => {
      const storm = (borrowed) => {
        const b = board(seat, { lp: [2000, 2000] });
        const magician = b.put("Dark Magician", b.me, L.MZONE, {
          owner: borrowed ? b.foe : b.me,
        });
        b.put("Premature Burial", b.foe, L.SZONE, {
          position: FACE_UP_SPELL,
          equipCard: borrowed ? magician : null,
        });
        b.put("Mirror Force", b.foe, L.SZONE);
        const spell = b.put("Heavy Storm", b.me, L.HAND);
        return b.ctx(idle(seat, { activates: [spell] })).activation(spell);
      };
      expect(storm(true)).toBeLessThan(0);
      expect(storm(false)).toBeGreaterThan(0);
    });

    it("adds no Mirror Wall in a turn Waboku already covers", () => {
      const wall = (waboku) => {
        const b = board(seat, {
          player: 1 - seat,
          phase: DAMAGE_STEP,
          lp: [4000, 4000],
        });
        b.e.attackCard = b.put("Blue-Eyes White Dragon", b.foe, L.MZONE);
        b.e.attackTarget = b.put("Kaibaman", b.me, L.MZONE);
        const used = b.put("Waboku", b.me, L.GRAVE);
        b.e.activationCounts = new Map(
          waboku ? [[`${b.e.turn}:${b.me}:${used.code}`, 1]] : [],
        );
        const trap = b.put("Mirror Wall", b.me, L.SZONE);
        return b.ctx(chainPrompt(seat, [trap])).activation(trap, true);
      };
      expect(wall(true)).toBeLessThan(0);
      expect(wall(false)).toBeGreaterThan(0);
    });

    it("aims Fish Depth Charge at their cards", () => {
      const b = board(seat, { player: 1 - seat });
      const mine = b.put("Creeping Doom Manta", b.me, L.MZONE),
        theirs = b.put("Double Coston", b.foe, L.MZONE);
      const score = (selects, card) =>
        b
          .ctx({ ...chainPrompt(seat, []), selects })
          .targetScore("Fish Depth Charge", card, {});
      expect(score([mine, theirs], mine)).toBeLessThan(
        score([mine, theirs], theirs) || 0,
      );
      expect(score([mine], mine)).toBeGreaterThan(-100000); // the cost prompt
    });

    it("does not trade into Amazoness Swords Woman under their Mirror Wall", () => {
      const attack = (wall) => {
        const b = board(seat, { phase: 8 });
        const elf = b.put("Gemini Elf", b.me, L.MZONE),
          swords = b.put("Amazoness Swords Woman", b.foe, L.MZONE);
        if (wall)
          b.put("Mirror Wall", b.foe, L.SZONE, { position: FACE_UP_SPELL });
        return b.ctx(idle(seat)).attackScore(elf, swords, { dmg: 0 });
      };
      expect(attack(true)).toBeLessThan(0);
      expect(attack(false)).toBeGreaterThan(0);
    });

    it("shakes hands on Yu-Jo Friendship only when it is behind", () => {
      const answer = (mine, theirs) => {
        const lp = seat ? [theirs, mine] : [mine, theirs];
        const b = board(seat, { lp });
        b.e.effect = b.put("Yu-Jo Friendship", b.foe, L.SZONE);
        return b.ctx(idle(seat)).resourceOption([0n, 1n]);
      };
      expect(answer(8000, 4000)).toBe(1);
      expect(answer(4000, 8000)).toBe(0);
    });
  });
