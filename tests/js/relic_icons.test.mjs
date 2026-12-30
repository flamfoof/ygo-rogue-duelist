// Relic icon rows use the small copies of the pictures (ui-art.js relicIconArt): the full ones took 1 MB of memory each,
// too much for an iPad with a long relic list (Leaf, Discord 2026-12-30).
import { expect, it, vi } from "vitest";

const mods = vi.hoisted(() => ({ url: null }));
vi.mock("../../android/web/src/core/startup-assets.js", () => ({
  assetURL: (path) => mods.url || path,
}));
const listeners = {};
vi.stubGlobal("document", {
  addEventListener: (type, run) => (listeners[type] = run),
});
const { relicIconArt } =
  await import("../../android/web/src/cosmetics/ui-art.js");

it("draws stock and custom relics from their small copy", () => {
  expect(relicIconArt(123)).toContain('src="assets/relic-icons/123.jpg.webp"');
  expect(relicIconArt("Lucky Coin.png")).toContain(
    'src="assets/relic-icons/Lucky%20Coin.png.webp"',
  );
});

it("keeps vector art and mod pictures as they are", () => {
  expect(relicIconArt("Gun.svg")).toContain('src="assets/relics/Gun.svg"');
  mods.url = "blob:mod-picture";
  expect(relicIconArt(123)).toContain('src="blob:mod-picture"');
  mods.url = null;
});

it("falls back to the full picture once when the small copy is missing", () => {
  const image = { dataset: { fullArt: "assets/relics/123.jpg" }, src: "small" };
  listeners.error({ target: image });
  expect(image.src).toBe("assets/relics/123.jpg");
  image.src = "still broken";
  listeners.error({ target: image });
  expect(image.src).toBe("still broken");
});
