// A relic step that waits for the rest of the End Phase (src/engine/last-step.js): its place in the core's forced window.
import { describe, expect, it } from "vitest";
import {
  coreAnswer,
  withoutLastStep,
} from "../../android/web/src/engine/last-step.js";
import { M, R } from "../../android/web/src/engine/engine.js";

const step = { code: 0, location: 0, description: 1960020000n };
const otherRelic = { code: 0, location: 0, description: 0n };
const trap = (code) => ({ code, location: 8, description: 0n });
const chain = (...selects) => ({
  type: M.SELECT_CHAIN,
  player: 1,
  forced: true,
  selects,
});
const answer = (index) => ({ type: R.SELECT_CHAIN, index });

describe("the last step of the End Phase", () => {
  it("leaves the window, which can then be passed", () => {
    const seen = withoutLastStep(chain(trap(1), step, trap(2)));
    expect(seen.forced).toBe(false);
    expect(seen.selects.map((c) => c.code)).toEqual([1, 2]);
    expect(coreAnswer(seen, answer(null)).index).toBe(1);
    expect(coreAnswer(seen, answer(0)).index).toBe(0);
    expect(coreAnswer(seen, answer(1)).index).toBe(2);
  });
  it("waits for another relic's step", () => {
    const seen = withoutLastStep(chain(step, otherRelic));
    expect(seen.forced).toBe(true);
    expect(coreAnswer(seen, answer(0)).index).toBe(1);
  });
  it("leaves every other window and answer alone", () => {
    const same = [chain(trap(1)), chain(step), { type: M.SELECT_CARD }];
    for (const prompt of same) expect(withoutLastStep(prompt)).toBe(prompt);
    expect(coreAnswer(chain(trap(1)), answer(null))).toEqual(answer(null));
  });
});
