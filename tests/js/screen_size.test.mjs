// The opponent list's layout follows the room left at the current UI Scale (screen-size.js, user 2026-12-25).
import { describe, expect, it } from "vitest";
import {
  duelScaleLimit,
  screenSizeClasses,
} from "../../android/web/src/ui/screen-size.js";

const classes = (...size) =>
  Object.entries(screenSizeClasses(...size))
    .filter(([, on]) => on)
    .map(([name]) => name);

describe("html classes for the room left", () => {
  it("treats a zoomed window like a smaller one", () => {
    expect(classes(1700, 956, 1)).toEqual(["wide-rows"]);
    expect(classes(1700, 956, 2)).toEqual(classes(850, 478, 1));
    expect(classes(1280, 720, 2)).toContain("very-short-screen");
  });
  it("uses the phone rows on narrow or zoomed portrait screens only", () => {
    expect(classes(900, 1400, 1)).toContain("wide-rows");
    expect(classes(900, 1400, 2)).not.toContain("wide-rows");
    expect(classes(360, 780, 1)).toEqual([]);
    expect(classes(640, 360, 2)).toContain("wide-rows");
  });
  it("does not change a phone's layout below 100%", () => {
    expect(classes(360, 780, 0.5)).toEqual(classes(360, 780, 1));
  });
});

describe("the highest UI Scale of a duel", () => {
  it("is 150% on an upright phone and lower on a short one", () => {
    expect(duelScaleLimit(390, 844)).toBe(1.5);
    expect(duelScaleLimit(360, 640)).toBe(1.1);
    expect(duelScaleLimit(320, 480)).toBe(1); // never below 100%
  });
  it("leaves tablets and wide windows alone", () => {
    expect(duelScaleLimit(820, 1180)).toBeGreaterThanOrEqual(2);
    expect(duelScaleLimit(844, 390)).toBe(Infinity);
    expect(duelScaleLimit(1920, 1080)).toBe(Infinity);
  });
});
