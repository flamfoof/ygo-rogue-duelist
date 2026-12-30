// A soft light spreading from the point where a menu button is pressed (user, 2026-12-29). Mounted by menu-feel.js. The
// light is a layer inside the button, so it scrolls and moves with it (user, 2026-12-30).
import { newEffectsOn, transient, wallMs } from "../duel/duel-motion.js";
const LIGHT_MS = 420;
// Large tiles and buttons that are a picture keep only their press depth.
const LARGEST_BUTTON_PX = 520;
const PICTURE_BUTTONS =
  ".cardbtn,.menu-card,.portrait,[data-pick],[data-inspect]";
const LAYER = "press-light"; // an element name of its own, so no style for a button's contents applies to it
// Shows the light on `button` for the press in `event`.
export function pressLight(button, event) {
  if (!newEffectsOn() || button.matches(PICTURE_BUTTONS)) return;
  const rect = button.getBoundingClientRect();
  if (!rect.width || rect.width > LARGEST_BUTTON_PX) return;
  button.querySelector(LAYER)?.remove();
  const light = document.createElement(LAYER);
  light.setAttribute("aria-hidden", "true");
  // Shares of the button, so UI Scale and the button's own scale do not matter.
  light.style.setProperty(
    "--light-x",
    ((event.clientX - rect.left) / rect.width) * 100 + "%",
  );
  light.style.setProperty(
    "--light-y",
    ((event.clientY - rect.top) / rect.height) * 100 + "%",
  );
  light.style.setProperty(
    "--light-size",
    2 * Math.max(button.offsetWidth, button.offsetHeight) + "px",
  );
  if (getComputedStyle(button).position === "static")
    button.classList.add("press-lit");
  button.append(light);
  transient(light, [{ opacity: 0.7 }, { opacity: 0 }], {
    duration: wallMs(LIGHT_MS),
    easing: "ease-out",
  });
  light.animate([{ transform: "scale(.1)" }, { transform: "scale(1)" }], {
    duration: wallMs(LIGHT_MS),
    easing: "ease-out",
    pseudoElement: "::after",
  });
}
