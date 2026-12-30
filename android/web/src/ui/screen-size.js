// How much room the page has at the current UI Scale. CSS media queries ignore UI Scale, so display-options.js puts these
// classes on <html> for the styles that need them (opponent list: _25-duel-effects.scss).
const SHORT_SCREEN_HEIGHT = 650,
  VERY_SHORT_SCREEN_HEIGHT = 450,
  WIDE_ROWS_WIDTH = 840;

// The window's size in its own pixels and the scale as a factor (2 = 200%). A scale below 100% counts as 100%.
export function screenSizeClasses(width, height, scale) {
  const zoom = Math.max(1, scale);
  return {
    "short-screen": height / zoom <= SHORT_SCREEN_HEIGHT,
    "very-short-screen": height / zoom <= VERY_SHORT_SCREEN_HEIGHT,
    // Lists with one wide row per entry; narrower portrait screens use the phone rows.
    "wide-rows": width > height || width / zoom >= WIDE_ROWS_WIDTH,
  };
}

// An upright duel needs this much height in its own pixels: with less, the card details and the hand leave the field no
// room (4 px zones on a phone at 200%).
const UPRIGHT_DUEL_HEIGHT = 560,
  SCALE_STEPS = 20; // per 100%: steps of 5%, like the UI Scale slider

// The highest scale a duel gets in an upright window of this size, never below 1: 1.5 (150%) on a 390 x 844 phone. Wide
// windows have no limit (user, 2026-12-29).
export function duelScaleLimit(width, height) {
  if (width > height) return Infinity;
  const limit =
    Math.floor((height / UPRIGHT_DUEL_HEIGHT) * SCALE_STEPS) / SCALE_STEPS;
  return Math.max(1, limit);
}
