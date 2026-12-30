// A soft light spreading from the point where a menu button is pressed (user, 2026-12-29). Mounted by menu-feel.js. It
// is drawn over the button, not inside it, so a redraw of the screen never cuts or moves it.
import { motionPreferences, wallMs } from "../duel/duel-motion.js";
import { pageRect, unzoom } from "./ui-zoom.js";
const LIGHT_MS = 420;
// Large tiles and buttons that are a picture keep only their press depth.
const LARGEST_BUTTON_PX = 520;
const PICTURE_BUTTONS =
  ".cardbtn,.menu-card,.portrait,[data-pick],[data-inspect]";
// Shows the light on `button` for the press in `event`.
export function pressLight(button, event) {
  const { reduced, lite } = motionPreferences();
  if (reduced || lite || button.matches(PICTURE_BUTTONS)) return;
  const rect = pageRect(button);
  if (!rect.width || rect.width > LARGEST_BUTTON_PX) return;
  const size = 2 * Math.max(rect.width, rect.height),
    clip = document.createElement("div"),
    light = document.createElement("i");
  clip.className = "press-light";
  Object.assign(clip.style, {
    left: rect.left + "px",
    top: rect.top + "px",
    width: rect.width + "px",
    height: rect.height + "px",
    borderRadius: getComputedStyle(button).borderRadius,
  });
  Object.assign(light.style, {
    left: unzoom(event.clientX) - rect.left - size / 2 + "px",
    top: unzoom(event.clientY) - rect.top - size / 2 + "px",
    width: size + "px",
    height: size + "px",
  });
  clip.append(light);
  // A window (dialog) is drawn above the page, so its buttons need the light inside it.
  (button.closest("dialog") || document.body).append(clip);
  light
    .animate(
      [
        { opacity: 0.7, transform: "scale(.1)" },
        { opacity: 0, transform: "scale(1)" },
      ],
      { duration: wallMs(LIGHT_MS), easing: "ease-out" },
    )
    .finished.catch(() => {})
    .finally(() => clip.remove());
}
