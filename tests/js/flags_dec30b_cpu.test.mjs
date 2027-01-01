// CPU rules and a randomized card from the flags sent after 0.2.73 (Dec 30). Boards from cpu-board.mjs.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { I, L, M, MobileDuel, R } from "../../android/web/src/engine/duel.js";
import { board, chainPrompt, id, idle, link } from "./cpu-board.mjs";

const FACE_UP_SPELL = 5;
const FACE_UP_ATTACK = 1;
const FACE_UP_DEFENSE = 4;
const FACE_DOWN_DEFENSE = 8;
// The engine's hint for "select the attack target".
const SELECT_ATTACK_TARGET = 549;
const BATTLE_STEP = 0x10;
const MAIN_PHASE_2 = 0x100;

for (const seat of [0, 1])
  describe(`flags after 0.2.73 (seat ${seat})`, () => {
    it("attacks a known Set Marshmallon while Skill Drain is up", () => {
      const score = (drained) => {
        const b = board(seat, { phase: BATTLE_STEP });
        const attacker = b.put("Summoned Skull", b.me, L.MZONE);
        const wall = b.put("Marshmallon", b.foe, L.MZONE, {
          position: FACE_DOWN_DEFENSE,
        });
        b.e.knownFieldCard = () => wall.code;
        if (drained)
          b.put("Skill Drain", b.me, L.SZONE, { position: FACE_UP_SPELL });
        return b.ctx().attackScore(attacker, wall, { dmg: 0 });
      };
      expect(score(true)).toBeGreaterThan(score(false));
    });

    it("does not spend Tribute to the Doomed on Exodia Necross", () => {
      const b = board(seat);
      const spell = b.put("Tribute to the Doomed", b.me, L.HAND);
      const necross = b.put("Exodia Necross", b.foe, L.MZONE);
      const skull = b.put("Summoned Skull", b.foe, L.MZONE);
      const smart = b.ctx();
      expect(smart.removalAffects(spell, necross)).toBe(false);
      expect(smart.removalAffects(spell, skull)).toBe(true);
    });

    it("breaks a tie between two targets by ATK", () => {
      const b = board(seat);
      const gadget = b.put("Yellow Gadget", b.foe, L.MZONE);
      const drillago = b.put("Drillago", b.foe, L.MZONE, { attack: 2200 });
      const score = (c) => b.ctx().targetScore("Tribute to the Doomed", c, {});
      expect(score(drillago)).toBeGreaterThan(score(gadget));
    });

    it("keeps Solemn Judgment for more than a small Normal Monster", () => {
      const solemn = (cardName) => {
        const b = board(seat, { player: 1 - seat });
        const summoned = b.put(cardName, b.foe, L.MZONE);
        const card = b.put("Solemn Judgment", b.me, L.SZONE);
        Object.assign(b.e, {
          chainDepth: 0,
          summoningPlayer: b.foe,
          lastSummoned: [summoned],
        });
        return b.ctx(chainPrompt(seat, [card])).activation(card, true);
      };
      expect(solemn("Divine Dragon Ragnarok")).toBeLessThan(0);
      expect(solemn("Summoned Skull")).toBeGreaterThan(0);
    });

    it("lets a small Equip Spell through when it changes no battle", () => {
      const typhoon = (guard) => {
        const b = board(seat, { player: 1 - seat });
        const fairy = b.put("Hysteric Fairy", b.foe, L.MZONE);
        const bow = b.put("Silver Bow and Arrow", b.foe, L.SZONE, {
          position: FACE_UP_SPELL,
        });
        b.put(guard, b.me, L.MZONE);
        const card = b.put("Mystical Space Typhoon", b.me, L.SZONE);
        Object.assign(b.e, {
          chainDepth: 1,
          effect: { code: bow.code, player: b.foe },
          activeChain: [link(bow, b.foe, [fairy])],
        });
        return b.ctx(chainPrompt(seat, [card])).activation(card, true);
      };
      expect(typhoon("Kuriboh")).toBeLessThan(0);
      // 1900 ATK beats Hysteric Fairy only while it has no Equip Spell.
      expect(typhoon("Vorse Raider")).toBeGreaterThan(0);
    });

    it("keeps Book of Moon for the stronger attacker", () => {
      const moon = (waiting) => {
        const b = board(seat, { player: 1 - seat, phase: BATTLE_STEP });
        const mask = b.put("Mask of Darkness", b.foe, L.MZONE);
        b.put("D.D. Warrior Lady", b.foe, L.MZONE, {
          attack_count: waiting ? 0 : 1,
        });
        const card = b.put("Book of Moon", b.me, L.SZONE);
        b.e.attackCard = mask;
        return b.ctx(chainPrompt(seat, [card])).activation(card, true);
      };
      expect(moon(true)).toBeLessThan(0);
      expect(moon(false)).toBeGreaterThan(0);
    });

    it("does not Ritual Summon a plain monster that loses to theirs", () => {
      const ritual = (threat) => {
        const b = board(seat);
        b.put(threat, b.foe, L.MZONE);
        const spell = b.put("Revival of Dokurorider", b.me, L.HAND);
        for (const cardName of [
          "Dokurorider",
          "Chaosrider Gustaph",
          "Goblin Zombie",
          "Dark Assailant",
        ])
          b.put(cardName, b.me, L.HAND);
        return b.ctx(idle(seat, { activates: [spell] })).activation(spell);
      };
      expect(ritual("Blue-Eyes White Dragon")).toBeLessThan(0);
      expect(ritual("Kuriboh")).toBeGreaterThan(0);
    });

    it("does not use Overpowering Eye on the turn without an attack", () => {
      const eye = (turn) => {
        const b = board(seat, { turn });
        b.e.aiModifiers.firstPlayer = 1;
        b.put("Regenerating Mummy", b.me, L.MZONE);
        b.put("Ojama Token", b.foe, L.MZONE);
        const spell = b.put("Overpowering Eye", b.me, L.HAND);
        return b.ctx(idle(seat, { activates: [spell] })).activation(spell);
      };
      expect(eye(2)).toBeLessThan(0);
      expect(eye(4)).toBeGreaterThan(0);
    });

    it("Summons Gradius to attack once the way is clear and Waboku is ready", () => {
      const gradiusSet = (trap) => {
        const b = board(seat);
        b.put("Mechanicalchaser", b.me, L.MZONE);
        b.put("Legion the Fiend Jester", b.foe, L.MZONE);
        if (trap) b.put("Waboku", b.me, L.HAND);
        const gradius = b.put("Gradius", b.me, L.HAND);
        return b
          .ctx(idle(seat, { summons: [gradius], monster_sets: [gradius] }))
          .preferSet(gradius);
      };
      expect(gradiusSet(true)).toBe(false);
      expect(gradiusSet(false)).toBe(true);
    });

    it("keeps a monster Ninjitsu Art of Decoy guards", () => {
      const worth = (guarded) => {
        const b = board(seat);
        const ninja = b.put("Strike Ninja", b.me, L.MZONE);
        const trap = b.put("Ninjitsu Art of Decoy", b.me, L.SZONE, {
          position: FACE_UP_SPELL,
        });
        b.put("Blue-Eyes White Dragon", b.foe, L.MZONE);
        b.e.queriedTargets = (card) =>
          guarded && card.code === trap.code ? [ninja] : null;
        const roc = b.put("Roc from the Valley of Haze", b.me, L.HAND);
        return b.ctx(idle(seat, { summons: [roc] })).tributeWorth(roc);
      };
      expect(worth(true)).toBe(false);
      expect(worth(false)).not.toBe(false);
    });

    it("does not Tribute a Snatch Stolen Mobius to Set Morinphen", () => {
      const worth = (snatched) => {
        const b = board(seat, { phase: MAIN_PHASE_2 });
        const mobius = b.put("Mobius the Frost Monarch", b.me, L.MZONE, {
          owner: b.foe,
        });
        if (snatched)
          b.put("Snatch Steal", b.me, L.SZONE, {
            position: FACE_UP_SPELL,
            equipCard: mobius,
          });
        b.put("Orca Mega-Fortress of Darkness", b.foe, L.MZONE);
        const fiend = b.put("Morinphen", b.me, L.HAND);
        return b
          .ctx(idle(seat, { monster_sets: [fiend] }))
          .tributeWorth(fiend, true);
      };
      expect(worth(true)).toBe(false);
      expect(worth(false)).not.toBe(false);
    });

    it("plans no Gilasaurus for a Zaborg with nothing to destroy", () => {
      const line = (facing) => {
        const b = board(seat);
        const dinosaur = b.put("Gilasaurus", b.me, L.HAND);
        const zaborg = b.put("Zaborg the Thunder Monarch", b.me, L.HAND);
        if (facing) b.put("Summoned Skull", b.foe, L.MZONE);
        return b
          .ctx(idle(seat, { special_summons: [dinosaur], summons: [dinosaur] }))
          .comboChoice(() => true)
          ?.payoff?.some((c) => c.code === zaborg.code);
      };
      expect(line(false)).toBeFalsy();
    });

    it("attacks the Token in Attack Position, not its twin in Defense", () => {
      const b = board(seat, { phase: BATTLE_STEP });
      const lady = b.put("D.D. Warrior Lady", b.me, L.MZONE);
      const tokens = [FACE_UP_DEFENSE, FACE_UP_ATTACK].map((position) =>
        b.put("Sheep Token", b.foe, L.MZONE, { position }),
      );
      Object.assign(b.e, {
        selectionHint: SELECT_ATTACK_TARGET,
        attacker: { player: b.me, sequence: lady.sequence, attack: 1500 },
      });
      const answer = b.e.auto({
        type: M.SELECT_CARD,
        player: seat,
        min: 1,
        max: 1,
        selects: tokens,
      });
      expect(answer.indicies).toEqual([1]);
    });

    it("leaves a Spirit that has attacked to return by itself", () => {
      const b = board(seat, { player: 1 - seat, phase: BATTLE_STEP });
      const priest = b.put("Asura Priest", b.foe, L.MZONE, { attack_count: 1 });
      const token = b.put("Gemini Elf", b.foe, L.MZONE);
      b.e.spiritReturns = (c) => c.code === priest.code;
      const score = (c) => b.ctx().targetScore("Hane-Hane", c, {});
      expect(score(token)).toBeGreaterThan(score(priest));
    });
  });

describe("randomized Spirit Reaper effect", () => {
  const ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  );
  const read = (p) =>
    fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, "");
  const json = (p) => JSON.parse(read(p));
  const REAPER = 191999302;
  const STONE = id("Giant Soldier of Stone");
  const AXE = id("Axe of Despair");
  const EFFECT_MONSTER = 0x21;
  const MAX_PROMPTS = 60;

  /** Equips Axe of Despair to the monster `aimed` and tells whether the randomized monster is still on the field. */
  async function survivesAxeOn(aimed) {
    const meta = json("android/web/public/content.json");
    const duel = await new MobileDuel([...meta.cards, ...meta.tokenCards]).init(
      [
        json("android/web/public/engine-data.json"),
        {
          ...json("android/web/public/scripts.json"),
          "randomizer.lua": read("assets/data/randomizer/randomizer.lua"),
        },
      ],
    );
    duel.cards.set(REAPER, {
      id: REAPER,
      name: "Randomized",
      desc: "",
      type: "Effect Monster",
    });
    duel.data = {
      ...duel.data,
      [REAPER]: { ...duel.data[STONE], code: REAPER, type: EFFECT_MONSTER },
    };
    duel.scripts[`c${REAPER}.lua`] =
      `if not Randomizer then Duel.LoadScript("randomizer.lua") end
local s,id=GetID()
s.rand={slot="m_main",frame="effect",conds={},costs={},acts={{k="self_destroy_when_targeted"}},limits={},others={}}
function s.initial_effect(c) Randomizer.Build(c,s,id) end`;
    const setup = `
local done=false
local e=Effect.GlobalEffect()
e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS)
e:SetCode(EVENT_PHASE_START+PHASE_MAIN1)
e:SetOperation(function()
 if done then return end done=true
 for _,code in ipairs({${REAPER},${STONE}}) do
  local card=Duel.GetFirstMatchingCard(Card.IsCode,0,LOCATION_DECK|LOCATION_HAND,0,nil,code)
  Duel.MoveToField(card,0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true)
 end
 Duel.SendtoHand(Duel.GetFirstMatchingCard(Card.IsCode,0,LOCATION_DECK,0,nil,${AXE}),nil,REASON_RULE)
end)
Duel.RegisterEffect(e,0)`;
    const filler = Array(20).fill(STONE);
    duel.start(
      [REAPER, AXE, ...filler],
      filler,
      8000,
      8000,
      5,
      12345,
      [],
      [],
      setup,
      5,
    );
    let used = false;
    for (let i = 0; i < MAX_PROMPTS && duel.pending; i++) {
      const m = duel.pending;
      if (m.type === M.SELECT_IDLECMD && m.player === 0) {
        if (used) break;
        used = true;
        duel.respond({
          type: R.SELECT_IDLECMD,
          action: I.SELECT_ACTIVATE,
          index: m.activates.findIndex((c) => c.code === AXE),
        });
      } else if (m.type === M.SELECT_CARD && m.player === 0)
        duel.respond({
          type: R.SELECT_CARD,
          indicies: [m.selects.findIndex((c) => c.code === aimed)],
        });
      else if (m.type === M.SELECT_CHAIN && !m.forced)
        duel.respond({ type: R.SELECT_CHAIN, index: null });
      else duel.respond(duel.auto());
    }
    expect(duel.errors || []).toEqual([]);
    expect(
      duel.query(0, L.SZONE).some((c) => c?.code === AXE) || aimed === REAPER,
    ).toBe(true);
    return duel.query(0, L.MZONE).some((c) => c?.code === REAPER);
  }

  it("is destroyed only when it is the target itself", async () => {
    expect(await survivesAxeOn(STONE)).toBe(true);
    expect(await survivesAxeOn(REAPER)).toBe(false);
  });
});
