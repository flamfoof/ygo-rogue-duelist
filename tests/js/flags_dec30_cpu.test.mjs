// CPU rules from the "CPU misplay" flags of Dec 30 and an itch.io comment. Boards from cpu-board.mjs.
import { describe, expect, it } from "vitest";
import { L, M } from "../../android/web/src/engine/duel.js";
import { FieldKnowledge } from "../../android/web/src/ai/field-knowledge.js";
import { board, chainPrompt, idle } from "./cpu-board.mjs";

const FACE_UP_SPELL = 5;
const FACE_DOWN_DEFENSE = 8;
const BATTLE_PHASE = 8;
const MAIN_PHASE_2 = 0x100;

for (const seat of [0, 1])
  describe(`flags of Dec 30 (seat ${seat})`, () => {
    it("never spends Dark Hole on its own field with Raigeki in hand", () => {
      const hole = (raigeki) => {
        const b = board(seat);
        b.put("Kuriboh", b.me, L.MZONE);
        b.put("Blue-Eyes White Dragon", b.foe, L.MZONE);
        b.put("Dark Magician", b.foe, L.MZONE);
        const spells = [b.put("Dark Hole", b.me, L.HAND)];
        if (raigeki) spells.push(b.put("Raigeki", b.me, L.HAND));
        return b.ctx(idle(seat, { activates: spells })).activation(spells[0]);
      };
      expect(hole(true)).toBeLessThan(0);
      expect(hole(false)).toBeGreaterThan(0);
    });

    it("pays nothing for a card that Necrovalley keeps in the Graveyard", () => {
      const comeBack = (cardName, locked) => {
        const b = board(seat);
        if (locked)
          b.put("Necrovalley", b.foe, L.SZONE, { position: FACE_UP_SPELL });
        b.put("Silver Fang", b.me, L.HAND);
        b.put("Kuriboh", b.me, L.MZONE);
        const card = b.put(cardName, b.me, L.GRAVE);
        return b.ctx(chainPrompt(seat, [card])).activation(card, true);
      };
      expect(comeBack("Vampire's Curse", false)).toBeGreaterThan(0);
      for (const cardName of [
        "Vampire's Curse",
        "Axe of Despair",
        "Manticore of Darkness",
        "Sinister Serpent",
      ])
        expect(comeBack(cardName, true), cardName).toBeLessThan(0);
    });

    it("does not swap back what Creature Swap just brought", () => {
      const swap = (swapped) => {
        const b = board(seat);
        b.put("Kuriboh", b.me, L.MZONE, { owner: swapped ? b.foe : b.me });
        b.put("Gemini Elf", b.foe, L.MZONE);
        const spell = b.put("Creature Swap", b.me, L.HAND);
        b.e.activationCounts = new Map(
          swapped ? [[`${b.e.turn}:${b.me}:${spell.code}`, 1]] : [],
        );
        return b.ctx(idle(seat, { activates: [spell] })).activation(spell);
      };
      expect(swap(true)).toBeLessThan(0);
      expect(swap(false)).toBeGreaterThan(0);
    });

    it("takes no Ojama Token for a Tribute Summon", () => {
      const steal = (target) => {
        const b = board(seat, { turn: 2 });
        b.put(target, b.foe, L.MZONE);
        b.put("Dark Magician Girl", b.me, L.HAND);
        const spell = b.put("Brain Control", b.me, L.HAND);
        return b.ctx(idle(seat, { activates: [spell] })).activation(spell);
      };
      expect(steal("Ojama Token")).toBeLessThan(0);
      expect(steal("Mystical Elf")).toBeGreaterThan(0);
    });

    it("keeps Enemy Controller from a Warrior that Frontier Wiseman guards", () => {
      const control = (guarded) => {
        const b = board(seat, {
          player: 1 - seat,
          phase: BATTLE_PHASE,
          lp: [1500, 1500],
        });
        b.e.attackCard = b.put("Ninja Grandmaster Sasuke", b.foe, L.MZONE);
        if (guarded) b.put("Frontier Wiseman", b.foe, L.MZONE);
        const spell = b.put("Enemy Controller", b.me, L.SZONE);
        return b.ctx(chainPrompt(seat, [spell])).activation(spell, true);
      };
      expect(control(true)).toBeLessThan(0);
      expect(control(false)).toBeGreaterThan(0);
    });

    it("turns down no Fusilier Dragon whose ATK is halved", () => {
      const score = (attack) => {
        const b = board(seat, { player: 1 - seat });
        const dragon = b.put(
          "Fusilier Dragon, the Dual-Mode Beast",
          b.foe,
          L.MZONE,
          { attack },
        );
        return b
          .ctx({ ...chainPrompt(seat, []), selects: [dragon] })
          .targetScore("Book of Moon", dragon, {});
      };
      expect(score(1400)).toBeLessThan(score(2800) || 0);
    });

    it("puts no small Equip Spell on a monster that loses anyway after its attacks", () => {
      const equip = (threat) => {
        const b = board(seat, { phase: MAIN_PHASE_2 });
        b.put("Water Girl", b.me, L.MZONE);
        b.put(threat, b.foe, L.MZONE);
        const spell = b.put("Power of Kaishin", b.me, L.HAND);
        return b
          .ctx(idle(seat, { activates: [spell], to_bp: false }))
          .activation(spell);
      };
      expect(equip("Blue-Eyes White Dragon")).toBeLessThan(0);
      expect(equip("Kuriboh")).toBeGreaterThan(0);
    });

    it("does not attack into a battle their face-up Mirror Wall makes it lose", () => {
      const attack = (wall) => {
        const b = board(seat, { phase: BATTLE_PHASE });
        const tomato = b.put("Mystic Tomato", b.me, L.MZONE),
          guard = b.put("Sangan", b.foe, L.MZONE);
        if (wall)
          b.put("Mirror Wall", b.foe, L.SZONE, { position: FACE_UP_SPELL });
        return b.ctx(idle(seat)).attackScore(tomato, guard, { dmg: 400 });
      };
      expect(attack(true)).toBeLessThan(0);
      expect(attack(false)).toBeGreaterThan(attack(true));
    });

    it("forecasts a randomized card named Ra at its own ATK", () => {
      const forecast = (attack) => {
        const b = board(seat);
        const ra = b.put("The Winged Dragon of Ra", b.me, L.HAND, { attack });
        b.e.data = { ...b.e.data, [ra.code]: { ...b.e.data[ra.code], attack } };
        return b.ctx(idle(seat)).projectedAttack(ra);
      };
      expect(forecast(1700)).toBe(1700);
      expect(forecast(0)).toBe(7900); // the real one: 8000 LP - 100
    });

    it("remembers the only Set monster after it was shuffled alone", () => {
      const knows = (count) => {
        const memory = new FieldKnowledge();
        const place = (sequence) => ({
          controller: 0,
          location: L.MZONE,
          sequence,
          position: FACE_DOWN_DEFENSE,
        });
        const mummy = { ...place(0), code: 42994702 };
        memory.seats[seat].set(memory.key(mummy), mummy.code);
        const cards = Array.from({ length: count }, (_, i) => ({
          from: place(i),
          to: place(i),
        }));
        memory.message({ type: M.SHUFFLE_SET_CARD, cards }, M, L);
        return memory.known(seat, mummy);
      };
      expect(knows(1)).toBeGreaterThan(0);
      expect(knows(2)).toBe(0);
    });
  });
