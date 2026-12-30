// Clients playing the same duel never drift apart, even after a knockout (first half of the seeds). Skipped when the engine has not been built.
import { describe, expect, it } from "vitest";
import { SEEDS, engines, knockoutDifferences } from "./onslaught-lockstep.mjs";

describe.skipIf(!engines)("two clients playing the same duel", () => {
  it("never drift apart, even after a knockout", () => {
    expect(knockoutDifferences(SEEDS.slice(0, 4))).toEqual([]);
  }, 180000);
});
