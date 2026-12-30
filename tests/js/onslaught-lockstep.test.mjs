// Clients stay together through reversals and through cards that reach a sitting-out player. Skipped when the engine has not been built.
import { describe, expect, it } from "vitest";
import {
  OcgLocation,
  OcgPosition,
} from "../../android/web/vendor/package/dist/index.js";
import {
  engines,
  firstDifference,
  randomDifference,
} from "./onslaught-lockstep.mjs";
import {
  CARDS,
  duelWith,
  passAnswer,
  passUntil,
  summon,
} from "./onslaught-script.mjs";

// Duels played with the turn order reversed at random moments, from seed 1.
const REVERSING_SEEDS = 60;
const FACEUP = OcgPosition.FACEUP_ATTACK;

describe.skipIf(!engines)("two clients playing the same duel", () => {
  it("never drift apart while the turn order reverses", () => {
    const differences = [];
    for (let seed = 1; seed <= REVERSING_SEEDS; seed++)
      for (const order of ["pairs", "circle"]) {
        const difference = randomDifference(seed, order, true);
        if (difference) differences.push(difference);
      }
    expect(differences).toEqual([]);
  }, 180000);

  it("stay together when a sitting-out card is destroyed and answers later", () => {
    const duels = engines.map((engine) => {
      const duel = duelWith((d) => {
        d.addCard(0, CARDS.viserDes, OcgLocation.HAND);
        d.addCard(1, CARDS.sangan, OcgLocation.MZONE, 0, FACEUP);
      }, engine);
      summon(duel, passUntil(duel, 1), CARDS.viserDes, CARDS.sangan);
      return duel;
    });
    const difference = firstDifference(
      duels,
      (step) => passAnswer(step.prompt),
      (duel) => duel.game.turn > 14,
    );
    expect(difference).toBeNull();
    duels.forEach((duel) => duel.destroy());
  });
});
