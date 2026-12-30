// A bright blue glint that crosses the shop's Next Duel button now and then (user, 2026-12-29). Mounted once by mobile.js.
// Between two glints nothing is animated, so a resting shop draws no frames for it.
import { motionPreferences } from "../duel/duel-motion.js";
const GLINT_EVERY_MS = 4000;
const GLINT_MS = 700;
const FRAMES = [
  { transform: "translateX(-130%) skewX(-20deg)", opacity: 0.9 },
  { transform: "translateX(330%) skewX(-20deg)", opacity: 0.9 },
];
// One glint, when the shop is on screen and its button can be pressed.
function glint(app) {
  const button = app.querySelector(".shop-next:not(:disabled)");
  if (!button || document.hidden || document.querySelector("dialog[open]"))
    return;
  const { reduced, lite } = motionPreferences();
  if (reduced || lite) return;
  button.animate(FRAMES, {
    pseudoElement: "::after",
    duration: GLINT_MS,
    easing: "ease-in-out",
  });
}
// Starts the glints for every shop drawn in `app`, solo and Tag Duel.
export function mountNextDuelShine(app) {
  setInterval(glint, GLINT_EVERY_MS, app);
}
