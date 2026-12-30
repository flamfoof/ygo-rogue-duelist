// Clients stay together when players are taken out at random moments, and no duel gets stuck. Skipped when the
// engine has not been built.
import { describe, expect, it } from "vitest";
import { engines, removalDifference } from "./onslaught-lockstep.mjs";

const SEEDS = 150;

describe.skipIf(!engines)("two clients with players leaving midway", () => {
  it("never drift apart or get stuck", () => {
    const problems = [];
    const moments = {};
    for (let seed = 1; seed <= SEEDS; seed++)
      for (const order of ["pairs", "circle"]) {
        const problem = removalDifference(seed, order, moments);
        if (problem) problems.push(problem);
      }
    expect(problems).toEqual([]);
    // Every kind of moment was tried.
    expect(Object.keys(moments).sort()).toEqual([
      "asked, other turn",
      "asked, own turn",
      "in a chain",
      "in battle",
      "not asked, other turn",
      "not asked, own turn",
      "sitting out",
    ]);
  }, 600000);
});
