// The popup of a chain or activation offer, its locked ✓ and ✕, and the button that leaves the effect chooser
// (CaptDarkMatter, Discord 2026-12-29: ✕ passed on an attack while a picked trap effect was still waiting for ✓).
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chooserCancel } from "../../android/web/src/duel/duel-keys.js";
import { lockReactionControls } from "../../android/web/src/duel/reaction-controls.js";
import {
  noteMarkup,
  reactionPrompt,
} from "../../android/web/src/duel/reaction-prompt.js";
import { padGlyph } from "../../android/web/src/platform/gamepad.js";

const TRAP = 1,
  ATTACKER = 2,
  LINK = 3;

afterEach(() => vi.unstubAllGlobals());

describe("what a chain or activation offer asks", () => {
  it("names the attacker, and says that ✕ passes", () => {
    expect(reactionPrompt({ attacker: ATTACKER })).toMatchObject({
      ask: "Respond to attack?",
      code: ATTACKER,
      note: "Pick a glowing card, or ✕ to pass.",
    });
  });

  it("names the last chain link, also during an attack", () => {
    expect(reactionPrompt({ attacker: ATTACKER, link: LINK })).toMatchObject({
      ask: "Chain a card onto?",
      code: LINK,
    });
  });

  it("names the phase when nothing else is going on", () => {
    expect(reactionPrompt({ phase: "End Phase" })).toMatchObject({
      ask: "Activate a card?",
      code: 0,
      name: "End Phase",
    });
  });

  it("names the card of a Yes/No offer", () => {
    expect(reactionPrompt({ asking: TRAP, link: LINK }).code).toBe(TRAP);
  });

  it("says that ✕ goes back once a card is picked", () => {
    const attack = reactionPrompt({ picked: TRAP, attacker: ATTACKER }),
      chain = reactionPrompt({ picked: TRAP, link: LINK });
    expect(attack).toMatchObject({ ask: "Activate effect?", code: TRAP });
    expect(chain).toMatchObject({ ask: "Chain effect?", code: TRAP });
    for (const prompt of [attack, chain])
      expect(prompt.note).toBe("✓ to confirm, ✕ to go back.");
  });

  it("never promises a pass when an effect must activate", () => {
    expect(reactionPrompt({ forced: TRAP, attacker: ATTACKER })).toMatchObject({
      ask: "Must activate",
      code: TRAP,
      note: "Pick a glowing card, or ✕ to activate this one.",
    });
  });

  it("has every text in every language", () => {
    const offers = [
        { picked: TRAP },
        { picked: TRAP, link: LINK },
        { forced: TRAP },
        { asking: TRAP },
        { link: LINK },
        { attacker: ATTACKER },
        {},
      ],
      texts = offers
        .map(reactionPrompt)
        .flatMap(({ ask, note }) => [ask, note]);
    for (const lang of "ar de es fr id it ja ko pt tr zh zh-tw".split(" ")) {
      const table = JSON.parse(
        readFileSync(`assets/data/i18n/ui/${lang}.json`, "utf8"),
      );
      expect(texts.filter((text) => !table[text])).toEqual([]);
    }
  });
});

describe("✓ and ✕ on a controller", () => {
  const { note } = reactionPrompt({ picked: TRAP });

  it("offers Start for ✓ and B for ✕ beside the signs", () => {
    const html = noteMarkup(note, "xinput");
    expect(html).toMatch(/>✓<.*data-pad-key="start".* to confirm, /);
    expect(html).toMatch(/>✕<.*data-pad-key="b".* to go back\./);
  });

  it("uses the pictures of the pad in use", () => {
    expect(padGlyph("start", "xinput")).toBe("assets/pad/xbox-start.svg");
    expect(padGlyph("start", "dualshock")).toBe("assets/pad/ps4-start.svg");
    expect(padGlyph("start", "dualsense")).toBe("assets/pad/ps-start.svg");
    expect(padGlyph("b", "dualshock")).toBe("assets/pad/ps-b.svg");
    expect(noteMarkup(note, "dualsense")).toContain("assets/pad/ps-b.svg");
  });

  it("finds the signs in every language", () => {
    const { note: pass } = reactionPrompt({});
    for (const lang of "ar de es fr id it ja ko pt tr zh zh-tw".split(" ")) {
      const table = JSON.parse(
        readFileSync(`assets/data/i18n/ui/${lang}.json`, "utf8"),
      );
      expect(table[note]).toMatch(/✓.*✕|✕.*✓/);
      expect(table[pass]).toContain("✕");
    }
  });
});

describe("✓ and ✕ behind the effect chooser", () => {
  // Just enough of a button for the two selectors lockReactionControls looks for.
  const button = (disabled) => ({
    disabled,
    locked: false,
    toggleAttribute(name, on) {
      this.locked = on;
    },
  });

  it("are locked together with the popup, and only the live one comes back", () => {
    const confirm = button(true),
      decline = button(false),
      popup = {
        toggleAttribute: vi.fn(),
      };
    vi.stubGlobal("document", {
      querySelectorAll: (selector) =>
        [confirm, decline].filter((x) =>
          selector.includes("data-locked") ? x.locked : !x.disabled,
        ),
      querySelector: () => popup,
    });
    lockReactionControls(true);
    expect([confirm.disabled, decline.disabled]).toEqual([true, true]);
    expect(popup.toggleAttribute).toHaveBeenLastCalledWith("hidden", true);
    lockReactionControls(false);
    expect([confirm.disabled, decline.disabled]).toEqual([true, false]);
    expect(popup.toggleAttribute).toHaveBeenLastCalledWith("hidden", false);
  });
});

describe("leaving a choice of effects", () => {
  const close = { name: "Close" },
    cancel = { name: "Cancel" },
    page = (found) => vi.stubGlobal("document", { querySelector: () => found });

  it("presses the chooser's Cancel, else the picker's Close", () => {
    page(cancel);
    expect(chooserCancel({ querySelector: () => close })).toBe(cancel);
    page(null);
    expect(chooserCancel({ querySelector: () => close })).toBe(close);
    expect(chooserCancel({ querySelector: () => null })).toBe(null);
  });
});
