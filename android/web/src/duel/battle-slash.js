// Attack effects (user, 2026-12-29): one slash over an attacked monster, three claw cuts over the hand of a player hit
// directly. Imported by mobile.js. Each cut is one painted shape that only scales, moves and fades.
import { overlay, transient } from "./duel-motion.js";
import { pageRect } from "../ui/ui-zoom.js";
const CUT_MS = 420;
const CUT_STAGGER_MS = 55;
// The moment of the strike, as a share of its length, at which the cut starts: as the lunging card arrives
// (duel-motion.js attackStrike).
const HIT_AT = 0.5;
const CUT_ANGLE = -42;
const CLAW_CUTS = 3;
// One step sideways from a cut to the next, as x and y shares: at right angles to CUT_ANGLE.
const SIDEWAYS = {
  x: Math.sin((-CUT_ANGLE * Math.PI) / 180),
  y: Math.cos((-CUT_ANGLE * Math.PI) / 180),
};
const CUT_THICKNESS = 0.09;
const EDGE_SPACE = 0.36;
// The effect's side as a share of the field's height.
const SLASH_SIZE = 0.6;
const CLAW_SIZE = 0.85;
// Distance between two claw cuts, as a share of the effect's side.
const CLAW_GAP = 0.16;
// The cut shoots across, stands for a moment and thins out. Each part has its own curve.
const CUT_FRAMES = [
  { opacity: 0, transform: "translateX(-60%) scaleX(.1)" },
  { opacity: 1, offset: 0.05, easing: "cubic-bezier(.2,.7,.3,1)" },
  { opacity: 1, transform: "translateX(0) scaleX(1)", offset: 0.35 },
  {
    opacity: 1,
    transform: "translateX(4%) scale(1,.75)",
    offset: 0.6,
    easing: "ease-in",
  },
  { opacity: 0, transform: "translateX(20%) scale(1,.05)" },
];
// Cuts across `target` in the attacker's colour as its strike of strikeMs lands; direct: the three claw cuts. Returns the
// animations.
export function attackSlash(target, field, { color, direct, strikeMs }) {
  const at = pageRect(target),
    board = pageRect(field),
    size = board.height * (direct ? CLAW_SIZE : SLASH_SIZE),
    count = direct ? CLAW_CUTS : 1;
  // A hand at the edge of the field keeps most of the cuts on the board.
  const middleY = Math.min(
    Math.max(at.top + at.height / 2, board.top + size * EDGE_SPACE),
    board.bottom - size * EDGE_SPACE,
  );
  return Array.from({ length: count }, (_, index) => {
    const shift = (index - (count - 1) / 2) * size * CLAW_GAP;
    const cut = overlay(
      {
        left: at.left + at.width / 2 - size / 2 + shift * SIDEWAYS.x,
        top: middleY - size * (CUT_THICKNESS / 2) + shift * SIDEWAYS.y,
        width: size,
        height: size * CUT_THICKNESS,
      },
      "attack-slash",
    );
    cut.style.rotate = CUT_ANGLE + "deg";
    cut.style.setProperty("--fx-color", color);
    return transient(cut, CUT_FRAMES, {
      duration: CUT_MS,
      delay: strikeMs * HIT_AT + index * CUT_STAGGER_MS,
      fill: "backwards",
    });
  });
}
