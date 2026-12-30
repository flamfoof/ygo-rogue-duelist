// The chain panel of a Spell or Trap (user, 2026-12-29): only the card itself, large in the middle of the field. A Spell
// rises there from its zone, a Trap snaps over from its back. Imported by mobile.js, which owns the panel.
import { visible } from "./duel-motion.js";
import { pageRect } from "../ui/ui-zoom.js";
const TYPE_SPELL = 2;
const TYPE_TRAP = 4;
const ENTER_MS = 260;
// True when a card of this engine type is shown as a card instead of the text panel.
export const showsAsCard = (type) =>
  !!(Number(type) & (TYPE_SPELL | TYPE_TRAP));
// Moves the panel's picture from the card's zone (or from slightly smaller, without one) to the middle.
export function enterChainCard(panel, zone, type) {
  const img = panel.querySelector("img"),
    from = visible(zone),
    to = pageRect(img);
  const start = from
    ? {
        x: from.left + from.width / 2 - to.left - to.width / 2,
        y: from.top + from.height / 2 - to.top - to.height / 2,
        scale: from.height / (to.height || from.height),
      }
    : { x: 0, y: 0, scale: 0.8 };
  const place = (share, scale, turn = 0) =>
    `perspective(900px) translate(${start.x * share}px,${start.y * share}px) scale(${scale}) rotateY(${turn}deg)`;
  const isTrap = !!(Number(type) & TYPE_TRAP);
  return img.animate(
    isTrap
      ? [
          { opacity: 0.4, transform: place(1, start.scale, -90) },
          { opacity: 1, transform: place(0, 1.18, 0), offset: 0.7 },
          { opacity: 1, transform: place(0, 1) },
        ]
      : [
          { opacity: 0.4, transform: place(1, start.scale) },
          { opacity: 1, transform: place(0, 1) },
        ],
    { duration: ENTER_MS, easing: "cubic-bezier(.2,.7,.3,1)" },
  );
}
