// The results of the 150K player Christmas poll in the menus (user, 2027-01-02): a popup at the start, once per player,
// that offers the Deep Dive minigame with a small "Skip to results" under it; a card at the top of the bell's patch
// notes window; and the bell's dot until either was opened. They appear once the poll is closed (survey-150k.js). The
// minigame and the results (deep-dive.js) load only when opened, and nothing about them is sent anywhere.
import { esc, read, write } from "./survey-common.js";
import { poll150kClosed } from "./survey-150k.js";
import { assetURL } from "../core/startup-assets.js";

// localStorage keys (keep the names). SEEN: the popup was closed or used. DIVE_SAVE: the one playthrough (deep-dive.js).
const SEEN = "ygo-survey-150k-results-seen";
export const DIVE_SAVE = "ygo-survey-150k-dive";
// Mako Tsunami, the diver of the minigame.
export const DIVER = "assets/dm09.png";
// A popup that lost its turn to another window tries again this long after that window closes (notices wait ~300 ms).
const RETRY_AFTER_CLOSE_MS = 450;

// dialogFn: mobile.js's window opener. content: the game content. modal: the shared #modal <dialog>.
// volume(): the effects volume (0-1). waiting: the canShow() of a popup that another window pushed back.
let dialogFn = null,
  content = null,
  modal = null,
  volume = () => 1,
  waiting = null;

// mobile.js calls this on every main menu; only the first call binds anything.
export function initResults150k(dialog, gameContent, { soundVolume } = {}) {
  dialogFn = dialog;
  content = gameContent;
  if (soundVolume) volume = soundVolume;
  if (!modal) {
    modal = document.querySelector("#modal");
    modal?.addEventListener("click", onClick);
    modal?.addEventListener("close", onClose);
  }
  syncBell();
}
const offered = () => poll150kClosed() && !!content;
function syncBell() {
  document
    .querySelector(".title .patch-notes-button")
    ?.classList.toggle("has-results", offered() && !read(SEEN));
}
function markSeen() {
  waiting = null;
  write(SEEN, 1);
  syncBell();
}

const played = () => {
  const save = read(DIVE_SAVE);
  return !!save && (save.skipped || save.finished);
};
// The card in the bell window.
export function resultsBanner150k() {
  if (!offered()) return "";
  const done = played();
  const buttons = done
    ? '<button class="primary" data-results="results">See results</button>'
    : '<button data-results="results">Skip to results</button><button class="primary" data-results="play">Play the minigame</button>';
  return `<div class="survey-banner poll-banner"><div><h3>150K player Christmas poll results</h3>${done ? "" : "<p>Play the minigame, then see who won what.</p>"}</div><div class="survey-banner-actions">${buttons}</div></div>`;
}

// The patch notes are showing: the popup opens after they, and anything queued behind them, close.
export function queueResults150k(canShow) {
  waiting = canShow;
}
// Opens the popup once per player when canShow() allows it.
export function maybeShowResults150k(canShow) {
  waiting = canShow;
  if (!dialogFn || read(SEEN) || !offered() || !canShow()) return;
  dialogFn(
    "The poll results are in!",
    `<div class="results-popup"><div class="results-popup-sea"><img src="${esc(assetURL(DIVER))}" alt=""></div><p>Over 12,000 players voted in the 150K player Christmas poll. Find the answers that few of them picked, and dive as deep as you can!</p><button class="primary results-popup-play" data-results="play">Play the minigame</button><button class="results-popup-skip" data-results="results">Skip to results</button></div>`,
  );
}
function onClose() {
  if (modal.querySelector(".results-popup")) markSeen();
  else if (waiting && !read(SEEN))
    setTimeout(() => {
      if (waiting && !modal.open) maybeShowResults150k(waiting);
    }, RETRY_AFTER_CLOSE_MS);
}
function onClick(event) {
  const button = event.target.closest?.("[data-results]");
  if (!button) return;
  const screen = button.dataset.results;
  markSeen();
  button.disabled = true;
  import("./deep-dive.js")
    .then((module) =>
      module.openDeepDive(screen, { dialog: dialogFn, content, modal, volume }),
    )
    .catch((error) => {
      console.error(error);
      button.disabled = false;
    });
}
