// Autobattle ("Autoplay" in a duel's Options window; user, 2026-12-31): the CPU plays the player's Duels for people who want to watch. It
// answers the player's prompts the way Millennium Puzzlebox does (mobile.js partnerHolds and schedulePartner). The
// "Auto" button on the Duel screen gives control back and hands it over again. Its Duels
// count like the player's own (user, 2027-01-02); only the global win rates leave them out (global-stats.js runResult).
import { cpuPlaysForYou } from "../relics/puzzlebox.js";

/**
 * True where Autobattle may play: campaign Duels and Free Duels. Never online or Tag with other players, the tutorial, a
 * Mod Maker test of both sides, a Shadow Betting Destiny Duel or a mod's own Duel (both pay out by the result). With
 * Millennium Puzzlebox the CPU plays anyway, and there is no taking control back.
 */
export function autobattleAllowed(run, { sandbox, tag, lesson } = {}) {
  if (!run || tag || lesson) return false;
  const { bothSides, destiny, modDuel } = sandbox?.setup || {};
  if (bothSides || destiny || modDuel) return false;
  return !cpuPlaysForYou(run, { sandbox, tag, lesson });
}

const buttonHint = (playing) =>
  playing ? "Play this Duel yourself" : "Let the CPU play";

/** "Autoplay" in a duel's Options window: pressed while Autobattle and its button on the Duel screen are on. */
export const autoplayButton = (on) =>
  `<button type="button" class="autoplay-option" data-do="toggle-autoplay" aria-pressed="${on}">Autoplay</button>`;

/** The Duel screen's "Auto" button: pressed while the CPU plays. */
export function autobattleButton(playing) {
  const hint = buttonHint(playing);
  return `<button type="button" class="duel-square-button autobattle-button" data-do="toggle-autobattle" aria-pressed="${playing}" aria-label="${hint}" title="${hint}">Auto</button>`;
}

/**
 * Shows the new state on the button already on screen. It must stay the same element: the Duel's redraw (duel-dom.js)
 * keeps a replaced one beside its own.
 */
export function updateAutobattleButton(button, playing) {
  const hint = buttonHint(playing);
  button?.setAttribute("aria-pressed", String(playing));
  button?.setAttribute("aria-label", hint);
  button?.setAttribute("title", hint);
}
