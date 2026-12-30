// CPU rules learned from player replays (10,000 and 100,000 on Dec 25, 10,000 on Dec 29; human-rules.js): each kept rule with a control case.
//   runtime/ai/node.exe node_modules/vitest/vitest.mjs run tests/js/human_rules.test.mjs
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { MobileDuel, M, L } from "../../android/web/src/engine/duel.js";
import { smartContext } from "../../android/web/src/ai/smart_policy.js";
import { board, idle } from "./cpu-board.mjs";
import {
  HUMAN_RULES,
  bluffSetIndex,
  drawbackLast,
  heartHold,
  humanRule,
  humanTimingHold,
  librarySetIndex,
  probeOrderPick,
  relinquishedAttack,
  trunadeHold,
} from "../../android/web/src/ai/human-rules.js";

const publicJson = (file) =>
  JSON.parse(
    fs.readFileSync(
      new URL(`../../android/web/public/${file}`, import.meta.url),
      "utf8",
    ),
  );
const { cards } = publicJson("content.json"),
  data = publicJson("engine-data.json");
const cardId = (name) => cards.find((c) => c.name === name).id;
const DRAW = 0x1,
  MAIN1 = 0x4,
  END = 0x200;
const SET = 10,
  FACE_UP = 5,
  ATTACK = 1;

// A duel in our Main Phase 1 with the given cards; what the CPU makes of activating the first card in hand.
function handValue(seat, { hand, own = [], enemy = [], summons = [], rules }) {
  const e = new MobileDuel(cards);
  const card = (name, controller, location, sequence) => {
    const { attack, defense, level } = data[cardId(name)];
    return {
      code: cardId(name),
      controller,
      owner: controller,
      location,
      sequence,
      position: location === L.MZONE ? ATTACK : 0,
      attack,
      defense,
      level,
      status: 0,
    };
  };
  const zones = [seat, 1 - seat].map((side) => ({
    [L.HAND]: side === seat ? hand.map((n, i) => card(n, side, L.HAND, i)) : [],
    [L.MZONE]: (side === seat ? own : enemy).map((n, i) =>
      card(n, side, L.MZONE, i),
    ),
    [L.DECK]: Array.from({ length: 20 }, (_, i) =>
      card("Kuriboh", side, L.DECK, i),
    ),
  }));
  Object.assign(e, {
    data,
    lp: [8000, 8000],
    turn: 5,
    player: seat,
    phase: MAIN1,
    events: [],
    visuals: [],
    activeChain: [],
    cpuReviewRules: rules,
    query: (side, location) => zones[side === seat ? 0 : 1][location] || [],
    aiModifiers: { activeRelics: [[], []], statRelics: [[], []] },
  });
  const activates = [zones[0][L.HAND][0]];
  const prompt = {
    type: M.SELECT_IDLECMD,
    player: seat,
    summons: zones[0][L.HAND].filter((c) => summons.includes(e.name(c.code))),
    monster_sets: [],
    activates,
    spell_sets: [],
    special_summons: [],
    pos_changes: [],
    to_bp: true,
    to_ep: true,
  };
  return smartContext(e, seat, L, prompt).activation(activates[0]);
}

for (const seat of [0, 1]) {
  describe(`human replay rules Dec 25 (seat ${seat})`, () => {
    const duel = (more) => ({ player: seat, phase: DRAW, ...more });
    const holds = (name, more) =>
      humanTimingHold(duel(more), seat, { location: L.SZONE }, name, false, L);

    it("a Set Mystical Space Typhoon or Dust Tornado waits for our Main Phase 1", () => {
      expect(holds("Mystical Space Typhoon")).toBe(true);
      expect(holds("Dust Tornado")).toBe(true);
      expect(holds("Dust Tornado", { phase: MAIN1 })).toBe(false);
      // Controls: their End Phase, an answer to a chain link, another card.
      expect(holds("Dust Tornado", { player: 1 - seat, phase: END })).toBe(
        false,
      );
      expect(
        holds("Mystical Space Typhoon", { activeChain: [{ code: 1 }] }),
      ).toBe(false);
      expect(holds("Jar of Greed")).toBe(false);
    });

    it("Set cards wait for Main Phase 1 of either turn", () => {
      const theirs = { player: 1 - seat };
      expect(holds("Poison of the Old Man")).toBe(true);
      expect(holds("Dust Tornado", theirs)).toBe(true);
      expect(holds("Jar of Greed", theirs)).toBe(true);
      // Controls: Main Phase 1, an answer to a chain link, a card that belongs before the draw, a face-up card.
      expect(holds("Poison of the Old Man", { phase: MAIN1 })).toBe(false);
      expect(holds("Dust Tornado", { ...theirs, phase: MAIN1 })).toBe(false);
      expect(
        holds("Dust Tornado", { ...theirs, activeChain: [{ code: 1 }] }),
      ).toBe(false);
      expect(holds("Solemn Wishes", theirs)).toBe(false);
      expect(
        humanTimingHold(
          duel(),
          seat,
          { location: L.SZONE },
          "Call of the Haunted",
          true,
          L,
        ),
      ).toBe(false);
    });

    it("Royal Magical Library is Set instead of Normal Summoned", () => {
      const e = { name: (code) => code };
      const library = { code: "Royal Magical Library" },
        elf = { code: "Gemini Elf" };
      expect(librarySetIndex(e, seat, library, [elf, library])).toBe(1);
      expect(librarySetIndex(e, seat, elf, [elf, library])).toBe(-1);
      expect(librarySetIndex(e, seat, library, [elf])).toBe(-1); // it cannot be Set
      expect(librarySetIndex(e, seat, undefined, [library])).toBe(-1);
    });

    it("Relinquished comes out in Attack Position when it can take a strong monster", () => {
      const position = (attack, more, effectsOn = true) =>
        relinquishedAttack(
          { name: () => "Relinquished", player: seat, phase: MAIN1, ...more },
          seat,
          1,
          { enemy: [{ position: ATTACK, attack }], effectsOn },
        );
      expect(position(1900)).toBe(true);
      expect(position(300)).toBe(null);
      expect(position(1900, { player: 1 - seat })).toBe(null);
      expect(position(1900, {}, false)).toBe(null);
    });

    it("United We Stand goes on a lone monster", () => {
      const value = (more) =>
        handValue(seat, {
          hand: ["United We Stand", "Kuriboh"],
          own: ["Gemini Elf"],
          ...more,
        });
      expect(value()).toBeGreaterThan(0);
      expect(value({ rules: { unitedAlone: false } })).toBeLessThan(0);
      expect(value({ own: [] })).toBeLessThan(0);
      // 1900 + 800 still loses to a 3000 ATK monster, so it stays in hand.
      expect(value({ enemy: ["Blue-Eyes White Dragon"] })).toBeLessThan(0);
    });

    it("Yami, Mountain and Wasteland are laid before the Summon they boost", () => {
      const value = (field, monster, more) =>
        handValue(seat, {
          hand: [field, monster],
          summons: [monster],
          ...more,
        });
      expect(value("Yami", "Gemini Elf")).toBeGreaterThan(0);
      expect(value("Mountain", "Luster Dragon")).toBeGreaterThan(0);
      expect(value("Wasteland", "Giant Soldier of Stone")).toBeGreaterThan(0);
      // Controls: a monster the field does not boost, no Summon left, the rule off.
      expect(value("Yami", "Luster Dragon")).toBeLessThan(0);
      expect(value("Yami", "Gemini Elf", { summons: [] })).toBeLessThan(0);
      expect(
        value("Yami", "Gemini Elf", { rules: { fieldFirst: false } }),
      ).toBeLessThan(0);
    });

    it("the weakest attacker goes first into an empty field with a Set card", () => {
      const pick = (more) =>
        probeOrderPick({}, seat, {
          attackers: [
            { i: 0, power: 2500 },
            { i: 1, power: 1200 },
            { i: 2, power: 1900 },
          ],
          theirBack: [null, { position: SET }],
          chosen: 0,
          ...more,
        });
      expect(pick()).toBe(1);
      // Controls: no Set card, already the weakest, a lone attacker.
      expect(pick({ theirBack: [{ position: FACE_UP }] })).toBe(-1);
      expect(pick({ chosen: 1 })).toBe(-1);
      expect(pick({ attackers: [{ i: 0, power: 2500 }] })).toBe(-1);
    });

    it("an attacker that pays to attack stays in hand while another one wins its battle", () => {
      const e = { cards: new Map(cards.map((c) => [c.id, c])), data };
      const smart = { projectedAttack: (c) => data[c.code].attack };
      const option = (name) => ({ c: { code: cardId(name) }, name });
      const force = option("Goblin Attack Force"),
        elf = option("Gemini Elf");
      const pick = (chosen, threat) =>
        drawbackLast(e, seat, smart, {
          options: () => [force, elf],
          chosen,
          threat,
        });
      expect(pick(force, 1500)).toBe(elf);
      expect(pick(force, 2000)).toBe(force); // control: Gemini Elf (1900) would lose
      expect(pick(elf, 1500)).toBe(elf);
      expect(pick(undefined, 0)).toBe(undefined);
    });

    it("Giant Trunade waits until we lead on ATK", () => {
      const holds = (ours, theirs) =>
        trunadeHold(
          {
            player: seat,
            query: (side) => [
              null,
              { position: ATTACK, attack: side === seat ? ours : theirs },
            ],
          },
          seat,
          L,
        );
      expect(holds(1500, 2400)).toBe(true);
      expect(holds(0, 0)).toBe(true);
      expect(holds(2400, 1500)).toBe(false);
    });

    it("Change of Heart waits for an attacker of ours", () => {
      const attacker = { position: ATTACK, attack: 1800 };
      expect(heartHold({}, seat, [], false)).toBe(true);
      expect(heartHold({}, seat, [{ position: SET, attack: 0 }], false)).toBe(
        true,
      );
      expect(heartHold({}, seat, [attacker], false)).toBe(false);
      expect(heartHold({}, seat, [], true)).toBe(false); // it wins the Duel or pays a Tribute
    });

    it("Swords of Revealing Light is cast in Main Phase 1", () => {
      const value = (more) =>
        handValue(seat, {
          hand: ["Swords of Revealing Light", "Kuriboh"],
          enemy: ["Kuriboh"],
          ...more,
        });
      expect(value()).toBeGreaterThan(0);
      expect(value({ rules: { swordsFirst: false } })).toBeLessThan(0);
      expect(value({ enemy: [] })).toBeLessThan(0);
    });

    it("Reload redraws a hand without a monster to Normal Summon", () => {
      const value = (...rest) => handValue(seat, { hand: ["Reload", ...rest] });
      expect(value("Raigeki", "Dark Hole", "Blue-Eyes White Dragon")).toBe(70);
      expect(value("Raigeki", "Dark Hole", "Gemini Elf")).toBeLessThan(0);
    });

    it("Quick-Play Spells in the hand wait for our Main Phase 1", () => {
      const holdsInHand = (name, more) =>
        humanTimingHold(duel(more), seat, { location: L.HAND }, name, false, L);
      expect(holdsInHand("Poison of the Old Man")).toBe(true);
      expect(holdsInHand("Magical Dimension")).toBe(true);
      // Controls: Main Phase 1, their turn, an answer to a chain link, a sim that switches the rule off.
      expect(holdsInHand("Magical Dimension", { phase: MAIN1 })).toBe(false);
      expect(holdsInHand("Magical Dimension", { player: 1 - seat })).toBe(
        false,
      );
      expect(
        holdsInHand("Magical Dimension", { activeChain: [{ code: 1 }] }),
      ).toBe(false);
      expect(
        holdsInHand("Magical Dimension", {
          cpuReviewRules: { handDrawHold: false },
        }),
      ).toBe(false);
    });

    it("Raigeki is held against monsters our attacker beats anyway", () => {
      const value = (more) =>
        handValue(seat, {
          hand: ["Raigeki", "Dark Hole"],
          own: ["Blue-Eyes White Dragon"],
          enemy: ["Summoned Skull", "Gemini Elf"],
          ...more,
        });
      expect(value()).toBeLessThan(0);
      expect(value({ rules: { raigekiHold: false } })).toBeGreaterThan(0);
      // Controls: three monsters, or an attacker they beat.
      expect(
        value({ enemy: ["Summoned Skull", "Gemini Elf", "Dark Blade"] }),
      ).toBeGreaterThan(0);
      expect(value({ own: ["Kuriboh"] })).toBeGreaterThan(0);
    });

    it("Harpie's Feather Duster takes a single Set card ahead of a strong attack", () => {
      const value = ({ rules, attacker = "Blue-Eyes White Dragon" } = {}) => {
        const { e, put, me, foe, ctx } = board(seat);
        e.cpuReviewRules = rules;
        const duster = put("Harpie's Feather Duster", me, L.HAND);
        put(attacker, me, L.MZONE, { sequence: 0 });
        put("Waboku", foe, L.SZONE, { sequence: 0, position: SET });
        return ctx(idle(me, { activates: [duster] })).activation(duster);
      };
      expect(value()).toBeGreaterThan(0);
      expect(value({ rules: { dusterOne: false } })).toBeLessThan(0);
      expect(value({ attacker: "Kuriboh" })).toBeLessThan(0);
    });

    it("a Spell without a use is Set as a bluff on an empty back row", () => {
      const POLY = { code: "Polymerization" };
      const sets = [{ code: "Raigeki" }, { code: "De-Spell" }];
      const index = (back, cardsToSet = sets) =>
        bluffSetIndex(
          { name: (code) => code, query: () => back },
          seat,
          cardsToSet,
          L,
        );
      expect(index([])).toBe(1);
      expect(index([{ position: FACE_UP }])).toBe(1);
      expect(index([{ position: SET }])).toBe(-1);
      expect(index([], [{ code: "Raigeki" }])).toBe(-1);
      // The only Polymerization stays in hand for the Fusion Summon.
      expect(index([], [POLY])).toBe(-1);
      expect(index([], [POLY, POLY])).toBe(0);
    });

    it("a sim can switch a rule per seat; otherwise the default applies", () => {
      const cpuReviewRules = {
        probeOrder: seat ? [true, false] : [false, true],
      };
      expect(humanRule({ cpuReviewRules }, seat, "probeOrder")).toBe(false);
      expect(humanRule({}, seat, "probeOrder")).toBe(HUMAN_RULES.probeOrder);
    });
  });
}
