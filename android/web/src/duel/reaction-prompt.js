// What a chain or activation offer asks, for the popup of Settings > Gameplay > Explain Response Prompts. The board looks
// almost the same before and after a card is picked, so a player took "use the picked card?" for "add another card?" and
// passed (CaptDarkMatter, Discord 2026-12-29). Pure: mobile.js reactionPanel looks the names up and draws it.
//
// The question stands in an element of its own, away from the card name, so i18n.js finds its translation; the note is
// translated before noteMarkup puts pictures into it.
import { padGlyph } from "../platform/gamepad.js";

const PASS = "Pick a glowing card, or ✕ to pass.";
// The controller buttons that press ✓ and ✕ in a duel (gamepad.js).
const PAD_KEYS = { "✓": "start", "✕": "b" };

/**
 * A note (translated and escaped) with ✓ and ✕ also as the controller's buttons. The stylesheet shows the pictures while a
 * controller is in use (.pad-active) and the signs otherwise, so changing device needs no redraw.
 */
export const noteMarkup = (note, padKind) =>
  note.replace(
    /[✓✕]/g,
    (sign) =>
      `<span class="prompt-sign">${sign}</span><img class="prompt-pad" data-pad-key="${PAD_KEYS[sign]}" src="${padGlyph(PAD_KEYS[sign], padKind)}" alt="${sign}">`,
  );

/**
 * The popup's lines: { ask, code, name, note }. `code` is the card whose picture is shown (0: none), `name` replaces its
 * name when there is no card.
 *  - picked: code of the card waiting for ✓, 0 when none is
 *  - forced: code of the card ✕ activates in a window without a pass, 0 when passing is allowed
 *  - link: code of the last chain link, 0 when there is no chain
 *  - asking: code of the only card a Yes/No offer is about, 0 for a window with a choice of cards
 *  - attacker: code of the attacking monster, 0 when no attack is going on
 *  - phase: name of the phase or battle step
 */
export function reactionPrompt({
  picked = 0,
  forced = 0,
  link = 0,
  asking = 0,
  attacker = 0,
  phase = "",
}) {
  if (picked)
    return {
      ask: link ? "Chain effect?" : "Activate effect?",
      code: picked,
      name: "",
      note: "✓ to confirm, ✕ to go back.",
    };
  if (forced)
    return {
      ask: "Must activate",
      code: forced,
      name: "",
      note: "Pick a glowing card, or ✕ to activate this one.",
    };
  if (asking)
    return { ask: "Activate a card?", code: asking, name: "", note: PASS };
  if (link)
    return { ask: "Chain a card onto?", code: link, name: "", note: PASS };
  if (attacker)
    return { ask: "Respond to attack?", code: attacker, name: "", note: PASS };
  return { ask: "Activate a card?", code: 0, name: phase, note: PASS };
}
