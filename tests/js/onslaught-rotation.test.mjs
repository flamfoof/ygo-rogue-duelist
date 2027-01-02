// What happens to each kind of card as the three players rotate. In the Pairs order the turns go: 1 A v B, 2 B v A,
// 3 C v B, 4 A v C, 5 C v A, 6 B v C, 7 A v B (the player named first takes the turn).
// Skipped when the engine has not been built (tools/onslaught_engine/README.md).
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition as P,
  OcgResponseType as R,
  SelectBattleCMDAction as B,
} from "../../android/web/vendor/package/dist/index.js";
import { LP_CAP } from "../../android/web/src/engine/lp-cap.js";
import {
  CARDS,
  activate,
  attackOffering,
  attacks,
  count,
  duelWith,
  engine,
  find,
  handSize,
  passAnswer,
  passToResult,
  passUntil,
  summon,
} from "./onslaught-script.mjs";

const [A, B_SEAT, C] = [0, 1, 2];
const BENCH = 4;
const END_PHASE = 0x200;
// The engine side of each seat before the first turn; C starts on the bench.
const SIDE = [0, 1, BENCH];

// `cards` = [seat, code, location, sequence, position] placed before the duel starts.
const board =
  (...cards) =>
  (duel) => {
    for (const [seat, code, location, sequence, position] of cards)
      duel.addCard(SIDE[seat], code, location, sequence, position);
  };
const spell = (seat, code, sequence = 0) => [
  seat,
  code,
  L.SZONE,
  sequence,
  P.FACEDOWN,
];
const monster = (seat, sequence = 0, position = P.FACEUP_ATTACK) => [
  seat,
  CARDS.geminiElf,
  L.MZONE,
  sequence,
  position,
];
const allElves = [monster(A), monster(B_SEAT), monster(C)];

// Who takes turn `turn`, who they face and who sits out.
function expectTurn(duel, turn, actor, facing, bench) {
  expect([duel.game.turn, ...duel.game.fight, duel.benches[0]]).toEqual([
    turn,
    actor,
    facing,
    bench,
  ]);
}

function finish(duel) {
  expect(duel.errors).toEqual([]);
  duel.destroy();
}

const describeEngine = engine ? describe : describe.skip;

describeEngine("rotating three players", () => {
  it("switches a whole-field trap off while its owner sits out", () => {
    const duel = duelWith(board(spell(A, CARDS.gravityBind), ...allElves));
    activate(duel, passUntil(duel, 1), CARDS.gravityBind);
    expect(attacks(duel, passUntil(duel, 2))).toHaveLength(0);
    const third = passUntil(duel, 3);
    expectTurn(duel, 3, C, B_SEAT, A);
    expect(attacks(duel, third)).toHaveLength(1);
    expect(attacks(duel, passUntil(duel, 4))).toHaveLength(0);
    expect(find(duel, A, L.SZONE, CARDS.gravityBind)).toBeDefined();
    finish(duel);
  });

  it("keeps a lock from a frozen player's card on its target", () => {
    const duel = duelWith(
      board(
        spell(A, CARDS.spellbindingCircle),
        monster(B_SEAT, 0),
        monster(B_SEAT, 1),
      ),
    );
    activate(
      duel,
      passUntil(duel, 1),
      CARDS.spellbindingCircle,
      CARDS.geminiElf,
    );
    expect(attacks(duel, passUntil(duel, 2))).toHaveLength(1);
    const sixth = passUntil(duel, 6);
    expectTurn(duel, 6, B_SEAT, C, A);
    expect(attacks(duel, sixth)).toHaveLength(1);
    finish(duel);
  });

  it("counts Swords of Revealing Light only while its owner is in the fight", () => {
    const duel = duelWith(board(spell(A, CARDS.swords), ...allElves));
    activate(duel, passUntil(duel, 1), CARDS.swords);
    expect(attacks(duel, passUntil(duel, 2))).toHaveLength(0);
    expect(attacks(duel, passUntil(duel, 3))).toHaveLength(1);
    // A's opponents' turns are 2, 5 and 8: the third one removes the card.
    passUntil(duel, 7);
    expect(find(duel, A, L.SZONE, CARDS.swords)).toBeDefined();
    passUntil(duel, 9);
    expect(find(duel, A, L.SZONE, CARDS.swords)).toBeUndefined();
    expect(find(duel, A, L.GRAVE, CARDS.swords)).toBeDefined();
    finish(duel);
  });

  it("takes a stolen monster to the bench with the player who stole it", () => {
    const duel = duelWith(board(spell(A, CARDS.snatchSteal), monster(B_SEAT)));
    activate(duel, passUntil(duel, 1), CARDS.snatchSteal, CARDS.geminiElf);
    expect(find(duel, A, L.MZONE, CARDS.geminiElf)).toBeDefined();
    passUntil(duel, 3);
    expect(duel.benches[0]).toBe(A);
    expect(find(duel, A, L.MZONE, CARDS.geminiElf)).toBeDefined();
    expect(count(duel, B_SEAT, L.MZONE)).toBe(0);
    passUntil(duel, 4);
    expect(find(duel, A, L.MZONE, CARDS.geminiElf)).toBeDefined();
    finish(duel);
  });

  // A stolen monster whose owner sits out, with Remove Brainwashing turned face-up.
  const brainwashed = () => {
    const duel = duelWith(
      board(
        spell(A, CARDS.snatchSteal),
        spell(B_SEAT, CARDS.removeBrainwashing),
        monster(C),
      ),
    );
    // Turn 4 is A against C: A takes C's monster. C sits out on turn 7, and B answers on turn 8.
    activate(duel, passUntil(duel, 4), CARDS.snatchSteal, CARDS.geminiElf);
    passUntil(duel, 7);
    activate(duel, passUntil(duel, 8), CARDS.removeBrainwashing);
    return duel;
  };

  // Found by a simulated match: the engine passed such a monster back and forth forever.
  it("does not hand a monster back to an owner who is sitting out", () => {
    const duel = brainwashed();
    expect(find(duel, A, L.MZONE, CARDS.geminiElf)).toBeDefined();
    finish(duel);
  });

  // Known gap: it stays with the thief. Turn 10 is the next one with both of them on the board.
  it.fails("hands it back once the owner is on the board again", () => {
    const duel = brainwashed();
    passUntil(duel, 10);
    expect(find(duel, C, L.MZONE, CARDS.geminiElf)).toBeDefined();
  });

  it("cannot revive a monster from a Graveyard that is sitting out", () => {
    const duel = duelWith(
      board(
        spell(B_SEAT, CARDS.snatchSteal),
        spell(B_SEAT, CARDS.timeMachine, 1),
        monster(A),
        [C, CARDS.summonedSkull, L.MZONE, 0, P.FACEUP_ATTACK],
      ),
    );
    activate(duel, passUntil(duel, 2), CARDS.snatchSteal, CARDS.geminiElf);
    const third = passUntil(duel, 3);
    expectTurn(duel, 3, C, B_SEAT, A);
    // C destroys the Elf B took from A: it goes to A's Graveyard, out of Time Machine's reach.
    expect(attackOffering(duel, third, CARDS.timeMachine, 4).offered).toBe(
      false,
    );
    expect(find(duel, A, L.GRAVE, CARDS.geminiElf)).toBeDefined();
    finish(duel);
  });

  it("brings face-down cards back as they were", () => {
    const duel = duelWith(
      board(spell(A, CARDS.gravityBind, 2), monster(A, 3, P.FACEDOWN_DEFENSE)),
    );
    passUntil(duel, 3);
    expect(duel.benches[0]).toBe(A);
    passUntil(duel, 4);
    const [set] = duel
      .cards(A, L.MZONE, 3)
      .flatMap((card, sequence) => (card?.code ? [[card, sequence]] : []));
    expect(set[0]).toMatchObject({ position: P.FACEDOWN_DEFENSE });
    expect(set[1]).toBe(3);
    expect(find(duel, A, L.SZONE, CARDS.gravityBind).position).toBe(P.FACEDOWN);
    finish(duel);
  });

  it("makes a skipped Draw Phase wait for its player to return", () => {
    const duel = duelWith(board(spell(B_SEAT, CARDS.timeSeal)));
    activate(duel, passUntil(duel, 2), CARDS.timeSeal);
    const before = [A, B_SEAT, C].map((seat) => handSize(duel, seat));
    passUntil(duel, 3);
    // C draws as usual, five cards and then one.
    expect(handSize(duel, C)).toBe(before[C] + 1);
    passUntil(duel, 4);
    expectTurn(duel, 4, A, C, B_SEAT);
    expect(handSize(duel, A)).toBe(before[A]);
    passUntil(duel, 7);
    expect(handSize(duel, A)).toBe(before[A] + 1);
    finish(duel);
  });

  // Viser Des destroys its target in its controller's third Standby Phase after the Summon: turn 10, when B sits out.
  const viserDes = (target) =>
    board(
      [A, CARDS.viserDes, L.HAND, 0, P.FACEDOWN],
      [B_SEAT, target, L.MZONE, 0, P.FACEUP_ATTACK],
    );

  it("destroys the card an earlier effect targeted, although it sits out", () => {
    const duel = duelWith(viserDes(CARDS.geminiElf));
    summon(duel, passUntil(duel, 1), CARDS.viserDes, CARDS.geminiElf);
    passUntil(duel, 10);
    expect(duel.benches[0]).toBe(B_SEAT);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf)).toBeUndefined();
    expect(find(duel, B_SEAT, L.GRAVE, CARDS.geminiElf)).toBeDefined();
    finish(duel);
  });

  it("holds a destroyed monster's own effect until its owner's next turn", () => {
    const duel = duelWith(viserDes(CARDS.sangan));
    summon(duel, passUntil(duel, 1), CARDS.viserDes, CARDS.sangan);
    passUntil(duel, 10);
    expect(find(duel, B_SEAT, L.GRAVE, CARDS.sangan)).toBeDefined();
    let turn = 10;
    let before;
    do {
      before = count(duel, B_SEAT, L.DECK);
      passUntil(duel, ++turn);
      // Nothing searches before B takes a turn.
      if (duel.game.fight[0] !== B_SEAT)
        expect(count(duel, B_SEAT, L.DECK)).toBe(before);
    } while (duel.game.fight[0] !== B_SEAT);
    // The turn's draw and Sangan's search.
    expect(count(duel, B_SEAT, L.DECK)).toBe(before - 2);
    finish(duel);
  });

  it("leaves a sitting-out player's monsters alone when all are destroyed", () => {
    const duel = duelWith(
      board(spell(C, CARDS.darkHole), monster(A), monster(B_SEAT)),
    );
    activate(duel, passUntil(duel, 3), CARDS.darkHole);
    expect(find(duel, A, L.MZONE, CARDS.geminiElf)).toBeDefined();
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf)).toBeUndefined();
    finish(duel);
  });

  it.each([
    ["Nightmare Wheel", CARDS.nightmareWheel, CARDS.geminiElf],
    ["Mask of the Accursed", CARDS.maskOfTheAccursed, CARDS.geminiElf],
    ["Mask of Dispel", CARDS.maskOfDispel, CARDS.swords],
  ])("%s hurts only the locked card's controller", (_, lock, target) => {
    const duel = duelWith(
      board(spell(A, lock), monster(B_SEAT), [
        B_SEAT,
        CARDS.swords,
        L.SZONE,
        1,
        P.FACEUP,
      ]),
    );
    activate(duel, passUntil(duel, 1), lock, target);
    // A faces C on turn 4: nobody is hurt.
    passUntil(duel, 5);
    expect(duel.lifePoints).toEqual([8000, 8000, 8000]);
    // A takes turn 7 against B.
    passUntil(duel, 8);
    expect(duel.lifePoints).toEqual([8000, 7500, 8000]);
    finish(duel);
  });

  it("knows who sits where before the first turn", () => {
    // Exodia checks the hand as soon as it is drawn, before turn 1.
    const duel = duelWith(board([A, CARDS.exodiaHead, L.DECK]));
    passUntil(duel, 1);
    expect(find(duel, A, L.HAND, CARDS.exodiaHead)).toBeDefined();
    finish(duel);
  });

  it("keeps the Life Point cap with the player who reached it", () => {
    const toTheCap = `local e=Effect.GlobalEffect()
e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_MAIN1)
e:SetCondition(function() return Duel.GetTurnCount()==1 end)
e:SetOperation(function() Duel.Recover(0,${LP_CAP},REASON_RULE) end) Duel.RegisterEffect(e,0)`;
    const duel = duelWith((d) => {
      board(monster(C))(d);
      d.lua(toTheCap);
    });
    const attackWith = (prompt) => {
      expect(attacks(duel, prompt).length).toBe(1);
      duel.respond({
        type: R.SELECT_BATTLECMD,
        action: B.SELECT_BATTLE,
        index: 0,
      });
    };
    // On turn 3 C stands where A stood and hits B; on turn 5 C hits A, who no longer loses any.
    attackWith(passUntil(duel, 3));
    attackWith(passUntil(duel, 5));
    passUntil(duel, 7);
    expect(duel.lifePoints).toEqual([LP_CAP, 6100, 8000]);
    finish(duel);
  });

  it("removes a knocked out player and gives their opponent a card", () => {
    const duel = duelWith((d) => {
      // A has stolen nothing yet, B will take A's Elf, then attack A directly.
      board(
        spell(B_SEAT, CARDS.snatchSteal),
        monster(A, 0),
        monster(B_SEAT, 1),
        monster(C, 0),
      )(d);
      d.lua("Debug.SetPlayerInfo(0,1000,5,1)");
      d.lifePoints[A] = 1000;
    });
    const second = passUntil(duel, 2);
    const stolen = activate(duel, second, CARDS.snatchSteal, CARDS.geminiElf);
    expect(count(duel, B_SEAT, L.MZONE)).toBe(2);
    expect(attacks(duel, stolen).length).toBeGreaterThan(0);
    duel.respond({
      type: R.SELECT_BATTLECMD,
      action: B.SELECT_BATTLE,
      index: 0,
    });
    for (let step = duel.run(); duel.game.turn === 2; step = duel.run())
      duel.respond(passAnswer(step.prompt));
    expect(duel.game.alive).toEqual([false, true, true]);
    // The stolen Elf belonged to the player who is out, so it leaves with them, and Snatch Steal is discarded.
    expect(count(duel, B_SEAT, L.MZONE)).toBe(1);
    expect(find(duel, B_SEAT, L.GRAVE, CARDS.snatchSteal)).toBeDefined();
    expectTurn(duel, 3, C, B_SEAT, A);
    // Five opening cards, the turn's draw on turn 2 and the reward.
    expect(handSize(duel, B_SEAT)).toBe(7);
    passUntil(duel, 6);
    expect(duel.game.fight).not.toContain(A);
    finish(duel);
  });

  // Turn 2: B's Inaba White Rabbit attacks A directly for the last LP. Returns the Battle Phase prompt after it.
  const knockOutWithRabbit = (...cards) => {
    const duel = duelWith((d) => {
      board(
        monster(B_SEAT, 1),
        [B_SEAT, CARDS.inabaWhiteRabbit, L.HAND],
        ...cards,
      )(d);
      d.lua("Debug.SetPlayerInfo(0,500,5,1)");
      d.lifePoints[A] = 500;
    });
    const main = summon(duel, passUntil(duel, 2), CARDS.inabaWhiteRabbit);
    const index = attacks(duel, main).findIndex(
      (card) => card.code === CARDS.inabaWhiteRabbit,
    );
    duel.respond({
      type: R.SELECT_BATTLECMD,
      action: B.SELECT_BATTLE,
      index,
    });
    return { duel, battle: passToPrompt(duel, M.SELECT_BATTLECMD) };
  };
  const passToPrompt = (duel, type) => {
    for (;;) {
      const { prompt } = duel.run();
      if (prompt.type === type) return prompt;
      duel.respond(passAnswer(prompt));
    }
  };
  const toMain2 = (duel) => {
    duel.respond({ type: R.SELECT_BATTLECMD, action: B.TO_M2, index: null });
    return passToPrompt(duel, M.SELECT_IDLECMD);
  };

  it("lets the player who knocked someone out finish the turn", () => {
    const { duel, battle } = knockOutWithRabbit(monster(A), monster(C));
    expect(duel.game.alive).toEqual([false, true, true]);
    // The other monster can still attack.
    expect(battle.attacks.map((card) => card.code)).toEqual([CARDS.geminiElf]);
    const main2 = toMain2(duel);
    expectTurn(duel, 2, B_SEAT, A, C);
    expect(duel.seatOn(main2.player)).toBe(B_SEAT);
    // The rabbit returns to the hand in the End Phase.
    passUntil(duel, 3);
    expectTurn(duel, 3, C, B_SEAT, A);
    expect(find(duel, B_SEAT, L.HAND, CARDS.inabaWhiteRabbit)).toBeDefined();
    finish(duel);
  });

  it("activates nothing more for a player who was knocked out", () => {
    const { duel } = knockOutWithRabbit(
      [A, CARDS.sangan, L.MZONE, 0, P.FACEUP_ATTACK],
      [B_SEAT, CARDS.darkHole, L.HAND],
    );
    const before = duel.messages.length;
    activate(duel, toMain2(duel), CARDS.darkHole);
    const activated = duel.messages
      .slice(before)
      .filter((message) => message.type === M.CHAINING)
      .map((message) => message.code);
    // Sangan is destroyed without its search.
    expect(find(duel, A, L.GRAVE, CARDS.sangan)).toBeDefined();
    expect(activated).toEqual([CARDS.darkHole]);
    finish(duel);
  });

  it("runs the End Phase too when the turn player is the one knocked out", () => {
    const duel = duelWith((d) => {
      board(
        [A, CARDS.summonedSkull, L.MZONE, 0, P.FACEUP_ATTACK],
        monster(B_SEAT),
        monster(C),
      )(d);
      d.lua("Debug.SetPlayerInfo(1,500,5,1)");
      d.lifePoints[B_SEAT] = 500;
    });
    // B attacks into a stronger monster.
    expect(attacks(duel, passUntil(duel, 2)).length).toBe(1);
    duel.respond({
      type: R.SELECT_BATTLECMD,
      action: B.SELECT_BATTLE,
      index: 0,
    });
    const before = duel.messages.length;
    passUntil(duel, 3);
    expect(duel.game.alive).toEqual([true, false, true]);
    const ended = duel.messages
      .slice(before)
      .filter(
        (message) =>
          message.type === M.NEW_PHASE && message.phase === END_PHASE,
      );
    expect(ended).toHaveLength(1);
    expect(duel.game.turn).toBe(3);
    expect(duel.benches[0]).toBe(B_SEAT);
    finish(duel);
  });

  it.each([
    ["pairs", 44],
    ["circle", 45],
  ])("finishes Final Countdown in the %s order on turn %i", (order, turn) => {
    const duel = duelWith(board(spell(A, CARDS.finalCountdown)), { order });
    activate(duel, passUntil(duel, 1), CARDS.finalCountdown);
    expect(passToResult(duel)).toEqual({
      reason: "instant-win",
      places: [[A], [B_SEAT, C]],
    });
    expect(duel.game.turn).toBe(turn);
    finish(duel);
  });
});
