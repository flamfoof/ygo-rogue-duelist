// A player taken out in the middle of a duel (out of turn time, surrender, or left behind while offline), as
// OnslaughtDuel.leave does when the hub's event arrives. Skipped when the engine has not been built.
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition as P,
} from "../../android/web/vendor/package/dist/index.js";
import { leaverAnswer } from "../../android/web/src/onslaught/onslaught-leaver.js";
import {
  CARDS,
  activate,
  count,
  duelWith,
  engine,
  handSize,
  passToResult,
  passUntil,
} from "./onslaught-script.mjs";

const [A, B, C] = [0, 1, 2];
const BENCH = 4;
// One monster for every seat; C starts on the bench.
const elves = (duel) => {
  for (const side of [0, 1, BENCH])
    duel.addCard(side, CARDS.geminiElf, L.MZONE, 0, P.FACEUP_ATTACK);
};

describe.skipIf(!engine)("leaving a three-player duel midway", () => {
  it("ends the turn player's turn, and whoever faced them draws", () => {
    const duel = duelWith(elves);
    passUntil(duel, 1);
    const hand = handSize(duel, B);
    duel.leave(A);
    passUntil(duel, 2);
    expect(duel.game.fight).toEqual([B, C]);
    expect(duel.game.alive).toEqual([false, true, true]);
    // The turn's draw and the reward.
    expect(handSize(duel, B)).toBe(hand + 2);
    expect(duel.benches[0]).toBe(A);
    expect(duel.errors).toEqual([]);
    duel.destroy();
  });

  it("lets the turn player finish the turn when the opponent leaves, and draws for them", () => {
    const duel = duelWith(elves);
    const prompt = passUntil(duel, 1);
    const hand = handSize(duel, A);
    duel.leave(B);
    expect(duel.run().prompt).toBe(prompt);
    expect(duel.game.turn).toBe(1);
    passUntil(duel, 2);
    expect(duel.game.fight).toEqual([C, A]);
    expect(handSize(duel, A)).toBe(hand + 1);
    expect(duel.benches[0]).toBe(B);
    duel.destroy();
  });

  it("changes nothing for the turn under way when the player sitting out leaves", () => {
    const duel = duelWith(elves);
    const prompt = passUntil(duel, 1);
    const hand = handSize(duel, A);
    duel.leave(C);
    expect(duel.run().prompt).toBe(prompt);
    expect(duel.game.turn).toBe(1);
    passUntil(duel, 2);
    expect(duel.game.fight).toEqual([B, A]);
    expect(duel.benches[0]).toBe(C);
    expect(handSize(duel, A)).toBe(hand);
    duel.destroy();
  });

  it("takes the cards of a player who left while sitting out off the others' fields", () => {
    const duel = duelWith((d) => {
      d.addCard(0, CARDS.snatchSteal, L.HAND);
      d.addCard(BENCH, CARDS.geminiElf, L.MZONE, 0, P.FACEUP_ATTACK);
    });
    // Turn 4 is A against C: A takes C's monster. C sits out on turn 7.
    activate(duel, passUntil(duel, 4), CARDS.snatchSteal, CARDS.geminiElf);
    passUntil(duel, 7);
    expect(count(duel, A, L.MZONE)).toBe(1);
    duel.leave(C);
    passUntil(duel, 8);
    expect(count(duel, A, L.MZONE)).toBe(0);
    expect(duel.errors).toEqual([]);
    duel.destroy();
  });

  it("never asks the player who left anything more", () => {
    const duel = duelWith(elves);
    passUntil(duel, 2);
    duel.leave(A);
    for (let turn = 3; turn <= 6; turn++) {
      const prompt = passUntil(duel, turn);
      expect(prompt.type).toBe(M.SELECT_IDLECMD);
      expect(duel.seatOn(prompt.player)).not.toBe(A);
    }
    duel.destroy();
  });

  it("finishes the duel when the second player leaves", () => {
    const duel = duelWith(elves);
    passUntil(duel, 1);
    duel.leave(C);
    duel.leave(B);
    expect(duel.run().result).toEqual({
      reason: "last-standing",
      places: [[A], [B], [C]],
    });
    duel.leave(B);
    expect(passToResult(duel).places).toEqual([[A], [B], [C]]);
    duel.destroy();
  });
});

describe("answering a declaration for a player who left", () => {
  it("answers a number by its place in the list, and an attribute as a plain value", () => {
    const number = { type: M.ANNOUNCE_NUMBER, options: [1n, 2n, 3n] };
    expect(leaverAnswer(number, 0).value).toBe(0);
    expect(leaverAnswer(number, 4).value).toBe(1);
    const attribute = { type: M.ANNOUNCE_ATTRIB, available: 6n, count: 1 };
    expect(leaverAnswer(attribute, 0).attributes).toEqual([2]);
  });
});
