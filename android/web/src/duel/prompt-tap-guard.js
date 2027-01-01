// Keeps one tap from answering two questions in a row. Book of Life asks for a monster in your GY and then for one in your
// opponent's, in a window at the same place, so the second half of a double tap picked a card nobody had looked at.
// An answer needs a press and a release on the question it answers, and for a moment after a question appears, a press at
// the spot of the press before it still belongs to the old tap. Imported by mobile.js.

// How long after a question appears a repeated tap is ignored.
export const REPEAT_TAP_MS = 400;
// Two presses closer together than this are the same spot: a finger never lands twice on the same pixel.
export const SAME_SPOT_PX = 40;
// A question on the duel screen: a choice window with its buttons, or cards to pick on the board or in the hand.
const QUESTION =
  ".duel :is(.selection-dialog,.field-selection,.prompt,[data-field-target])";

const sameSpot = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= SAME_SPOT_PX;

// Watches presses and clicks. Call the returned drawn(root, key) after every redraw of the duel; key tells questions apart.
export function installPromptTapGuard(doc = document) {
  let shownKey = null,
    shownAt = -Infinity,
    press = null,
    pressBefore = null; // the last press before the question appeared
  doc.addEventListener(
    "pointerdown",
    (e) => {
      press = { x: e.clientX, y: e.clientY, at: performance.now() };
    },
    { capture: true, passive: true },
  );
  const leftover = () =>
    press.at < shownAt ||
    (!!pressBefore &&
      press.at - shownAt < REPEAT_TAP_MS &&
      sameSpot(press, pressBefore));
  doc.addEventListener(
    "click",
    (e) => {
      // Keyboard shortcuts click with detail 0 and have no press.
      if (!e.detail || !press || !e.target.closest?.(QUESTION)) return;
      if (!leftover()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  return {
    drawn(root, key) {
      if (key === shownKey || !root.querySelector(QUESTION)) return;
      shownKey = key;
      shownAt = performance.now();
      pressBefore = press;
    },
  };
}
