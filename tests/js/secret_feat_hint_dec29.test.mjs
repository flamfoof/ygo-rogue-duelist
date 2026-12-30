// Hidden coin feats in the coin list after a duel: hover or tap an earned one for how it was earned (Discord, Dec 29).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { victoryRewardsMarkup } from "../../android/web/src/packs/experience-ui.js";
import { installRouteRelicHover } from "../../android/web/src/campaign/route-relic-hover.js";

const LABELS = ["Earned feat", "Unknown feat"];
let listeners, tip, tips;

// A row of the list, inside an open window that holds the card.
function row(label) {
  const parent = { append: (child) => (child.parentNode = parent) };
  const chip = {
    dataset: { secretFeat: label },
    getBoundingClientRect: () => ({
      left: 10,
      right: 60,
      top: 10,
      bottom: 40,
      width: 50,
      height: 30,
    }),
    matches: () => true,
  };
  chip.closest = (selector) => {
    if (selector === "dialog") return parent;
    return selector.includes("[data-secret-feat]") ? chip : null;
  };
  return chip;
}
const fire = (type, target, more = {}) =>
  (listeners[type] || []).forEach((listener) => listener({ target, ...more }));

beforeEach(() => {
  listeners = {};
  tips = 0;
  tip = null;
  const listen = (type, listener) => (listeners[type] ??= []).push(listener);
  vi.stubGlobal("addEventListener", listen);
  vi.stubGlobal("innerWidth", 390);
  vi.stubGlobal("innerHeight", 844);
  vi.stubGlobal("document", {
    addEventListener: listen,
    documentElement: { style: {} },
    body: {},
    createElement: () => {
      tips += 1;
      tip = {
        style: {},
        classList: { toggle() {} },
        setAttribute() {},
        addEventListener() {},
        getBoundingClientRect: () => ({
          left: 0,
          top: 0,
          width: 200,
          height: 80,
        }),
      };
      return tip;
    },
  });
  installRouteRelicHover({
    active: () => false, // a window is open
    detail: () => "",
    feat: (label) => (label === "Earned feat" ? "how it was earned" : ""),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("puts only earned hidden feats in the markup", () => {
  const html = victoryRewardsMarkup(
    { "Earned feat": 50, Victory: 30 },
    [],
    LABELS,
  );
  expect(html).toContain('data-secret-feat="Earned feat"');
  expect(html).not.toContain("Unknown feat");
  expect(html.match(/data-secret-feat/g)).toHaveLength(1);
});

it("shows the condition when a mouse points at the row", () => {
  fire("pointerover", row("Earned feat"), { pointerType: "mouse" });
  expect(tip.innerHTML).toBe("how it was earned");
  expect(tip.hidden).toBe(false);
});

it("opens on a tap and closes on the next one", () => {
  const chip = row("Earned feat");
  const tap = () => {
    fire("pointerdown", chip);
    fire("pointerover", chip, { pointerType: "touch" });
    fire("click", chip);
  };
  tap();
  expect(tip.hidden).toBe(false);
  tap();
  expect(tip.hidden).toBe(true);
  tap();
  expect(tip.hidden).toBe(false);
});

it("opens with Enter", () => {
  fire("keydown", row("Earned feat"), { key: "Enter" });
  expect(tip.hidden).toBe(false);
});

it("shows nothing for a feat without a condition", () => {
  fire("click", row("Unknown feat"));
  expect(tips).toBe(0);
});
