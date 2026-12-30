// Card wins, counters and once-per-duel limits with three players. In the Pairs order the turns go: 1 A v B, 2 B v A,
// 3 C v B, 4 A v C, 5 C v A, 6 B v C. C starts on the bench.
// Skipped when the engine has not been built (tools/onslaught_engine/README.md).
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
  duelWith,
  engine,
  find,
  passOffering,
  passToResult,
  passUntil,
} from "./onslaught-script.mjs";

const [A, B_SEAT, C] = [0, 1, 2];
const [SIDE_A, SIDE_B, BENCH] = [0, 1, 4];
const EXODIA = [
  CARDS.exodiaHead,
  CARDS.exodiaLeftArm,
  CARDS.exodiaRightArm,
  CARDS.exodiaLeftLeg,
  CARDS.exodiaRightLeg,
];

const describeEngine = engine ? describe : describe.skip;

function finish(duel) {
  expect(duel.errors).toEqual([]);
  duel.destroy();
}

const winner = (seat) => ({
  reason: "instant-win",
  places: [[seat], [A, B_SEAT, C].filter((other) => other !== seat)],
});

const spellCounters = (duel) =>
  duel
    .cards(A, L.MZONE, Q.CODE | Q.COUNTERS)
    .find((card) => card?.code === CARDS.magicalLibrary).counters;

const offers = (prompt, code) =>
  prompt.activates.some((card) => card.code === code);

describeEngine("three players and cards that count", () => {
  it("neither adds to nor empties a counter while its card sits out", () => {
    const duel = duelWith((d) => {
      d.addCard(SIDE_A, CARDS.magicalLibrary, L.MZONE, 0, P.FACEUP_ATTACK);
      d.addCard(SIDE_A, CARDS.upstartGoblin, L.HAND);
      d.addCard(BENCH, CARDS.upstartGoblin, L.HAND);
    });
    activate(duel, passUntil(duel, 1), CARDS.upstartGoblin);
    const before = spellCounters(duel);
    expect(Object.values(before)).toEqual([1]);
    activate(duel, passUntil(duel, 3), CARDS.upstartGoblin);
    expect(spellCounters(duel)).toEqual(before);
    passUntil(duel, 4);
    expect(spellCounters(duel)).toEqual(before);
    finish(duel);
  });

  it("keeps a once-per-duel limit with its player, not with a side", () => {
    const duel = duelWith((d) => {
      for (const side of [SIDE_A, SIDE_A, SIDE_B, BENCH])
        d.addCard(side, CARDS.orichalcos, L.HAND);
    });
    activate(duel, passUntil(duel, 1), CARDS.orichalcos);
    // B may still use their own, on the side A will move to.
    activate(duel, passUntil(duel, 2), CARDS.orichalcos);
    expect(offers(passUntil(duel, 4), CARDS.orichalcos)).toBe(false);
    expect(duel.sideOf(A)).toBe(SIDE_B);
    // C has not used theirs, now on the side A started on.
    expect(offers(passUntil(duel, 5), CARDS.orichalcos)).toBe(true);
    finish(duel);
  });

  it("wins with Exodia only once its holder is in the fight", () => {
    const duel = duelWith((d) => {
      for (const code of EXODIA) d.addCard(BENCH, code, L.HAND);
    });
    passUntil(duel, 2);
    expect(passToResult(duel)).toEqual(winner(C));
    expect(duel.game.turn).toBe(3);
    finish(duel);
  });

  it("adds Destiny Board letters only while its owner defends", () => {
    const duel = duelWith((d) => {
      d.addCard(SIDE_A, CARDS.destinyBoard, L.SZONE, 0, P.FACEDOWN);
      for (const code of [
        CARDS.spiritI,
        CARDS.spiritN,
        CARDS.spiritA,
        CARDS.spiritL,
      ])
        d.addCard(SIDE_A, code, L.DECK);
    });
    activate(duel, passUntil(duel, 1), CARDS.destinyBoard);
    // A defends on turns 2, 5, 8 and 11: the fourth letter arrives as turn 11 ends.
    passUntil(duel, 11);
    expect(find(duel, A, L.SZONE, CARDS.spiritA)).toBeDefined();
    expect(find(duel, A, L.SZONE, CARDS.spiritL)).toBeUndefined();
    expect(passToResult(duel)).toEqual(winner(A));
    expect(duel.game.turn).toBe(11);
    finish(duel);
  });

  it("gives the whole game to the winner of a Last Turn", () => {
    const duel = duelWith((d) => {
      d.addCard(SIDE_B, CARDS.lastTurn, L.SZONE, 0, P.FACEDOWN);
      d.addCard(SIDE_B, CARDS.summonedSkull, L.MZONE, 0, P.FACEUP_ATTACK);
      d.lua("Debug.SetPlayerInfo(1,1000,5,1)");
      d.lifePoints[B_SEAT] = 1000;
    });
    passUntil(duel, 1);
    duel.respond({ type: 0, action: 7, index: null });
    expect(passOffering(duel, CARDS.lastTurn, 9).result).toEqual(
      winner(B_SEAT),
    );
    finish(duel);
  });

  it("finishes Final Countdown 20 turns on when two players are left", () => {
    const duel = duelWith((d) => {
      d.addCard(SIDE_A, CARDS.finalCountdown, L.SZONE, 0, P.FACEDOWN);
      d.addCard(BENCH, CARDS.summonedSkull, L.MZONE, 0, P.FACEUP_ATTACK);
      d.lua("Debug.SetPlayerInfo(1,100,5,1)");
      d.lifePoints[B_SEAT] = 100;
    });
    // C attacks B, who has no monster, and B is out on turn 3.
    attackOffering(duel, passUntil(duel, 3), 0, 4);
    expect(duel.game.alive).toEqual([true, false, true]);
    let prompt = passUntil(duel, 4);
    while (!offers(prompt, CARDS.finalCountdown))
      prompt = passUntil(duel, duel.game.turn + 1);
    const used = duel.game.turn;
    activate(duel, prompt, CARDS.finalCountdown);
    expect(passToResult(duel).reason).toBe("instant-win");
    expect(duel.game.turn).toBe(used + 19);
    finish(duel);
  });
});
