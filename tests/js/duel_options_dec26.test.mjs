// Dec 26 (UI ideas 40.3, 44, 45.3, 46.3): the duel's Options window with its sound sliders, the Surrender window and
// "Send a Flag" with the kind of flag at the start of the report.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  duelOptionsMarkup,
  surrenderMarkup,
} from "../../android/web/src/duel/duel-options.js";
import {
  FLAG_KINDS,
  chosenFlagKind,
  flagDescription,
  flagWindowMarkup,
  toggleFlagKind,
} from "../../android/web/src/replays/flag-window.js";
import { MAX_DESCRIPTION_CHARS } from "../../android/web/src/replays/replays.js";

const source = readFileSync(
  new URL("../../android/web/mobile.js", import.meta.url),
  "utf8",
);
// Stand-ins for the kind buttons: attributes and the parent's children are all toggleFlagKind() uses.
function kindButtons() {
  const parent = { children: [] };
  parent.children = FLAG_KINDS.map((kind) => {
    const attrs = { "aria-pressed": "false" };
    return {
      dataset: { kind },
      parentElement: parent,
      getAttribute: (name) => attrs[name],
      setAttribute: (name, value) => (attrs[name] = value),
    };
  });
  const pressed = () =>
    parent.children.filter((b) => b.getAttribute("aria-pressed") === "true");
  return {
    buttons: parent.children,
    pressed,
    root: { querySelector: () => pressed()[0] || null },
  };
}

describe("duel Options", () => {
  it("puts the sound sliders above the buttons", () => {
    const html = duelOptionsMarkup("<i>sliders</i>", "<button>Log</button>");
    expect(html.indexOf("sliders")).toBeLessThan(html.indexOf("Log"));
    expect(html).toContain('class="duel-options-grid"');
  });
  it("has no Curses button, and quits in one tap", () => {
    expect(source).not.toContain('btn("Curses"');
    expect(source).toContain('"Save and quit"');
    expect(source).not.toContain("Return to duel");
  });
});

describe("surrender", () => {
  it("surrenders with a normal tap, and offers a way back", () => {
    const html = surrenderMarkup("This ends the current run.", "resume-duel");
    expect(html).toContain('data-do="resume-duel">Keep dueling');
    expect(html).toContain('data-do="confirm-surrender">Surrender');
    expect(html).not.toContain("data-hold");
  });
  it("asks first in every duel that can be surrendered", () => {
    expect(source).not.toMatch(/duelConfirm\([^)]*confirm-surrender/);
    expect(source.match(/surrenderMarkup\(/g).length).toBe(3); // solo, Tag, Draft and Ultimate Collector rooms
  });
});

describe("Send a Flag", () => {
  it("offers the three kinds, none chosen at first", () => {
    const html = flagWindowMarkup({ status: "", buttons: "" });
    for (const kind of FLAG_KINDS)
      expect(html).toContain(`data-kind="${kind}" aria-pressed="false"`);
    expect(html).toContain("Describe what happened</label>");
  });
  it("starts the report with the chosen kind; without one the text is sent as it is", () => {
    expect(flagDescription("CPU misplay", " It attacked itself. ")).toBe(
      "[CPU misplay] It attacked itself.",
    );
    expect(flagDescription("", "It attacked itself.")).toBe(
      "It attacked itself.",
    );
    expect(flagDescription("anything else", "Text")).toBe("Text");
  });
  it("keeps a full box within the longest report the service takes", () => {
    const room = +flagWindowMarkup({ status: "", buttons: "" }).match(
      /maxlength="(\d+)"/,
    )[1];
    for (const kind of FLAG_KINDS)
      expect(
        flagDescription(kind, "x".repeat(room)).length,
      ).toBeLessThanOrEqual(MAX_DESCRIPTION_CHARS);
  });
  it("one kind at a time; a second tap takes it back", () => {
    const { buttons, pressed, root } = kindButtons();
    expect(chosenFlagKind(root)).toBe("");
    toggleFlagKind(buttons[0]);
    toggleFlagKind(buttons[1]);
    expect(pressed()).toEqual([buttons[1]]);
    expect(chosenFlagKind(root)).toBe("CPU misplay");
    toggleFlagKind(buttons[1]);
    expect(chosenFlagKind(root)).toBe("");
  });
});
