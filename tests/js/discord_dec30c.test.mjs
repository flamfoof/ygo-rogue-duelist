// Discord, 2026-12-30 (evening): two relics that Fusion Summon the same monster were offered as "Effect 1" and "Effect 2".
import { expect, it } from "vitest";
import { relicSummonWays } from "../../android/web/src/duel/effect-chooser.js";

const RAPID = 1870000329;
const FUSION_TIME = 1870000285;
const relics = {
  [RAPID]: {
    key: "rapid_morph",
    name: "Rapid Morph",
    text: "You can Fusion Summon a Level 6 or lower Fusion Monster.",
  },
  [FUSION_TIME]: {
    key: "fusion_time",
    name: "Fusion Time",
    text: 'Fusion Summon Fusion Monsters without "Polymerization".',
  },
};
// The page's chooser context when the Summoned card is not known (chooserContext(0) in mobile.js).
const context = {
  code: 0,
  relics: Object.values(relics),
  granted: (desc) => (relics[desc] ? [relics[desc]] : []),
  name: () => "",
  text: () => "",
  spellTrap: () => true,
  describe: () => "",
  isSystem: () => false,
  hasCard: () => false,
  script: () => "",
};

it("names each relic when the Summoned card was forgotten", () => {
  const ways = relicSummonWays([RAPID, FUSION_TIME], context);
  expect(ways.map((way) => way.source)).toEqual(["Rapid Morph", "Fusion Time"]);
});

it("keeps a monster's own condition beside a relic's", () => {
  const [own, relic] = relicSummonWays([0, RAPID], context);
  expect(own.own).toBe(true);
  expect(relic.source).toBe("Rapid Morph");
});

it("leaves every other question alone", () => {
  expect(relicSummonWays([1213, 1214], context)).toBeNull();
  expect(relicSummonWays([], context)).toBeNull();
});
