// The name a player goes by in Draft Duels (user, 2026-12-30): typed above Quick Match on the character select, kept on this
// device. An empty name, or one with a slur (chat-filter.js), is replaced by the character's own name.
// Imported by draft-character-select.js, draft-ui.js, collector-ui.js and spectate-ui.js.
import { hasSlur } from "../multiplayer/chat-filter.js";
import { cleanRoomName } from "../multiplayer/room-list.js";

const KEY = "ygo-draft-nickname"; // localStorage key; must stay
export const NICKNAME_MAX = 20;
const esc = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
// The saved nickname, or "" when none is set or storage is unavailable.
export function savedNickname() {
  try {
    return cleanRoomName(localStorage.getItem(KEY)).slice(0, NICKNAME_MAX);
  } catch {
    return "";
  }
}
export function saveNickname(name) {
  try {
    localStorage.setItem(KEY, String(name).slice(0, NICKNAME_MAX));
  } catch {
    // Storage is full or blocked: the name lasts until the screen closes.
  }
}
// The name to play a Draft under with this character.
export function draftName(character) {
  const nickname = savedNickname();
  return nickname && !hasSlur(nickname) ? nickname : character.name;
}
// How a room's player is called on every screen: the name they joined with, else their character's.
export const playerLabel = (player, content) =>
  player?.name || content.characters?.[player?.character]?.name || "";
// The text box; what is typed is saved as it changes (wire below).
export const nicknameField = () =>
  `<input class="draft-nickname" maxlength="${NICKNAME_MAX}" autocomplete="off" spellcheck="false" placeholder="Nickname" aria-label="Nickname" value="${esc(savedNickname())}">`;
// One listener for every nickname box, installed with the first import.
if (typeof document !== "undefined")
  document.addEventListener("input", (event) => {
    if (event.target?.classList?.contains("draft-nickname"))
      saveNickname(event.target.value);
  });
