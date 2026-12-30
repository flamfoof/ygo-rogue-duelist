// The menu and duel effects of 2026-12-29 and their corrections of 2026-12-30: every
// listed Summon cut-out has its file and a cut-in, and the New Run hexagons cover the whole screen.
import fs from "node:fs";
import { describe, expect, it } from "vitest";

globalThis.document ??= {
  documentElement: { classList: { contains: () => false }, style: {} },
  addEventListener() {},
};
globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem: () => null, setItem() {} };

const read = (path) =>
  fs.readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const { legendarySummons } =
  await import("../../android/web/src/duel/legendary-summon.js");
const { cellProgress, hexagonCells } =
  await import("../../android/web/src/ui/hexagon-curtain.js");

describe("Summon cut-outs", () => {
  const listed = [
    ...read("android/web/src/duel/cut-in-art.js")
      .split("new Set([")[1]
      .split("])")[0]
      .matchAll(/\d+/g),
  ].map(([code]) => code);
  const files = fs
    .readdirSync(new URL("../../assets/img/cutins/monsters", import.meta.url))
    .map((file) => file.replace(".webp", ""));

  it("lists exactly the pictures that exist", () => {
    expect([...listed].sort()).toEqual([...files].sort());
  });
  it("gives each of them a cut-in", () => {
    expect(listed.filter((code) => !legendarySummons[code])).toEqual([]);
  });
  it("is served from the itch.io bundles as WebP", () => {
    expect(read("tools/web_artwork_bundles.py")).toContain("assets/cutins");
    expect(read("tools/pwa/bundle-sw.js")).toContain('"image/webp"');
  });
});

describe("New Run hexagons", () => {
  const SCREENS = [
    [1920, 1080],
    [375, 812],
    [844, 390],
  ];
  it.each(SCREENS)("cover a %i x %i screen without a gap", (width, height) => {
    const { radius, cells } = hexagonCells(width, height);
    const inner = (radius * Math.sqrt(3)) / 2;
    // A hexagon holds every point nearer to its middle than half its height; its corners reach the full radius.
    const isCovered = (x, y) =>
      cells.some((cell) => {
        const dx = Math.abs(x - cell.x),
          dy = Math.abs(y - cell.y);
        return dy <= inner + 0.01 && dx * Math.sqrt(3) + dy <= 2 * inner + 0.01;
      });
    for (let x = 0; x <= width; x += 15)
      for (let y = 0; y <= height; y += 15)
        expect(isCovered(x, y), `${x},${y}`).toBe(true);
  });
  it("start hidden and end complete, wherever a cell is in the wave", () => {
    for (const place of [0, 0.5, 1]) {
      expect(cellProgress(0, place)).toBe(0);
      expect(cellProgress(440, place)).toBe(1);
    }
  });
  it("only play for New Run", () => {
    expect(
      read("android/web/mobile.js").match(/withHexagonCurtain\(/g),
    ).toHaveLength(1);
  });
});
