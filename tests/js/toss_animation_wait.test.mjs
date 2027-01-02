// A coin, die or wheel toss ends even when the browser never reports its animation as finished: the duel's prompts
// stay hidden until it does.
import { expect, it } from "vitest";
import { finishedInTime } from "../../android/web/src/duel/toss-3d.js";

const LANDING_MS = 500;
const never = new Promise(() => {});

it("stops waiting for an animation that never reports its end", async () => {
  const waits = [];
  const wait = async (ms) => waits.push(ms);
  await finishedInTime([{ finished: never }], LANDING_MS, wait);
  expect(waits).toHaveLength(1);
  expect(waits[0]).toBeGreaterThan(LANDING_MS);
});

it("goes on as soon as every animation has finished or was cancelled", async () => {
  const cancelled = Promise.reject(new Error("cancelled"));
  const animations = [{ finished: Promise.resolve() }, { finished: cancelled }];
  await finishedInTime(animations, LANDING_MS, () => never);
});
