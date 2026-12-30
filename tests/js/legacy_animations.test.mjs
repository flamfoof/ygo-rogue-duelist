// Settings › Effects › Legacy Animations (user, 2026-12-30): none of the animations added in 0.2.72 plays.
import fs from "node:fs";
import { beforeEach, expect, it, vi } from "vitest";

const classes = new Set();
vi.stubGlobal("document", {
  documentElement: { classList: { contains: (name) => classes.has(name) } },
  addEventListener() {},
  hidden: false,
});
vi.stubGlobal("matchMedia", () => ({ matches: false }));
const { newEffectsOn } =
  await import("../../android/web/src/duel/duel-motion.js");
const { withHexagonCurtain } =
  await import("../../android/web/src/ui/hexagon-curtain.js");
const { flyPurchases, tappedCard } =
  await import("../../android/web/src/deck/card-flight.js");
const { pressLight } = await import("../../android/web/src/ui/press-light.js");
const { playLegendarySummon } =
  await import("../../android/web/src/duel/legendary-summon.js");

const read = (path) =>
  fs.readFileSync(
    new URL("../../android/web/" + path, import.meta.url),
    "utf8",
  );

beforeEach(() => classes.clear());

it("switches the new effects off, like Performance and Compatibility mode", () => {
  expect(newEffectsOn()).toBe(true);
  for (const mode of [
    "legacy-animations",
    "performance-mode",
    "compatibility-mode",
  ]) {
    classes.add(mode);
    expect(newEffectsOn(), mode).toBe(false);
    classes.clear();
  }
});

it("changes the screen and buys cards without the new animations", async () => {
  classes.add("legacy-animations");
  // Anything these would draw needs a real page, so touching it here would throw.
  expect(await withHexagonCurtain({ change: () => "done" })).toBe("done");
  flyPurchases([{}], {});
  expect(tappedCard({ querySelector: () => ({}) }, 1)).toBeNull();
  pressLight({}, {});
});

it("shows no cut-in for monsters that had none before 0.2.72", async () => {
  classes.add("legacy-animations");
  const kingDragun = 13756293;
  expect(await playLegendarySummon(kingDragun, { field: {} })).toBe(false);
});

it("is asked by every effect 0.2.72 added", () => {
  for (const file of [
    "src/campaign/encounter-reveal.js",
    "src/duel/cut-in-art.js",
    "src/duel/legendary-summon.js",
    "src/shop/next-duel-shine.js",
    "src/ui/menu-feel.js",
  ])
    expect(read(file), file).toContain("newEffectsOn()");
  // The drawn card that flips and the slash of an attack.
  expect(read("mobile.js").match(/newEffectsOn\(\)/g)).toHaveLength(2);
});
