// Settings that differ from their default (user, 2026-12-25, UI ideas 79.3): their row gets a dot and its own small
// reset button, and the reset icon of a Settings tab works while its tab has at least one such row. Imported by
// mobile.js; the Hotkeys tab draws the mark itself (hotkeys-ui.js). The defaults of settings.json come from the backend (storage.py default_settings), so they live in one place.
//
// The rows are read as they stand on the page, so every way a setting can change (a tap, a slider, a sync) is covered by
// one markChangedSettings call; putting a setting back works the control itself, which runs that setting's own handler.
import { RESET_ICON } from "./settings-reset.js";

// Control -> its key in settings.json.
const SAVED_CONTROLS = {
  "#master": "master",
  "#music": "music",
  "#sound": "sound",
  "#voice": "voice",
  "#menu": "menu",
  "[data-pause-hidden]": "pauseWhenHidden",
  "[data-hold-read]": "holdToRead",
  "[data-shared-marks]": "sharedMarks",
  "[data-double-play]": "doubleClickPlay",
  "[data-legacy-chain]": "legacyChainSometimes",
  "[data-auto-toss]": "autoToss",
  "[data-faster-animations]": "fasterAnimations",
  "[data-skip-packs]": "skipPackAnimations",
  "[data-explain-actions]": "explainActions",
  "[data-explain-prompts]": "explainPrompts",
  "[data-auto-placement]": "autoPlacement",
  "[data-auto-pick-single]": "autoPickSingle",
  "[data-online-chat-setting]": "onlineChat",
  "#manual-response-window": "manualResponseWindow",
  "#cpu-delay": "cpuDelay",
  "[data-orientation]": "orientation",
  "[data-notch-space]": "notchSpace",
  "#text-size": "textSize",
  "#ui-scale": "uiScale",
  "[data-deck-split-toggle]": "deckSplit",
  "[data-deck-traits-toggle]": "deckTraitCounts",
  "[data-reduce-motion]": "reduceMotion",
  "[data-japanese-names]": "japaneseNames",
  "#fps-cap": "fpsCap",
  "[data-performance-mode]": "performanceMode",
  "[data-simple-backgrounds]": "simpleBackgrounds",
  "[data-spin-effects]": "spinEffects",
  "[data-legacy-animations]": "legacyAnimations",
  "[data-randomized-cards]": "randomizedCards",
};
// Switches saved another way (browser storage, a list, the launcher), with their defaults. Without a default, so never
// marked: Cloud Save and Preload Game Assets (the game asks on the first start), Language and Fullscreen.
const OTHER_CONTROLS = {
  "[data-mute-all]": false,
  "[data-deck-stacks]": true,
  "[data-pad-input]": true,
  "[data-pad-legend]": true,
  "[data-deck-columns-auto]": true,
  "[data-dual-screen]": false,
  "[data-visual-effect]": true,
  "[data-local-replays]": true,
  "[data-usage-stats]": true,
  "[data-auto-update]": true,
};
const ROW = ".set-row";

// Every known control inside root with its default: [control, default].
function* controls(root, defaults) {
  for (const [selector, key] of Object.entries(SAVED_CONTROLS))
    if (key in defaults)
      for (const control of root.querySelectorAll(selector))
        yield [control, defaults[key]];
  const others = { ...OTHER_CONTROLS, ...defaults.controls };
  for (const [selector, value] of Object.entries(others))
    for (const control of root.querySelectorAll(selector))
      yield [control, value];
}
// What a control is set to: a switch, the row of text sizes or UI Scale (data-value), a slider or a select.
function controlValue(control) {
  if (control.type === "checkbox") return control.checked;
  if (control.dataset.value !== undefined) return Number(control.dataset.value);
  return control.type === "range" ? Number(control.value) : control.value;
}

const resetButton = `<button type="button" class="setting-default" data-do="setting-default" aria-label="Reset to default" title="Reset to default">${RESET_ICON}<span>Default</span></button>`;
// Marks one row as changed, or takes the mark away.
function markRow(row, control, changed) {
  row.classList.toggle("setting-changed", changed);
  const button = row.querySelector(".setting-default");
  if (changed && !button)
    (control.closest(".set-control") || control).insertAdjacentHTML(
      "beforebegin",
      resetButton,
    );
  if (changed || !button) return;
  // A keyboard or controller keeps its place in the list when the button it pressed goes away.
  if (button === document.activeElement)
    (control.matches("input, select")
      ? control
      : control.querySelector("button")
    )?.focus({ preventScroll: true });
  button.remove();
}

// Marks the changed rows inside root and switches the tab's reset icon. defaults: storage.py's defaults; its `controls`
// may add {selector: default} for defaults only the page knows.
export function markChangedSettings(root, defaults) {
  if (!root || !defaults) return;
  for (const [control, value] of controls(root, defaults)) {
    const row = control.closest(ROW);
    if (row)
      markRow(
        row,
        control,
        controlValue(control) !== value || !!row.closest(".line-muted"),
      );
  }
  const reset = root.querySelector(".settings-reset-icon");
  if (reset) reset.disabled = !root.querySelector(".setting-changed");
}

// The names of the changed rows inside root, as they read on the page.
export const changedSettingNames = (root) => [
  ...new Set(
    [...root.querySelectorAll(".setting-changed")].map(
      (row) => row.querySelector(".set-text b").textContent,
    ),
  ),
];

// Puts one changed row back to its default by working its control, as the player would.
export function resetSettingRow(row, defaults) {
  for (const [control, value] of controls(row, defaults)) {
    if (control.type === "checkbox") control.checked = value;
    else if (control.matches(".size-steps")) {
      control.querySelector(`[data-step="${value}"]`).click();
      continue;
    } else control.value = value;
    if (control.type === "range")
      control.dispatchEvent(new Event("input", { bubbles: true }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
