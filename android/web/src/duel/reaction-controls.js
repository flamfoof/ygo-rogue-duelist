// Places the confirm and cancel buttons of a chain or activation offer (mobile.js reactionMarkup) on the phase strip, over
// the middle card zone, and keeps them there while the board changes size: a phone that is turned, a resized window, or
// Settings docked beside the board. Imported by mobile.js.
import { pageRect } from "../ui/ui-zoom.js";

// Space between two card zones, in px.
const ZONE_GAP = 5;

function place(controls, field) {
  const strip = document.querySelector(".phases");
  if (!strip) return;
  const stripBox = pageRect(strip),
    fieldBox = pageRect(field),
    zone = document.querySelector(".mat [data-zone]");
  controls.style.left = `${stripBox.left + stripBox.width / 2 - fieldBox.left}px`;
  controls.style.top = `${stripBox.top + stripBox.height / 2 - fieldBox.top}px`;
  if (zone)
    controls.style.setProperty(
      "--reaction-spacing",
      `${pageRect(zone).width + ZONE_GAP}px`,
    );
}

let watcher = null,
  watched = null;
// Places the buttons again whenever the field changes size; stops with the offer.
function follow(field) {
  if (typeof ResizeObserver !== "function") return;
  watcher ??= new ResizeObserver(placeReactionControls);
  if (field === watched) return;
  watcher.disconnect();
  watched = field;
  if (field) watcher.observe(field);
}

/** Puts the buttons of the open offer on the phase strip. Runs after every redraw of the board. */
export function placeReactionControls() {
  const controls = document.querySelector(".field-reaction"),
    field = controls?.offsetParent || null;
  follow(field);
  if (field) place(controls, field);
}

/**
 * Greys out ✓ and ✕ while the effect chooser is open and gives them back afterwards: a click beside the chooser hit the ✕
 * behind it and passed (CaptDarkMatter, Discord 2026-12-29). A button that was grey already stays grey. The popup that
 * explains the two buttons is hidden meanwhile.
 */
export function lockReactionControls(locked) {
  const buttons = document.querySelectorAll(
    locked
      ? ".reaction-buttons button:not(:disabled)"
      : ".reaction-buttons button[data-locked]",
  );
  for (const button of buttons) {
    button.disabled = locked;
    button.toggleAttribute("data-locked", locked);
  }
  document.querySelector(".reaction-prompt")?.toggleAttribute("hidden", locked);
}
