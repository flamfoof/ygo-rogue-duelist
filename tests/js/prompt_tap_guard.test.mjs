// One tap never answers two questions in a row (prompt-tap-guard.js): Book of Life's two card windows open at the same place.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  installPromptTapGuard,
  REPEAT_TAP_MS,
  SAME_SPOT_PX,
} from "../../android/web/src/duel/prompt-tap-guard.js";

const SPOT = { clientX: 300, clientY: 200 };
const ELSEWHERE = { clientX: 300 + SAME_SPOT_PX + 1, clientY: 200 };

// A page with one question on it; press() and release() return nothing, answered() counts the clicks that got through.
function page() {
  const handlers = {};
  const doc = {
    addEventListener: (type, handler) => (handlers[type] = handler),
  };
  const guard = installPromptTapGuard(doc);
  const root = { querySelector: () => ({}) };
  let answers = 0;
  const release = (more = {}) => {
    let stopped = false;
    handlers.click({
      detail: 1,
      target: { closest: () => ({}) },
      preventDefault() {},
      stopImmediatePropagation: () => (stopped = true),
      ...more,
    });
    if (!stopped) answers++;
  };
  const press = (at = SPOT) => handlers.pointerdown(at);
  return {
    press,
    release,
    tap: (at) => {
      press(at);
      release();
    },
    show: (key) => guard.drawn(root, key),
    answered: () => answers,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// The first question, answered with one tap; the next one appears half a second later.
function nextQuestion() {
  const p = page();
  p.show("first");
  vi.advanceTimersByTime(1000);
  p.tap();
  expect(p.answered()).toBe(1);
  vi.advanceTimersByTime(500);
  p.show("second");
  return p;
}

it("ignores the second half of a double tap on the next question", () => {
  const p = nextQuestion();
  vi.advanceTimersByTime(90);
  p.tap();
  expect(p.answered()).toBe(1);
});

it("takes the same spot again once the question has been up for a moment", () => {
  const p = nextQuestion();
  vi.advanceTimersByTime(REPEAT_TAP_MS);
  p.tap();
  expect(p.answered()).toBe(2);
});

it("takes a quick tap on another card at once", () => {
  const p = nextQuestion();
  vi.advanceTimersByTime(90);
  p.tap(ELSEWHERE);
  expect(p.answered()).toBe(2);
});

it("ignores a release whose press began before the question appeared", () => {
  const p = page();
  p.show("first");
  p.press();
  vi.advanceTimersByTime(600);
  p.show("second");
  vi.advanceTimersByTime(REPEAT_TAP_MS);
  p.release();
  expect(p.answered()).toBe(0);
});

it("still lets a double tap confirm inside one question, also after a redraw", () => {
  const p = nextQuestion();
  vi.advanceTimersByTime(50);
  p.tap(ELSEWHERE);
  p.show("second");
  vi.advanceTimersByTime(50);
  p.tap(ELSEWHERE);
  expect(p.answered()).toBe(3);
});

it("leaves keyboard shortcuts alone", () => {
  const p = nextQuestion();
  p.release({ detail: 0 });
  expect(p.answered()).toBe(2);
});
