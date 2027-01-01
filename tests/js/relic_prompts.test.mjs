// The CPU's answers to relic questions (relic-prompts.js), the plays relics make better (relic-combos.js) and the attacks
// they make worse (relic-holds.js), on whichever seat owns the relic.
import { describe, expect, it } from "vitest";
import { B, I, L, M, R } from "../../android/web/src/engine/engine.js";
import { answerRelicPrompt } from "../../android/web/src/ai/relic-prompts.js";
import { relicHolds } from "../../android/web/src/ai/relic-holds.js";
import { relicPlay } from "../../android/web/src/ai/relic-play.js";
import {
  handSizeLimit,
  relicActivation,
} from "../../android/web/src/ai/relic-combos.js";
import { board, id, idle, side } from "./cpu-board.mjs";

const FACE_UP = 1;
const TYPE_FIELD_SPELL = 0x80002;
const DIVINE = 0x40,
  DARK = 0x20;

for (const seat of [0, 1])
  describe(`relic prompts, CPU on seat ${seat}`, () => {
    const ask = (b, relic, selects, more = {}) =>
      answerRelicPrompt(
        b.e,
        {
          type: M.SELECT_CARD,
          player: b.me,
          relic,
          selects,
          min: 1,
          max: 1,
          ...more,
        },
        b.ctx(),
      );
    const picked = (answer, selects) => selects[answer.indicies[0]];
    const own = (relic) => board(seat, { relics: side(seat, [relic], []) });

    it("returns their Spell/Trap with Returning Tide, not ours", () => {
      const b = own("returning_tide");
      const ours = b.put("Mirror Force", b.me, L.SZONE),
        theirs = b.put("Mirror Force", b.foe, L.SZONE);
      const cards = [ours, theirs];
      expect(picked(ask(b, "returning_tide", cards), cards)).toBe(theirs);
    });
    it("takes Swords of Revealing Light back to play it again", () => {
      const b = own("returning_tide");
      b.put("Vorse Raider", b.foe, L.MZONE);
      const swords = b.put("Swords of Revealing Light", b.me, L.SZONE, {
        position: FACE_UP,
      });
      const cards = [b.put("Mirror Force", b.foe, L.SZONE), swords];
      expect(picked(ask(b, "returning_tide", cards), cards)).toBe(swords);
    });
    it("banishes from their GY with Ghost Destruction, or nothing", () => {
      const b = own("ghost_destruction");
      const ours = b.put("Summoned Skull", b.me, L.GRAVE),
        theirs = b.put("Giant Rat", b.foe, L.GRAVE);
      expect(
        picked(ask(b, "ghost_destruction", [ours, theirs]), [ours, theirs]),
      ).toBe(theirs);
      expect(
        ask(b, "ghost_destruction", [ours], { min: 0, can_cancel: true })
          .indicies,
      ).toBeNull();
    });
    it("adds the strongest card of the Deck with Destiny Draw", () => {
      const b = own("destiny_draw");
      const cards = ["Gogiga Gagagigo", "Pot of Greed"].map((n) =>
        b.put(n, b.me, L.DECK),
      );
      expect(picked(ask(b, "destiny_draw", cards), cards)).toBe(cards[1]);
    });
    it("declares DIVINE for their monsters, our own Attribute for all", () => {
      const declare = (b, relic) =>
        answerRelicPrompt(
          b.e,
          {
            type: M.ANNOUNCE_ATTRIB,
            player: b.me,
            relic,
            available: 0x7fn,
            count: 1,
          },
          b.ctx(),
        );
      expect(
        declare(own("genetic_override"), "genetic_override").attributes,
      ).toEqual([DIVINE]);
      // The board's Deck is all Kuriboh.
      expect(declare(own("unstable_dna"), "unstable_dna").attributes).toEqual([
        DARK,
      ]);
    });
    it("chooses the die result the card wants", () => {
      const b = own("second_coin_toss");
      const roll = (cardName) => {
        b.e.effect = b.put(cardName, b.me, L.MZONE);
        const options = [1, 2, 3, 4, 5, 6].map(BigInt);
        const answer = answerRelicPrompt(
          b.e,
          {
            type: M.ANNOUNCE_NUMBER,
            player: b.me,
            relic: "second_coin_toss",
            options,
          },
          b.ctx(),
        );
        return Number(options[answer.value]);
      };
      expect(roll("Dark Master - Zorc")).toBe(1);
      expect(roll("Maximum Six")).toBe(6);
      expect(roll("Snipe Hunter")).toBe(2);
    });
    it("stops thinning a small Deck with Omni Banishment", () => {
      const b = own("omni_banishment"),
        yesNo = {
          type: M.SELECT_YESNO,
          player: b.me,
          relic: "omni_banishment",
        };
      expect(answerRelicPrompt(b.e, yesNo, b.ctx())).toEqual({
        type: R.SELECT_YESNO,
        yes: false,
      });
    });
    it("leaves a prompt without a relic to the policy", () => {
      const b = own("returning_tide"),
        decision = { type: R.SELECT_CARD, indicies: [0] };
      const prompt = {
        type: M.SELECT_CARD,
        player: b.me,
        selects: [b.put("Mirror Force", b.me, L.SZONE)],
      };
      expect(relicPlay(b.e, prompt, decision, () => b.ctx())).toBe(decision);
    });

    describe("Kamikaze Attack", () => {
      const menu = (b, more = {}) => ({
        type: M.SELECT_BATTLECMD,
        player: b.me,
        attacks: [{ sequence: 0, location: L.MZONE }],
        to_m2: true,
        ...more,
      });
      const go = {
        type: R.SELECT_BATTLECMD,
        action: B.SELECT_BATTLE,
        index: 0,
      };
      const held = (b, prompt = menu(b)) =>
        !!relicHolds(b.e, prompt, go, () => b.ctx(prompt));
      const against = (theirs, relic = "cursed_kamikaze_attack") => {
        const b = own(relic);
        b.put("Vorse Raider", b.me, L.MZONE);
        b.put(theirs, b.foe, L.MZONE);
        return b;
      };
      it("keeps the monster that rules the field", () => {
        expect(held(against("Giant Rat"))).toBe(true);
        expect(held(against("Giant Rat", "straw_doll"))).toBe(false);
      });
      it("spends one that would be destroyed, or that wins", () => {
        expect(held(against("Summoned Skull"))).toBe(false);
        const b = against("Giant Rat");
        b.e.lp[b.foe] = 1900;
        expect(held(b)).toBe(false);
      });
      it("never holds a forced attack", () => {
        const b = against("Giant Rat");
        expect(held(b, menu(b, { to_m2: false }))).toBe(false);
      });
    });

    it("keeps strong monsters out of a weaker Fusion Gate Fusion", () => {
      const cannon = { code: id("XYZ-Dragon Cannon"), location: L.EXTRA };
      const held = (relic, bodies) => {
        const b = own(relic);
        for (const cardName of bodies) b.put(cardName, b.me, L.MZONE);
        const prompt = idle(b.me, { special_summons: [cannon] }),
          fuse = {
            type: R.SELECT_IDLECMD,
            action: I.SELECT_SPECIAL_SUMMON,
            index: 0,
          };
        return !!relicHolds(b.e, prompt, fuse, () => b.ctx(prompt));
      };
      const dragons = Array(3).fill("Blue-Eyes White Dragon"),
        weak = ["Kuriboh", "Giant Rat", "Sangan"];
      expect(held("fusion_gate", dragons)).toBe(true);
      expect(held("fusion_gate", weak)).toBe(false);
      expect(held("straw_doll", dragons)).toBe(false);
    });
    it("puts Magic Formula on Dark Magician only", () => {
      const value = (ours) => {
        const b = own("straw_doll");
        const formula = b.put("Magic Formula", b.me, L.HAND);
        b.put(ours, b.me, L.MZONE);
        b.put("Dark Magician", b.foe, L.MZONE);
        const prompt = idle(b.me, { activates: [formula] });
        return b.ctx(prompt).activation(formula, false);
      };
      expect(value("Skilled Dark Magician")).toBeLessThan(0);
      expect(value("Dark Magician")).toBeGreaterThan(0);
    });

    it("scores sure coins and Field Spells for the owner only", () => {
      const mods = { activeRelics: side(seat, ["second_coin_toss"], []) },
        table = { theirMonsters: 2, theirBackrow: 0, deck: 20 };
      const wizard = { name: "Time Wizard", type: 0x21 };
      const e = { aiModifiers: mods };
      expect(relicActivation(e, seat, wizard, table)).toBeGreaterThan(80);
      expect(relicActivation(e, 1 - seat, wizard, table)).toBeNull();
      const anime = {
          aiModifiers: {
            activeRelics: side(seat, ["cursed_anime_rule_3"], []),
          },
        },
        field = { name: "Umi", type: TYPE_FIELD_SPELL };
      expect(relicActivation(anime, seat, field, table)).toBeGreaterThan(80);
      expect(
        relicActivation(anime, seat, field, { ...table, ownFieldSpell: {} }),
      ).toBeNull();
    });
    it("knows the hand size limit", () => {
      const limit = (...keys) =>
        handSizeLimit({ activeRelics: side(seat, keys, []) }, seat);
      expect(limit()).toBe(6);
      expect(limit("cursed_crowded_crypt")).toBe(2);
      expect(limit("cursed_starving_library", "deep_pockets")).toBe(6);
    });
  });
