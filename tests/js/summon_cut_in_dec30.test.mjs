// The Summon cut-in (legendary-summon.js, user report 2026-12-30): the monster has to stay for most of the effect.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("gives each part of the cut-in its own curve instead of one for the whole span", () => {
  const source = readFileSync(
    "android/web/src/duel/legendary-summon.js",
    "utf8",
  );
  const cutIn = source.slice(
    source.indexOf("function animateCutIn("),
    source.indexOf("function animateCardArt("),
  );
  const timing = cutIn.slice(0, cutIn.indexOf("// Each part of the movement"));
  expect(timing).toContain("duration: span");
  expect(timing).not.toContain("easing");
  // The band, the monster and the name enter and leave with a curve of their own.
  expect(cutIn.match(/easing: enter/g)).toHaveLength(3);
  expect(cutIn.match(/easing: leave/g)).toHaveLength(3);
});
