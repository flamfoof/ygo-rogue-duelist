// Effect tests for the original Midnight Games script batch in the Draft engine.
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition as P,
  OcgResponseType as R,
  SelectIdleCMDAction as I,
} from "../../android/web/vendor/package/dist/index.js";
import {
  CARDS,
  activate,
  attackOffering,
  count,
  duelWith,
  engine,
  find,
  handSize,
  passAnswer,
  passUntil,
  summon,
} from "./onslaught-script.mjs";

const describeEngine = engine ? describe : describe.skip;
const [WOLF, FROG, NAME, CUCKOO, CHEAT] = [
  190000600, 190000601, 190000602, 190000603, 190000604,
];
const RPS = 190000609;
const TRUTH = 190000610;
const DIP = 190000611;
const AUCTION = 190000612;
const [
  SIMON,
  FALL,
  FOLLOW,
  FIND,
  DO_OVER,
  CHAIRS,
  CONTINUES,
  ADMIT,
  SCOOP,
  DARTS,
  COSTUME,
  TRAIN,
  HUNT,
  FINALE,
  TICKET,
  HAUNTED,
  ENCORE,
] = Array.from({ length: 17 }, (_, i) => 190000617 + i);
const { geminiElf, mysticalElf, summonedSkull, darkHole, upstartGoblin } =
  CARDS;
const monster = (d, p, card, i = 0, pos = P.FACEUP_ATTACK) =>
  d.addCard(p, card, L.MZONE, i, pos);
const hand = (d, p, card) => d.addCard(p, card, L.HAND);
const gy = (d, p, card) => d.addCard(p, card, L.GRAVE);
const set = (d, p, card, slot = 0) =>
  d.addCard(p, card, L.SZONE, slot, P.FACEDOWN);
const card = (d, p, loc, id) => find(d, p, loc, id);
const fixedRolls = (d, kind, rolls) =>
  d.lua(`
local e=Effect.GlobalEffect()
e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
e:SetCode(EFFECT_TOSS_${kind}_CHOOSE)
e:SetOperation(function() Duel.Set${kind === "COIN" ? "Coin" : "Dice"}Result(${rolls.join(",")}) end)
Duel.RegisterEffect(e,0)
`);

function finish(d, choose, until = () => true) {
  for (let i = 0; i < 150; i++) {
    const { prompt, result } = d.run();
    if (result) throw Error("Duel ended before the effect was checked");
    if (prompt.type === M.SELECT_IDLECMD && until(d, prompt)) return prompt;
    d.respond(choose?.(prompt) || passAnswer(prompt));
  }
  throw Error("The action did not finish");
}

function play(d, id, choose, turn = 1) {
  const ready = passUntil(d, turn);
  const index = ready.activates.findIndex((c) => c.code === id);
  expect(index, `Card ${id} did not offer its effect`).toBeGreaterThanOrEqual(
    0,
  );
  d.respond({ type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index });
  return finish(d, choose);
}

const yn = (yes) => (p) =>
  p.type === M.SELECT_YESNO
    ? { type: R.SELECT_YESNO, yes }
    : p.type === M.SELECT_EFFECTYN
      ? { type: R.SELECT_EFFECTYN, yes }
      : null;
const option = (index) => (p) =>
  p.type === M.SELECT_OPTION ? { type: R.SELECT_OPTION, index } : null;
const number = (value) => (p) =>
  p.type === M.ANNOUNCE_NUMBER ? { type: R.ANNOUNCE_NUMBER, value } : null;
const chain = (id, p) => {
  if (p.type !== M.SELECT_CHAIN) return null;
  const index = p.selects.findIndex((c) => c.code === id);
  return index >= 0 ? { type: R.SELECT_CHAIN, index } : null;
};
const clean = (d) => expect(d.errors).toEqual([]);

describeEngine("Original Midnight Games card effects", () => {
  it("Mister Wolf doubles its original ATK after gaining six more counters", () => {
    const d = duelWith((d) => {
      hand(d, 0, WOLF);
      monster(d, 0, mysticalElf);
      fixedRolls(d, "DICE", [6]);
    });
    summon(d, passUntil(d, 1), WOLF);
    passUntil(d, 4);
    const wolf = card(d, 0, L.MZONE, WOLF);
    expect(wolf.attack).toBe(2 * engine.cardData[WOLF].attack);
    clean(d);
  });

  it("Leapfrog passes to the other player after a direct attack", () => {
    const d = duelWith((d) => monster(d, 1, FROG));
    attackOffering(d, passUntil(d, 2), FROG, 3);
    expect(card(d, 0, L.MZONE, FROG)?.attack).toBe(
      engine.cardData[FROG].attack + 300,
    );
    clean(d);
  });

  it("the Nameless Hourfae lets the opponent guess its number", () => {
    const d = duelWith((d) => hand(d, 0, NAME));
    summon(d, passUntil(d, 1), NAME);
    passUntil(d, 2);
    expect(card(d, 0, L.GRAVE, NAME)).toBeDefined();
    clean(d);
  });

  it("Cuckoo summons itself onto a rival's board and draws for its owner", () => {
    const d = duelWith((d) => hand(d, 0, CUCKOO));
    const ready = passUntil(d, 1);
    const index = ready.special_summons.findIndex((c) => c.code === CUCKOO);
    expect(index).toBeGreaterThanOrEqual(0);
    d.respond({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_SPECIAL_SUMMON,
      index,
    });
    finish(d);
    const before = handSize(d, 0);
    expect(card(d, 1, L.MZONE, CUCKOO)?.position).toBe(P.FACEUP_DEFENSE);
    passUntil(d, 3);
    expect(handSize(d, 0)).toBe(before + 1);
    clean(d);
  });

  it("the Cheater gains ATK from all three Balloon Darts tosses", () => {
    const d = duelWith((d) => {
      monster(d, 0, CHEAT);
      hand(d, 0, DARTS);
      set(d, 1, upstartGoblin);
      fixedRolls(d, "COIN", [1, 1, 1]);
    });
    play(d, DARTS);
    expect(card(d, 0, L.MZONE, CHEAT)?.attack).toBe(
      engine.cardData[CHEAT].attack + 600,
    );
    clean(d);
  });

  it("Rock wins a tie and clears the other field", () => {
    const d = duelWith((d) => {
      hand(d, 0, RPS);
      monster(d, 1, geminiElf);
    });
    play(d, RPS, option(0));
    expect(card(d, 1, L.GRAVE, geminiElf)).toBeDefined();
    clean(d);
  });

  it("Truth puts one revealed card back into the opponent's Deck", () => {
    const d = duelWith((d) => hand(d, 0, TRUTH));
    passUntil(d, 1);
    const before = handSize(d, 1);
    play(d, TRUTH, option(0));
    expect(handSize(d, 1)).toBe(before - 1);
    clean(d);
  });

  it("Lucky Dip deals out odd hands evenly and draws one card for its user", () => {
    const d = duelWith((d) => {
      hand(d, 0, DIP);
    });
    passUntil(d, 1);
    const before = handSize(d, 0) + handSize(d, 1) - 1;
    expect(before % 2).toBe(1);
    play(d, DIP);
    expect(handSize(d, 0)).toBe((before + 1) / 2);
    expect(handSize(d, 1)).toBe((before + 1) / 2);
    clean(d);
  });

  it("the Auction charges both bids and gives both cards to the winner", () => {
    const d = duelWith((d) => hand(d, 0, AUCTION));
    passUntil(d, 1);
    const before = handSize(d, 0);
    play(d, AUCTION, number(1));
    expect(d.lifePoints.slice(0, 2)).toEqual([7500, 7500]);
    expect(handSize(d, 0)).toBe(before + 1);
    clean(d);
  });

  it("Simon Says makes the opposing monster sit", () => {
    const d = duelWith((d) => {
      hand(d, 0, SIMON);
      monster(d, 1, geminiElf);
    });
    play(d, SIMON, option(0));
    expect(card(d, 1, L.MZONE, geminiElf)?.position).toBe(P.FACEUP_DEFENSE);
    clean(d);
  });

  it("We All Fall Down turns both sides face-down after an attack", () => {
    const d = duelWith((d) => {
      set(d, 0, FALL);
      monster(d, 0, mysticalElf);
      monster(d, 1, geminiElf);
    });
    expect(attackOffering(d, passUntil(d, 2), FALL, 3).offered).toBe(true);
    expect(card(d, 0, L.MZONE, mysticalElf)?.position).toBe(P.FACEDOWN_DEFENSE);
    expect(card(d, 1, L.MZONE, geminiElf)?.position).toBe(P.FACEDOWN_DEFENSE);
    clean(d);
  });

  it("Follow the Leader pays 200 per Level and matches the summon", () => {
    const d = duelWith((d) => {
      set(d, 0, FOLLOW);
      hand(d, 0, mysticalElf);
      hand(d, 1, geminiElf);
    });
    activate(d, passUntil(d, 1), FOLLOW);
    const ready = passUntil(d, 2);
    d.respond({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_SUMMON,
      index: ready.summons.findIndex((c) => c.code === geminiElf),
    });
    finish(d, (p) => chain(FOLLOW, p) || yn(true)(p));
    expect(card(d, 0, L.MZONE, mysticalElf)).toBeDefined();
    expect(d.lifePoints[0]).toBe(7200);
    clean(d);
  });

  it("Finders Keepers takes a card just destroyed and sent to the opposing GY", () => {
    const d = duelWith((d) => {
      set(d, 0, FIND);
      hand(d, 0, darkHole);
      monster(d, 4, geminiElf);
    });
    play(d, darkHole, (p) => chain(FIND, p), 4);
    expect(card(d, 0, L.HAND, geminiElf)).toBeDefined();
    clean(d);
  });

  it("Do-Over restores LP paid by an effect that turn", () => {
    const d = duelWith((d) => {
      set(d, 0, DO_OVER);
      hand(d, 0, AUCTION);
    });
    play(d, AUCTION, number(1), 4);
    expect(d.lifePoints[0]).toBe(7500);
    play(d, DO_OVER, null, 4);
    expect(d.lifePoints[0]).toBe(8000);
    clean(d);
  });

  it("Musical Chairs eliminates tied low rolls and pays the last monster's controller", () => {
    const d = duelWith((d) => {
      set(d, 0, CHAIRS);
      monster(d, 0, mysticalElf);
      monster(d, 0, summonedSkull, 1);
      monster(d, 1, geminiElf);
      fixedRolls(d, "DICE", [1, 1, 6]);
    });
    const before = handSize(d, 1);
    play(d, CHAIRS, null, 1);
    passUntil(d, 2);
    expect(card(d, 0, L.GRAVE, mysticalElf)).toBeDefined();
    expect(card(d, 0, L.GRAVE, summonedSkull)).toBeDefined();
    expect(card(d, 0, L.GRAVE, CHAIRS)).toBeDefined();
    expect(handSize(d, 1)).toBeGreaterThan(before);
    clean(d);
  });

  it("the Festival returns a different named Spell from the GY free", () => {
    const d = duelWith((d) => {
      hand(d, 0, CONTINUES);
      gy(d, 0, ADMIT);
    });
    play(d, CONTINUES);
    finish(
      d,
      (p) => chain(CONTINUES, p) || yn(true)(p),
      (d) => d.game.turn >= 2,
    );
    expect(card(d, 0, L.HAND, ADMIT)).toBeDefined();
    expect(d.lifePoints[0]).toBe(8000);
    clean(d);
  });

  it("Admit One searches a Festival card from the Deck", () => {
    const d = duelWith((d) => hand(d, 0, ADMIT), {
      decks: [
        { main: [DARTS, ...Array(20).fill(mysticalElf)], extra: [] },
        ...Array(2).fill({ main: Array(20).fill(mysticalElf), extra: [] }),
      ],
    });
    expect(card(d, 0, L.HAND, DARTS)).toBeUndefined();
    play(d, ADMIT);
    expect(card(d, 0, L.HAND, DARTS)).toBeDefined();
    clean(d);
  });

  it("Goldfish Scoop draws even when you stop before a die roll", () => {
    const d = duelWith((d) => hand(d, 0, SCOOP));
    passUntil(d, 1);
    const before = handSize(d, 0);
    play(d, SCOOP, yn(false));
    expect(handSize(d, 0)).toBe(before);
    clean(d);
  });

  it("Balloon Darts removes an opposing Spell and draws with three heads", () => {
    const d = duelWith((d) => {
      hand(d, 0, DARTS);
      set(d, 1, upstartGoblin);
      fixedRolls(d, "COIN", [1, 1, 1]);
    });
    passUntil(d, 1);
    const before = handSize(d, 0);
    play(d, DARTS);
    expect(card(d, 1, L.GRAVE, upstartGoblin)).toBeDefined();
    expect(handSize(d, 0)).toBe(before);
    clean(d);
  });

  it("Costume Swap trades the target monsters' ATK", () => {
    const d = duelWith((d) => {
      hand(d, 0, COSTUME);
      monster(d, 0, mysticalElf);
      monster(d, 1, geminiElf);
    });
    play(d, COSTUME);
    expect(card(d, 0, L.MZONE, mysticalElf)?.attack).toBe(1900);
    expect(card(d, 1, L.MZONE, geminiElf)?.attack).toBe(800);
    clean(d);
  });

  it("Ghost Train summons one monster each from the other GY", () => {
    const d = duelWith((d) => {
      hand(d, 0, TRAIN);
      gy(d, 0, mysticalElf);
      gy(d, 1, geminiElf);
    });
    play(d, TRAIN);
    expect(card(d, 0, L.MZONE, geminiElf)).toBeDefined();
    expect(card(d, 1, L.MZONE, mysticalElf)).toBeDefined();
    clean(d);
  });

  it("Scavenger Hunt pays the first player who Tribute Summons", () => {
    const d = duelWith((d) => {
      hand(d, 0, HUNT);
      hand(d, 0, summonedSkull);
      monster(d, 0, mysticalElf);
    });
    const ready = play(d, HUNT);
    const before = handSize(d, 0);
    summon(d, ready, summonedSkull);
    expect(handSize(d, 0)).toBe(before);
    const paid = d.messages.filter((m) => m.type === M.DRAW && m.player === 0);
    expect(paid.at(-1).drawn).toHaveLength(1);
    clean(d);
  });

  it("Grand Finale banishes Festival cards for 500 damage each", () => {
    const d = duelWith((d) => {
      hand(d, 0, FINALE);
      gy(d, 0, DARTS);
      gy(d, 0, ADMIT);
    });
    play(d, FINALE);
    expect(count(d, 0, L.REMOVED)).toBe(2);
    expect(d.lifePoints[1]).toBe(7000);
    clean(d);
  });

  it("No Ticket negates the opponent's Spell when they refuse to pay", () => {
    const d = duelWith((d) => {
      set(d, 0, TICKET);
      hand(d, 1, upstartGoblin);
    });
    play(d, upstartGoblin, (p) => chain(TICKET, p) || yn(false)(p), 2);
    expect(card(d, 0, L.GRAVE, TICKET)).toBeDefined();
    expect(card(d, 1, L.GRAVE, upstartGoblin)).toBeDefined();
    expect(d.lifePoints[0]).toBe(8000);
    clean(d);
  });

  it("Haunted House scares a low-level attacker back to hand", () => {
    const d = duelWith((d) => {
      set(d, 0, HAUNTED);
      monster(d, 1, geminiElf);
      fixedRolls(d, "DICE", [1]);
    });
    expect(attackOffering(d, passUntil(d, 2), HAUNTED, 3).offered).toBe(true);
    expect(card(d, 1, L.HAND, geminiElf)).toBeDefined();
    clean(d);
  });

  it("Encore banishes and resolves a Festival Normal Spell", () => {
    const d = duelWith((d) => {
      set(d, 0, ENCORE);
      gy(d, 0, SCOOP);
    });
    passUntil(d, 4);
    const before = handSize(d, 0);
    play(d, ENCORE, yn(false), 4);
    expect(card(d, 0, L.REMOVED, SCOOP)).toBeDefined();
    expect(handSize(d, 0)).toBe(before + 1);
    clean(d);
  });
});
