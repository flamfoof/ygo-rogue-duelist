// Buttons that only work when they are held (user, 2026-12-25: "hold to delete"): a bar fills
// while the button is pressed, and only a full bar runs the button's data-do action. One wrong tap does nothing.
// Used by Settings › Reset Progress. The fill is one CSS transition, so it costs nothing
// while no button is held.
//
// A controller or a screen reader cannot hold a button, only press it: there the first press asks and a second press
// within CONFIRM_WINDOW_MS runs the action.
export const CONFIRM_WINDOW_MS = 4000;
const HINT_MS = 1600;
// A click this soon after a finger or mouse press belongs to that press.
const CLICK_AFTER_PRESS_MS = 1000;

// Markup of a hold button. label: its text; action: its data-do; ms: how long it is held.
export const holdButton = (label, action, ms, extra = "", cls = "") =>
  `<button class="hold-button ${cls}" data-do="${action}" data-hold="${ms}" style="--hold-ms:${ms}ms" ${extra}><span class="hold-fill" aria-hidden="true"></span><span class="hold-label">${label}</span></button>`;

// Shows `text` on the button for `ms`, then its own label again.
function hint(button, text, ms) {
  const label = button.querySelector(".hold-label");
  if (!label) return;
  button.holdLabel ??= label.textContent;
  label.textContent = text;
  clearTimeout(button.holdHint);
  button.holdHint = setTimeout(() => {
    label.textContent = button.holdLabel;
    delete button.dataset.holdAsked;
  }, ms);
}

// Installs the one set of listeners for every hold button of the page. `root` is the window; tests pass their own.
export function installHoldButtons(root = globalThis.window) {
  let held = null,
    timer = 0,
    lastPress = -Infinity;
  const target = (event) => event?.target?.closest?.("[data-hold]");
  const release = (event) => {
    // The click that follows a release belongs to it, however long the button was held.
    if (target(event)) lastPress = event.timeStamp;
    clearTimeout(timer);
    held?.classList.remove("holding");
    held = null;
  };
  const run = (button) => {
    release();
    if (!button.isConnected || button.disabled) return;
    button.dataset.holdDone = "1";
    button.click();
    delete button.dataset.holdDone;
  };
  const start = (button) => {
    if (held || !button || button.disabled) return;
    held = button;
    button.classList.add("holding");
    timer = setTimeout(() => run(button), +button.dataset.hold);
  };
  root.addEventListener("pointerdown", (event) => {
    // A controller sends made-up pointer events: they are a press, not a hold.
    if (!event.isTrusted || !target(event)) return;
    lastPress = event.timeStamp;
    start(target(event));
  });
  for (const name of ["pointerup", "pointercancel", "blur"])
    root.addEventListener(name, release);
  root.addEventListener("pointerout", (event) => {
    if (held && !held.contains(event.relatedTarget)) release();
  });
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (!target(event)) return;
    lastPress = event.timeStamp;
    if (!event.repeat) start(target(event));
  });
  root.addEventListener("keyup", release);
  // A long press must not open the browser's menu on a phone.
  root.addEventListener("contextmenu", (event) => {
    if (target(event)) event.preventDefault();
  });
  // Before the game's own click handlers: only a full bar, or the second press of a controller, gets through.
  root.addEventListener(
    "click",
    (event) => {
      const button = target(event);
      if (!button || button.dataset.holdDone) return;
      const pressed =
        event.isTrusted && event.timeStamp - lastPress < CLICK_AFTER_PRESS_MS;
      if (!pressed && button.dataset.holdAsked) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (pressed) {
        hint(button, "Keep holding", HINT_MS);
        return;
      }
      hint(button, "Press again to confirm", CONFIRM_WINDOW_MS);
      button.dataset.holdAsked = "1";
    },
    true,
  );
}
