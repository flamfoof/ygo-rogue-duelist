// The Options window of a duel (gear button) and the Surrender window it opens.
// Music and Sound Effects sit on top (user, 2026-12-25, UI idea 40.3), so nobody has to open Settings to turn the music
// down: they are the sliders of Settings › Sound, with the same ids, so mobile.js's slider handler plays them live.
// mobile.js makes the buttons, since each kind of duel (solo, Tag, rooms, Free Duel, tutorial) offers its own.
import { holdButton } from "../ui/hold-button.js";

// How long "Hold to surrender" is held (UI idea 46.3): too long for a slip of the finger, too short to annoy.
const SURRENDER_HOLD_MS = 1000;

// sound: the slider rows; buttons: the markup of the window's buttons, already joined.
export const duelOptionsMarkup = (sound, buttons) =>
  `<div class="settings-v2 duel-options-sound">${sound}</div><div class="duel-options-grid">${buttons}</div>`;

// explain: what surrendering ends; back: the data-do of "Keep dueling" (it differs, since a solo duel also wakes the CPU).
export const surrenderMarkup = (explain, back) =>
  `<p>${explain}</p><div class="surrender-actions"><button data-do="${back}">Keep dueling</button>${holdButton("Hold to surrender", "confirm-surrender", SURRENDER_HOLD_MS)}</div>`;

// What surrendering ends in an online duel room, by the room's mode.
export const collectorSurrenderText = (room) => {
  if (room?.onslaught)
    return "This takes you out of the current duel. The other two play on.";
  if (room?.rotating)
    return "This concedes the current duel. Your opponent wins it.";
  return "This concedes the current duel. Your opponent gains one win in the best-of-three match.";
};
