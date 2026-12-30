// Deck editor cards keep their own layer in the Linux app only (jmiecz, GitHub PR 16: hovered cards blinked there).
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { installMouseDetails } from "../../android/web/src/cards/mouse-details.js";

const styles = readFileSync(
  new URL("../../android/web/styles/mobile/_20-rooms.scss", import.meta.url),
  "utf8",
);

// The classes the page gets when the game is served from `protocol`.
function pageClasses(protocol) {
  const classes = new Set();
  vi.stubGlobal("location", { protocol });
  vi.stubGlobal("document", {
    documentElement: { classList: classes },
    addEventListener() {},
  });
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal(
    "MutationObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  installMouseDetails({ addEventListener() {} }, () => "");
  return [...classes];
}

describe("deck card layers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("are asked for in the Linux app", () => {
    expect(pageClasses("ygo:")).toEqual(["linux-app"]);
  });
  it("are not asked for on Android or the web", () => {
    expect(pageClasses("https:")).toEqual([]);
  });
  it("only apply under the Linux app's class", () => {
    const rules = styles.match(/[^{}]*\{\s*will-change: scale;/g);
    expect(rules).toHaveLength(1);
    expect(rules[0]).toContain("\n.linux-app .draft-scroll .cardbtn {");
  });
});
