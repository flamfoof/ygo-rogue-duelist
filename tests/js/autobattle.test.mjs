// Autobattle (src/duel/autobattle.js, user 2026-12-31): where the CPU may play for the player, and what the global win rates leave out.
import { describe, expect, it, vi } from "vitest";
import {
  autobattleAllowed,
  autobattleButton,
  autoplayButton,
  updateAutobattleButton,
} from "../../android/web/src/duel/autobattle.js";
import { PUZZLEBOX } from "../../android/web/src/relics/puzzlebox.js";

// global-stats.js reads the page address when it loads.
vi.stubGlobal("location", { hostname: "localhost" });
const { runResult } =
  await import("../../android/web/src/core/global-stats.js");

const run = { artifacts: [] };
const freeDuel = (setup) => ({ sandbox: { setup } });

describe("Autobattle", () => {
  it("plays campaign Duels and Free Duels", () => {
    expect(autobattleAllowed(run)).toBe(true);
    expect(autobattleAllowed(run, freeDuel({}))).toBe(true);
    expect(autobattleAllowed(run, freeDuel({ tournament: {} }))).toBe(true);
  });

  it("stays off online, in the tutorial and in Duels that pay out by the result", () => {
    expect(autobattleAllowed(null)).toBe(false);
    expect(autobattleAllowed(run, { tag: {} })).toBe(false);
    expect(autobattleAllowed(run, { lesson: {} })).toBe(false);
    for (const setup of [{ bothSides: true }, { destiny: {} }, { modDuel: {} }])
      expect(autobattleAllowed(run, freeDuel(setup))).toBe(false);
  });

  it("offers no control over a Duel Millennium Puzzlebox plays", () => {
    const boxed = { artifacts: [PUZZLEBOX] };
    expect(autobattleAllowed(boxed)).toBe(false);
    expect(autobattleAllowed(boxed, freeDuel({}))).toBe(true);
  });

  it("shows on its button who is playing", () => {
    expect(autobattleButton(true)).toContain('aria-pressed="true"');
    expect(autobattleButton(false)).toContain("Let the CPU play");
  });

  it("changes the button in place, so the Duel's redraw never shows two", () => {
    const attributes = {};
    const button = {
      setAttribute: (name, value) => (attributes[name] = value),
    };
    updateAutobattleButton(button, false);
    expect(attributes["aria-pressed"]).toBe("false");
    expect(attributes["aria-label"]).toBe("Let the CPU play");
    expect(() => updateAutobattleButton(null, true)).not.toThrow();
  });

  it("shows in Options whether Autoplay is on", () => {
    expect(autoplayButton(true)).toContain('aria-pressed="true"');
    expect(autoplayButton(false)).toContain('aria-pressed="false"');
  });

  it("keeps its runs out of the global win rates", () => {
    const won = { character: 3, challenge_level: 2, stage: "complete" };
    expect(runResult(won)).toBe("3:2:w");
    expect(runResult({ ...won, autobattled: true })).toBeNull();
  });
});
