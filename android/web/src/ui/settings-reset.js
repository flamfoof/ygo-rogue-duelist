// Dec 23c (Discord WhiteTetsu; dev: "i'll add an option to reset all your settings to default in each settings tab"):
// the reset icon of a Settings tab puts back only that tab's settings (every tab since 2026-12-25, UI ideas 79.3).
// The keys below are dropped from settings.json; storage.py settings() then fills in each default, so the defaults live
// in one place. Switches kept elsewhere are put back one by one (setting-defaults.js resetSettingRow), the Hotkeys tab
// clears its keys. Language, Fullscreen, Preload Game Assets and Cloud Save have no default and stay as they are.
export const SETTINGS_RESET_KEYS = {
  sound: [
    "master",
    "unmuteMaster",
    "music",
    "unmuteMusic",
    "sound",
    "unmuteSound",
    "voice",
    "unmuteVoice",
    "menu",
    "unmuteMenu",
  ],
  gameplay: [
    "deckStacks",
    "pauseWhenHidden",
    "holdToRead",
    "sharedMarks",
    "randomizedCards",
    "doubleClickPlay",
    "legacyChainSometimes",
    "autoToss",
    "fasterAnimations",
    "skipPackAnimations",
    "explainActions",
    "explainPrompts",
    "autoPlacement",
    "autoPlacementSet",
    "autoPickSingle",
    "onlineChat",
    "manualResponseWindow",
    "cpuDelay",
  ],
  display: [
    "orientation",
    "notchSpace",
    "textSize",
    "uiScale",
    "deckColumns",
    "deckSplit",
    "deckSplitSet",
    "deckTraitCounts",
    "reduceMotion",
    "japaneseNames",
    "fpsCap",
    "performanceMode",
    "simpleBackgrounds",
  ],
  effects: ["effectsOff", "spinEffects", "legacyAnimations"],
};
// Per-device switches kept in browser storage (mobile.js PAD_INPUT_KEY / PAD_LEGEND_KEY): removed = back to on.
export const SETTINGS_RESET_STORAGE = {
  gameplay: ["ygo-pad-input", "ygo-pad-legend", "ygo-deck-stacks"],
};
// The arrow of every "Reset to default" button in Settings.
export const RESET_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>';
// True when `tab` has settings of its own in settings.json.
export const resettableTab = (tab) => Object.hasOwn(SETTINGS_RESET_KEYS, tab);
// A copy of `settings` without the tab's keys (the backend gives them their defaults); other settings untouched.
export function withoutTabSettings(settings, tab) {
  const out = { ...settings };
  for (const key of SETTINGS_RESET_KEYS[tab] || []) delete out[key];
  return out;
}
