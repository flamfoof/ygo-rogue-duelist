// The purple blink that shows what stops a card from being activated (user, 2027-01-02): the relic or curse icon, or the
// card on the field. When nothing else stops it, the card itself blinks.
const PURPLE = "#b04dff";
const BLINKS = 3;
const BLINK_MS = 500; // two a second, below the three flashes a second that can trigger seizures
const LAYER = "3"; // above neighbouring cards, whose edges would cover the outline
const running = new WeakMap();

const lit = {
  outline: `4px solid ${PURPLE}`,
  outlineOffset: "0px",
  boxShadow: `0 0 18px 8px ${PURPLE}`,
  zIndex: LAYER,
};
const dark = {
  outline: "4px solid transparent",
  outlineOffset: "0px",
  boxShadow: `0 0 0 0 transparent`,
  zIndex: LAYER,
};

function blink(el) {
  running.get(el)?.cancel();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  running.set(
    el,
    still
      ? el.animate([lit, lit], { duration: BLINKS * BLINK_MS })
      : el.animate([dark, lit, dark], {
          duration: BLINK_MS,
          iterations: BLINKS,
        }),
  );
}

// The icons of one relic: in the two relic rows, and in the player list of a Draft Onslaught duel, where data-seat is the
// owner's room seat.
function relicSelectors(key, { relicSides, roomSeat }) {
  const id = CSS.escape(key),
    listed = `.onslaught-hud-relics [data-relic="${id}"]`,
    own = `[data-seat="${roomSeat}"]`,
    selectors = [];
  if (relicSides?.[0]?.includes(key))
    selectors.push(
      `.active-relic-strip [data-relic="${id}"]`,
      `${listed}${own}`,
    );
  else selectors.push(`[data-enemy-relic="${id}"]`, `${listed}:not(${own})`);
  return selectors;
}

// cause: activation-reasons.js activationCause; self: the element of the card the player tapped.
// owners: {relicSides: both sides' relic keys, roomSeat: this player's seat in the online room, if any}.
export function blinkCause(root, cause, self, owners) {
  const selectors = [
    ...cause.relics.flatMap((key) => relicSelectors(key, owners)),
    ...cause.curses.map((key) => `[data-curse="${CSS.escape(key)}"]`),
    ...cause.cards.map(
      ({ player, loc, seq }) => `.zone[data-zone="${player},${loc},${seq}"]`,
    ),
  ];
  const found = selectors.length
    ? [...root.querySelectorAll(selectors.join(","))]
    : [];
  for (const el of found.length ? found : [self]) blink(el);
}
