// Exercises the eight Midnight Games scripts added after the initial card batch.
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgPosition as P,
  OcgQueryFlags as Q,
} from "../../android/web/vendor/package/dist/index.js";
import {
  CARDS,
  activate,
  attackOffering,
  attacks,
  duelWith,
  engine,
  find,
  handSize,
  passUntil,
} from "./onslaught-script.mjs";

const FIRST_CARD = 190000600;
const CARD_COUNT = 34;
const SANDMAN = 190000605;
const GRANDMOTHER = 190000606;
const GRANDFATHER = 190000607;
const CROWN = 190000608;
const PARCEL = 190000613;
const TUG = 190000614;
const RACE = 190000615;
const PROMISE = 190000616;
const { geminiElf, mysticalElf, summonedSkull } = CARDS;
const monster = (d, side, code, slot = 0) =>
  d.addCard(side, code, L.MZONE, slot, P.FACEUP_ATTACK);
const spell = (d, code) => d.addCard(0, code, L.HAND);
const inGrave = (d, side, code) => find(d, side, L.GRAVE, code);
// Fix the toss at the engine's usual replacement hook to exercise both outcomes.
const fixedCoin = (d, heads) =>
  d.lua(`
  local e=Effect.GlobalEffect()
  e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
  e:SetCode(EFFECT_TOSS_COIN_CHOOSE)
  e:SetOperation(function() Duel.SetCoinResult(${heads ? "COIN_HEADS" : "COIN_TAILS"}) end)
  Duel.RegisterEffect(e,0)
`);
const describeEngine = engine ? describe : describe.skip;

describeEngine("Midnight Games cards", () => {
  it("loads all 34 cards with their actual engine data and scripts", () => {
    const main = Array.from({ length: CARD_COUNT }, (_, i) => FIRST_CARD + i);
    for (const code of main) {
      expect(engine.cardData[code]?.code).toBe(code);
      expect(engine.scripts[`c${code}.lua`]).toContain("initial_effect");
    }
    const d = duelWith(undefined, {
      decks: Array.from({ length: 3 }, () => ({ main, extra: [] })),
    });
    passUntil(d, 4);
    expect(d.errors).toEqual([]);
  });

  it("identifies the sitting-out seat as it changes and gives it the owed draw", () => {
    const d = duelWith();
    passUntil(d, 3); // Seat A waits while C plays B.
    d.lua("aux.OnslaughtSeatDraws(aux.OnslaughtSeat(4))");
    expect(d.errors).toEqual([]);
    const hand = handSize(d, 0);
    passUntil(d, 4); // A returns and draws the owed card plus its normal draw.
    expect(handSize(d, 0)).toBe(hand + 2);
  });

  it("Sandman keeps its target from attacking", () => {
    const d = duelWith((d) => {
      monster(d, 0, SANDMAN);
      monster(d, 1, geminiElf);
      monster(d, 1, mysticalElf, 1);
    });
    activate(d, passUntil(d, 1), SANDMAN, geminiElf);
    expect(attacks(d, passUntil(d, 2)).map((c) => c.code)).toEqual([
      mysticalElf,
    ]);
  });

  it("Grandmother tosses a coin after an attack and destroys the attacker on heads", () => {
    for (const heads of [false, true]) {
      const d = duelWith((d) => {
        d.addCard(0, GRANDMOTHER, L.MZONE, 0, P.FACEUP_DEFENSE);
        monster(d, 1, geminiElf);
        fixedCoin(d, heads);
      });
      const result = attackOffering(d, passUntil(d, 2), GRANDMOTHER, 3);
      expect(result.offered).toBe(true);
      expect(Boolean(inGrave(d, 1, geminiElf))).toBe(heads);
      expect(d.errors).toEqual([]);
    }
  });

  it("Grandfather gains ATK per completed turn up to the cap", () => {
    const d = duelWith((d) => monster(d, 0, GRANDFATHER));
    passUntil(d, 1);
    expect(find(d, 0, L.MZONE, GRANDFATHER).attack).toBe(800);
    passUntil(d, 4);
    expect(find(d, 0, L.MZONE, GRANDFATHER).attack).toBe(1100);
    passUntil(d, 16);
    expect(find(d, 0, L.MZONE, GRANDFATHER).attack).toBe(2100);
  });

  it("the Crown follows the victor with a larger bonus", () => {
    const d = duelWith((d) => {
      monster(d, 0, geminiElf);
      monster(d, 1, summonedSkull);
      spell(d, CROWN);
    });
    activate(d, passUntil(d, 1), CROWN, geminiElf);
    expect(find(d, 0, L.MZONE, geminiElf).attack).toBe(2400);
    attackOffering(d, passUntil(d, 2), CROWN, 3);
    expect(find(d, 1, L.SZONE, CROWN)).toBeDefined();
    expect(find(d, 1, L.MZONE, summonedSkull).attack).toBe(3300);
  });

  it("Pass the Parcel skips its first End Phase and can explode on the next turn", () => {
    for (const heads of [false, true]) {
      const d = duelWith((d) => {
        spell(d, PARCEL);
        fixedCoin(d, heads);
      });
      activate(d, passUntil(d, 1), PARCEL);
      passUntil(d, 2);
      expect(find(d, 0, L.SZONE, PARCEL)).toBeDefined();
      passUntil(d, 3);
      expect(Boolean(inGrave(d, 0, PARCEL))).toBe(heads);
      expect(d.lifePoints[1]).toBe(heads ? 6000 : 8000);
      expect(d.errors).toEqual([]);
    }
  });

  it("Tug of War transfers a monster after two winning pulls", () => {
    const d = duelWith((d) => {
      monster(d, 0, geminiElf);
      monster(d, 1, mysticalElf);
      spell(d, TUG);
    });
    activate(d, passUntil(d, 1), TUG);
    passUntil(d, 2);
    expect(find(d, 0, L.SZONE, TUG)).toBeDefined();
    passUntil(d, 3);
    expect(inGrave(d, 0, TUG)).toBeDefined();
    expect(find(d, 0, L.MZONE, mysticalElf)).toBeDefined();
  });

  it("Tug of War gives the opponent a monster after two losing pulls", () => {
    const d = duelWith((d) => {
      monster(d, 0, mysticalElf);
      monster(d, 1, geminiElf);
      spell(d, TUG);
    });
    activate(d, passUntil(d, 1), TUG);
    passUntil(d, 3);
    expect(inGrave(d, 0, TUG)).toBeDefined();
    expect(find(d, 1, L.MZONE, mysticalElf)).toBeDefined();
    expect(d.errors).toEqual([]);
  });

  it("Three-Legged Race destroys the other tied monster after battle", () => {
    const d = duelWith((d) => {
      monster(d, 0, geminiElf);
      monster(d, 1, summonedSkull);
      spell(d, RACE);
    });
    activate(d, passUntil(d, 1), RACE);
    attackOffering(d, passUntil(d, 2), RACE, 3);
    expect(inGrave(d, 0, geminiElf)).toBeDefined();
    expect(inGrave(d, 1, summonedSkull)).toBeDefined();
    expect(inGrave(d, 0, RACE)).toBeDefined();
  });

  it("Pinky Promise draws on its controller's next turn when kept", () => {
    const d = duelWith((d) => spell(d, PROMISE));
    activate(d, passUntil(d, 1), PROMISE);
    const hand = handSize(d, 0);
    passUntil(d, 4);
    expect(find(d, 0, L.SZONE, PROMISE)).toBeDefined();
    passUntil(d, 5);
    expect(inGrave(d, 0, PROMISE)).toBeDefined();
    expect(handSize(d, 0)).toBe(hand);
    expect(
      d.cards(0, L.GRAVE, Q.CODE).filter((c) => c?.code === mysticalElf),
    ).toHaveLength(3);
  });

  it("Pinky Promise draws for the defender when its controller attacks", () => {
    const d = duelWith((d) => {
      monster(d, 1, geminiElf);
      d.addCard(1, PROMISE, L.HAND);
    });
    const turn = activate(d, passUntil(d, 2), PROMISE);
    const hand = handSize(d, 0);
    attackOffering(d, turn, PROMISE, 3);
    expect(inGrave(d, 1, PROMISE)).toBeDefined();
    expect(handSize(d, 0)).toBe(hand + 2);
    expect(d.errors).toEqual([]);
  });
});
