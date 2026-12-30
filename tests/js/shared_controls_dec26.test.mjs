// Dec 26: the hold-to-confirm button (src/ui/hold-button.js) and the jump bar's markup (src/ui/jump-bar.js).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONFIRM_WINDOW_MS,
  holdButton,
  installHoldButtons,
} from "../../android/web/src/ui/hold-button.js";
import { jumpBar } from "../../android/web/src/ui/jump-bar.js";

const HOLD_MS = 1000;

// A page with one hold button, as small as the module needs: listeners by event name and phase.
function page(holdMs = HOLD_MS) {
  const listeners = [];
  const label = { textContent: "Hold to delete" };
  const classes = new Set();
  let ran = 0;
  const button = {
    dataset: { hold: String(holdMs) },
    isConnected: true,
    disabled: false,
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
    },
    closest: (selector) => (selector === "[data-hold]" ? button : null),
    querySelector: () => label,
    contains: (node) => node === button,
    click: () => send("click", { isTrusted: false }),
  };
  const root = {
    addEventListener: (name, run, capture = false) =>
      listeners.push({ name, run, capture: capture === true }),
  };
  function send(name, extra = {}) {
    let stopped = false;
    const event = {
      target: button,
      isTrusted: true,
      timeStamp: Date.now(),
      preventDefault() {},
      stopImmediatePropagation: () => (stopped = true),
      ...extra,
    };
    for (const listener of listeners)
      if (listener.name === name && !stopped) listener.run(event);
    // The game's own click handler comes after the module's.
    if (name === "click" && !stopped) ran++;
  }
  installHoldButtons(root);
  return { send, label, classes, ran: () => ran };
}

describe("hold button", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs its action once the bar is full, and not again on the release", () => {
    const p = page();
    p.send("pointerdown");
    expect(p.classes.has("holding")).toBe(true);
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(p.ran()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(p.ran()).toBe(1);
    p.send("pointerup");
    p.send("click");
    expect(p.ran()).toBe(1);
  });

  it("a short tap does nothing but say to keep holding", () => {
    const p = page();
    p.send("pointerdown");
    vi.advanceTimersByTime(200);
    p.send("pointerup");
    p.send("click");
    vi.advanceTimersByTime(HOLD_MS);
    expect(p.ran()).toBe(0);
    expect(p.label.textContent).toBe("Keep holding");
    vi.advanceTimersByTime(5000);
    expect(p.label.textContent).toBe("Hold to delete");
  });

  it("letting go of a long hold too early, then tapping, does nothing", () => {
    const p = page(3000);
    p.send("pointerdown");
    vi.advanceTimersByTime(2500);
    p.send("pointerup");
    p.send("click");
    expect(p.label.textContent).toBe("Keep holding");
    p.send("pointerdown");
    p.send("pointerup");
    p.send("click");
    expect(p.ran()).toBe(0);
  });

  it("two quick taps still do nothing", () => {
    const p = page();
    for (let tap = 0; tap < 2; tap++) {
      p.send("pointerdown");
      p.send("pointerup");
      p.send("click");
      vi.advanceTimersByTime(150);
    }
    expect(p.ran()).toBe(0);
  });

  it("a controller presses twice; the second press must come in time", () => {
    const p = page();
    const press = () => {
      p.send("pointerdown", { isTrusted: false });
      p.send("click", { isTrusted: false });
    };
    press();
    expect(p.ran()).toBe(0);
    expect(p.label.textContent).toBe("Press again to confirm");
    vi.advanceTimersByTime(CONFIRM_WINDOW_MS + 1);
    press();
    expect(p.ran()).toBe(0);
    press();
    expect(p.ran()).toBe(1);
  });

  it("holding Enter counts as holding", () => {
    const p = page();
    p.send("keydown", { key: "Enter", repeat: false });
    p.send("click");
    vi.advanceTimersByTime(HOLD_MS);
    expect(p.ran()).toBe(1);
  });

  it("draws its action, time and label", () => {
    const html = holdButton("Hold to delete", "delete-run", HOLD_MS);
    expect(html).toContain('data-do="delete-run"');
    expect(html).toContain('data-hold="1000"');
    expect(html).toContain("Hold to delete");
  });
});

describe("jump bar", () => {
  it("draws one button per heading, with the count only where it is given", () => {
    const html = jumpBar(
      [
        { id: "en", label: "English sets", count: 24 },
        { id: "jp", label: "Japanese sets" },
      ],
      "Jump to",
    );
    expect(html.match(/data-jump=/g)).toHaveLength(2);
    expect(html).toContain("English sets <small>24</small>");
    expect(html).toContain(">Japanese sets</button>");
  });
});
