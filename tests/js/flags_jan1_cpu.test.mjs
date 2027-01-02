// CPU rules from the flags of 2027-01-01. Boards from cpu-board.mjs.
import { describe, expect, it } from "vitest";
import { L } from "../../android/web/src/engine/duel.js";
import { board, chainPrompt, idle, link } from "./cpu-board.mjs";

const FACE_UP_SPELL = 5;
const FACE_UP_DEFENSE = 4;
const MAIN_PHASE_2 = 0x100;
const END_PHASE = 0x200;

for (const seat of [0, 1])
  describe(`flags of Jan 1 (seat ${seat})`, () => {
    it("keeps Card Destruction while it is the only card in the hand", () => {
      const value = (others) => {
        const b = board(seat, { decks: [30, 30] });
        const spell = b.put("Card Destruction", b.me, L.HAND);
        for (const name of others) b.put(name, b.me, L.HAND);
        for (let i = 0; i < 3; i++) b.put("Summoned Skull", b.foe, L.HAND);
        return b
          .ctx(idle(seat, { activates: [spell] }))
          .activation(spell, false);
      };
      expect(value([])).toBeLessThan(0);
      expect(value(["Mokey Mokey"])).toBeGreaterThan(value([]));
    });

    it("chains no Trap Monster to a card that destroys every monster", () => {
      const value = (spellName) => {
        const b = board(seat);
        const tiki = b.put("Tiki Peace", b.me, L.SZONE);
        if (spellName) {
          const spell = b.put(spellName, b.me, L.SZONE, {
            position: FACE_UP_SPELL,
          });
          b.e.activeChain = [link(spell, b.me)];
        }
        return b.ctx(chainPrompt(seat, [tiki])).activation(tiki, true);
      };
      expect(value("Dark Hole")).toBe(-1);
      expect(value("Pot of Greed")).toBeGreaterThan(0);
    });

    it("does not chain Soul Resurrection to its own Call of the Haunted", () => {
      const value = (chained) => {
        const b = board(seat, { player: 1 - seat, phase: END_PHASE });
        b.put("Gemini Elf", b.me, L.GRAVE);
        const soul = b.put("Soul Resurrection", b.me, L.SZONE);
        const call = b.put("Call of the Haunted", b.me, L.SZONE, {
          position: FACE_UP_SPELL,
        });
        if (chained) b.e.activeChain = [link(call, b.me)];
        return b.ctx(chainPrompt(seat, [soul])).activation(soul, true);
      };
      expect(value(true)).toBe(-1);
      expect(value(false)).toBeGreaterThan(0);
    });

    it("keeps The Sanctuary in the Sky instead of playing Pandemonium over it", () => {
      const value = (sanctuary) => {
        const b = board(seat);
        b.put("Archfiend General", b.me, L.MZONE);
        if (sanctuary)
          b.put("The Sanctuary in the Sky", b.me, L.SZONE, {
            sequence: 5,
            position: FACE_UP_SPELL,
          });
        const field = b.put("Pandemonium", b.me, L.HAND);
        return b
          .ctx(idle(seat, { activates: [field] }))
          .activation(field, false);
      };
      expect(value(true)).toBe(-1);
      expect(value(false)).toBeGreaterThan(0);
    });

    it("gives Beast Fangs only to a monster whose battles it changes", () => {
      const value = (position, attackers) => {
        const b = board(seat, { phase: MAIN_PHASE_2 });
        b.put("Enraged Battle Ox", b.foe, L.MZONE, { attack: 1700 });
        for (const attack of attackers)
          b.put("Summoned Skull", b.foe, L.MZONE, { attack });
        b.put("Milus Radiant", b.me, L.MZONE, { position, defense: 1500 });
        const fangs = b.put("Beast Fangs", b.me, L.HAND);
        return b
          .ctx(idle(seat, { activates: [fangs] }))
          .activation(fangs, false);
      };
      expect(value(1, [])).toBeGreaterThan(0);
      expect(value(FACE_UP_DEFENSE, [])).toBeGreaterThan(0); // 1800 DEF holds the 1700 attacker
      const token = () => {
        const b = board(seat, { phase: MAIN_PHASE_2 });
        b.put("Enraged Battle Ox", b.foe, L.MZONE);
        b.put("Milus Radiant", b.me, L.MZONE, {
          position: FACE_UP_DEFENSE,
          attack: 0,
          defense: 0,
        });
        const fangs = b.put("Beast Fangs", b.me, L.HAND);
        return b
          .ctx(idle(seat, { activates: [fangs] }))
          .activation(fangs, false);
      };
      expect(token()).toBe(-1);
    });

    it("does not pay half its LP for monsters the End Phase banishes again", () => {
      const value = (name) => {
        const b = board(seat, {
          player: 1 - seat,
          phase: END_PHASE,
          lp: [900, 900],
        });
        for (let i = 0; i < 2; i++)
          b.put(name, b.me, L.REMOVED, { position: 1 });
        const trap = b.put(
          "Return from the Different Dimension",
          b.me,
          L.SZONE,
        );
        return b.ctx(chainPrompt(seat, [trap])).activation(trap, true);
      };
      expect(value("Summoned Skull")).toBeLessThan(0);
      expect(value("Giant Rex")).toBeGreaterThan(0);
    });
  });
